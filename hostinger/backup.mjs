// Only for the user's EXTERNAL MySQL database, never Replit PostgreSQL.
import { createCipheriv, randomBytes } from "node:crypto";
import { createGzip } from "node:zlib";
import { createWriteStream } from "node:fs";
import { chmod, readdir, rename, rm } from "node:fs/promises";
import { once } from "node:events";
import { pipeline } from "node:stream/promises";
import { Transform } from "node:stream";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { configuration, connectMysql, safeDirectory, tables, collectReferences, verifyReferences, readSavedLogo, MAX_LINE_BYTES } from "./backup-common.mjs";

export async function backup(env = process.env, connect = connectMysql) {
  const { key, logoDir, backupDir } = configuration(env);
  await safeDirectory(logoDir);
  await safeDirectory(backupDir, true);
  await chmod(backupDir, 0o700);
  const name = `billwise-${new Date().toISOString().replace(/[:.]/g, "-")}-${randomBytes(4).toString("hex")}.bwb`;
  const file = path.join(backupDir, name);
  const temporary = `${file}.partial`;
  const connection = await connect(env);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const output = createWriteStream(temporary, { mode: 0o600, flags: "wx" });
  const gzip = createGzip();
  output.write(Buffer.concat([Buffer.from("BWB2"), iv]));
  const appendTag = new Transform({
    transform(chunk, _encoding, callback) { callback(null, chunk); },
    flush(callback) { this.push(cipher.getAuthTag()); callback(); },
  });
  const completion = pipeline(gzip, cipher, appendTag, output);
  completion.catch(() => {});
  const write = async (value) => {
    const line = `${JSON.stringify(value)}\n`;
    if (Buffer.byteLength(line) > MAX_LINE_BYTES) throw new Error("Backup record is too large.");
    if (!gzip.write(line)) await once(gzip, "drain");
  };
  try {
    await connection.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
    await connection.query("START TRANSACTION WITH CONSISTENT SNAPSHOT");
    await write({ version: 2, createdAt: new Date().toISOString(), tables, files: "saved-business-images" });
    const assets = new Map(), urls = new Set();
    let count = 0;
    for (const table of tables) {
      let offset = 0;
      while (true) {
        const [rows] = await connection.query(`SELECT * FROM \`${table}\` ORDER BY id LIMIT 200 OFFSET ?`, [offset]);
        if (rows.length === 0) break;
        for (const row of rows) {
          collectReferences(table, row, assets, urls);
          // Pending upload tickets are transient, not recoverable branding.
          if (table === "bw_businesses") {
            const data = typeof row.data === "string" ? JSON.parse(row.data) : { ...row.data };
            delete data._logoUpload;
            delete data._logoUploadRequestedAt;
            row.data = JSON.stringify(data);
          }
          await write({ table, row });
          count++;
        }
        offset += rows.length;
      }
    }
    verifyReferences(assets, urls);
    for (const objectPath of assets.keys()) {
      const bytes = await readSavedLogo(logoDir, objectPath);
      // Bytes exist only inside the compressed, authenticated encrypted archive.
      await write({ file: objectPath, data: bytes.toString("base64") });
    }
    await write({ end: true, rows: count, files: assets.size });
    await connection.commit();
    gzip.end();
    await completion;
    await rename(temporary, file);
    const old = (await readdir(backupDir)).filter((f) => /^billwise-.*\.bwb$/.test(f)).sort().reverse().slice(14);
    for (const f of old) await rm(path.join(backupDir, f));
    return { file, rows: count, files: assets.size };
  } catch (err) {
    await connection.rollback().catch(() => {});
    gzip.destroy();
    cipher.destroy();
    output.destroy();
    await completion.catch(() => {});
    await rm(temporary, { force: true });
    throw err;
  } finally {
    await connection.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const result = await backup();
  process.stdout.write(`Encrypted MySQL and business-image backup completed: ${result.rows} records, ${result.files} saved images.\n`);
}
