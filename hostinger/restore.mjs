import { createDecipheriv } from "node:crypto";
import { createGunzip } from "node:zlib";
import { open, readdir, mkdtemp, mkdir, writeFile, rename, rm, rmdir } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { configuration, connectMysql, safeDirectory, tables, legacyTables, records, collectReferences, verifyReferences, logoRelativePath, MAX_LOGO_BYTES } from "./backup-common.mjs";

export async function restore(filename, env = process.env, connect = connectMysql) {
  const { key, logoDir } = configuration(env, true);
  if (!filename) throw new Error("Backup path is required.");
  const handle = await open(filename, "r");
  let size, header = Buffer.alloc(16), tag = Buffer.alloc(16);
  try {
    ({ size } = await handle.stat());
    if (size < 33) throw new Error("Truncated backup.");
    await handle.read(header, 0, 16, 0);
    await handle.read(tag, 0, 16, size - 16);
  } finally { await handle.close(); }
  const format = header.subarray(0, 4).toString();
  if (!["BWB1", "BWB2"].includes(format)) throw new Error("Unsupported backup format.");
  await safeDirectory(path.dirname(logoDir));
  let existed = false;
  try {
    await safeDirectory(logoDir);
    existed = true;
    if ((await readdir(logoDir)).length) throw new Error("Restore only supports an empty LOGO_STORAGE_DIR.");
  } catch (err) { if (err.code !== "ENOENT") throw err; }
  const stage = await mkdtemp(path.join(path.dirname(logoDir), ".logo-restore-"));
  let connection, published = false, committed = false;
  try {
    connection = await connect(env);
    for (const table of tables) {
      const [rows] = await connection.query(`SELECT COUNT(*) AS n FROM \`${table}\``);
      if (Number(rows[0].n) !== 0) throw new Error("Restore only supports an empty database with schema already imported.");
    }
    await connection.beginTransaction();
    const decipher = createDecipheriv("aes-256-gcm", key, header.subarray(4));
    decipher.setAuthTag(tag);
    let count = 0, metadataSeen = false, ended = false, filePhase = false, archiveTables = [];
    const assets = new Map(), urls = new Set(), files = new Set();
    await pipeline(
      createReadStream(filename, { start: 16, end: size - 17 }), decipher, createGunzip(),
      async (source) => {
        for await (const record of records(source)) {
          if (!metadataSeen) {
            const supportedTableLists = [tables, legacyTables].some((list) => JSON.stringify(list) === JSON.stringify(record.tables));
            if (record.version !== (format === "BWB2" ? 2 : 1) || !supportedTableLists) throw new Error("Invalid backup metadata.");
            archiveTables = record.tables;
            metadataSeen = true;
            continue;
          }
          if (ended) throw new Error("Unexpected data after backup footer.");
          if (record.end === true && format === "BWB2") {
            if (record.rows !== count || record.files !== files.size) throw new Error("Backup counts do not match.");
            ended = true;
          } else if (record.file && format === "BWB2") {
            filePhase = true;
            const relative = logoRelativePath(record.file);
            if (!assets.has(record.file) || files.has(record.file)) throw new Error("Unexpected or duplicate logo file.");
            if (typeof record.data !== "string" || record.data.length > Math.ceil(MAX_LOGO_BYTES / 3) * 4) throw new Error("Invalid business image data.");
            const bytes = Buffer.from(record.data, "base64");
            if (!bytes.length || bytes.length > MAX_LOGO_BYTES || bytes.toString("base64") !== record.data) throw new Error("Invalid business image data.");
            const file = path.join(stage, relative);
            await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
            await writeFile(file, bytes, { flag: "wx", mode: 0o600 });
            files.add(record.file);
          } else {
            if (filePhase || !archiveTables.includes(record.table) || !record.row || typeof record.row !== "object" || Array.isArray(record.row)) throw new Error("Invalid backup record.");
            collectReferences(record.table, record.row, assets, urls);
            // mysql2 escapes keys and values; table is from an explicit allowlist.
            await connection.query(`INSERT INTO \`${record.table}\` SET ?`, record.row);
            count++;
          }
        }
      },
    );
    // Pipeline completion includes GCM authentication, not merely end-of-lines.
    if (!metadataSeen || (format === "BWB2" && !ended)) throw new Error("Backup metadata or footer missing.");
    verifyReferences(assets, urls);
    if (assets.size !== files.size) throw new Error("Saved business-image files are missing. Legacy database-only backups cannot recover images.");
    if (existed) await rmdir(logoDir); // refuses if another process added files
    await rename(stage, logoDir);
    published = true;
    await connection.commit();
    committed = true;
    return { rows: count, files: files.size };
  } catch (err) {
    await connection?.rollback().catch(() => {});
    if (published && !committed) await rm(logoDir, { recursive: true, force: true });
    if (existed && !committed) await mkdir(logoDir, { mode: 0o700 }).catch(() => {});
    throw err;
  } finally {
    await rm(stage, { recursive: true, force: true });
    await connection?.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const result = await restore(process.argv[2]);
  process.stdout.write(`Restored ${result.rows} records and ${result.files} saved images. Verify invoices before switching production.\n`);
}
