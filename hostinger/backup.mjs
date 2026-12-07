// Only for the user's EXTERNAL MySQL database, not the Replit preview database.
import mysql from "mysql2/promise";
import { createCipheriv, randomBytes } from "node:crypto";
import { createGzip } from "node:zlib";
import { createWriteStream } from "node:fs";
import { mkdir, readdir, rm } from "node:fs/promises";
import { once } from "node:events";
import { pipeline } from "node:stream/promises";
import { Transform } from "node:stream";
import path from "node:path";

const tables = ["bw_businesses", "bw_customers", "bw_documents", "bw_payments", "bw_activity"];
if (process.env.DB_CLIENT !== "mysql2") throw new Error("Backup is only for the external MySQL deployment.");
const key = Buffer.from(process.env.BACKUP_ENCRYPTION_KEY || "", "base64");
if (key.length !== 32) throw new Error("A base64-encoded 32-byte BACKUP_ENCRYPTION_KEY is required.");
const dir = process.env.BACKUP_DIR;
if (!dir || !path.isAbsolute(dir) || /(^|[/\\])(public|public_html|www)([/\\]|$)/i.test(dir)) {
  throw new Error("BACKUP_DIR must be a private absolute path outside every web root.");
}
await mkdir(dir, { recursive: true, mode: 0o700 });
const name = `billwise-${new Date().toISOString().replace(/[:.]/g, "-")}.bwb`;
const file = path.join(dir, name);
const temporary = `${file}.partial`;
const connection = await mysql.createConnection({
  host: process.env.MYSQL_HOST, port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER, password: process.env.MYSQL_PASSWORD,
  database: process.env.MYSQL_DATABASE, supportBigNumbers: true, bigNumberStrings: true,
});
const iv = randomBytes(12);
const cipher = createCipheriv("aes-256-gcm", key, iv);
const output = createWriteStream(temporary, { mode: 0o600, flags: "wx" });
const gzip = createGzip();
output.write(Buffer.concat([Buffer.from("BWB1"), iv]));
const appendTag = new Transform({
  transform(chunk, _encoding, callback) { callback(null, chunk); },
  flush(callback) { this.push(cipher.getAuthTag()); callback(); },
});
const completion = pipeline(gzip, cipher, appendTag, output);
completion.catch(() => {}); // handled by the enclosing operation below
const write = async (value) => { if (!gzip.write(`${JSON.stringify(value)}\n`)) await once(gzip, "drain"); };
try {
  await connection.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
  await connection.query("START TRANSACTION WITH CONSISTENT SNAPSHOT");
  await write({ version: 1, createdAt: new Date().toISOString(), tables });
  for (const table of tables) {
    let offset = 0;
    while (true) {
      const [rows] = await connection.query(`SELECT * FROM \`${table}\` ORDER BY id LIMIT 200 OFFSET ?`, [offset]);
      if (rows.length === 0) break;
      for (const row of rows) await write({ table, row });
      offset += rows.length;
    }
  }
  await connection.commit();
  gzip.end();
  await completion;
  const { rename } = await import("node:fs/promises");
  await rename(temporary, file);
  const old = (await readdir(dir)).filter((f) => /^billwise-.*\.bwb$/.test(f)).sort().reverse().slice(14);
  for (const f of old) await rm(path.join(dir, f));
  process.stdout.write("Encrypted MySQL backup completed.\n");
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
