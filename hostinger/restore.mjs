import mysql from "mysql2/promise";
import { createDecipheriv } from "node:crypto";
import { createGunzip } from "node:zlib";
import { open } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";

if (process.env.DB_CLIENT !== "mysql2" || process.env.ALLOW_BACKUP_RESTORE !== "yes") {
  throw new Error("Restore requires external MySQL and ALLOW_BACKUP_RESTORE=yes.");
}
const key = Buffer.from(process.env.BACKUP_ENCRYPTION_KEY || "", "base64");
if (key.length !== 32 || !process.argv[2]) throw new Error("Backup path and the original 32-byte encryption key are required.");
const filename = process.argv[2];
const handle = await open(filename, "r");
const { size } = await handle.stat();
const header = Buffer.alloc(16);
const tag = Buffer.alloc(16);
await handle.read(header, 0, 16, 0);
await handle.read(tag, 0, 16, size - 16);
await handle.close();
if (header.subarray(0, 4).toString() !== "BWB1") throw new Error("Unsupported backup format.");
const tables = ["bw_businesses", "bw_customers", "bw_documents", "bw_payments", "bw_activity"];
const connection = await mysql.createConnection({
  host: process.env.MYSQL_HOST, port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER, password: process.env.MYSQL_PASSWORD,
  database: process.env.MYSQL_DATABASE, supportBigNumbers: true, bigNumberStrings: true,
});
try {
  for (const table of tables) {
    const [rows] = await connection.query(`SELECT COUNT(*) AS n FROM \`${table}\``);
    if (Number(rows[0].n) !== 0) throw new Error("Restore only supports an empty database with schema already imported.");
  }
  await connection.beginTransaction();
  const decipher = createDecipheriv("aes-256-gcm", key, header.subarray(4));
  decipher.setAuthTag(tag);
  const compressed = createReadStream(filename, { start: 16, end: size - 17 });
  const unzip = createGunzip();
  compressed.on("error", (e) => unzip.destroy(e));
  decipher.on("error", (e) => unzip.destroy(e));
  compressed.pipe(decipher).pipe(unzip);
  const lines = createInterface({ input: unzip, crlfDelay: Infinity });
  let count = 0;
  let metadataSeen = false;
  for await (const line of lines) {
    const record = JSON.parse(line);
    if (record.version === 1 && !metadataSeen) { metadataSeen = true; continue; }
    if (!metadataSeen || !tables.includes(record.table) || !record.row || Array.isArray(record.row)) throw new Error("Invalid backup record.");
    // mysql2 escapes both keys and values; table is from an explicit allowlist.
    await connection.query(`INSERT INTO \`${record.table}\` SET ?`, record.row);
    count++;
  }
  if (!metadataSeen) throw new Error("Backup metadata missing.");
  // The transaction is committed only after authenticated decryption completes.
  await connection.commit();
  process.stdout.write(`Restored ${count} records. Verify invoices before switching production.\n`);
} catch (err) {
  await connection.rollback().catch(() => {});
  throw err;
} finally {
  await connection.end();
}
