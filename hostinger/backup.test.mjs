// Real, disposable MariaDB instance. No existing database or credentials used.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { randomBytes, createCipheriv, createDecipheriv } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import { mkdtemp, mkdir, readFile, writeFile, rm, readdir, stat, symlink } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { backup } from "./backup.mjs";
import { restore } from "./restore.mjs";
import { tables } from "./backup-common.mjs";
import { readLogoObject } from "../artifacts/api-server/src/lib/logo-storage.ts";

const require = createRequire(new URL("../artifacts/api-server/package.json", import.meta.url));
const mysql = require("mysql2/promise");
const sharp = require("sharp");
const root = fileURLToPath(new URL("../", import.meta.url));

test("encrypted MySQL, drafts and business-image recovery into isolated empty targets", { timeout: 120_000 }, async (t) => {
  await mkdir(path.join(root, "generated-artifacts"), { recursive: true });
  const dir = await mkdtemp(path.join(root, "generated-artifacts/backup-test-"));
  const socket = path.join(dir, "db.sock");
  const datadir = path.join(dir, "db");
  let server, admin;
  const originalDriver = process.env.LOGO_STORAGE_DRIVER, originalDir = process.env.LOGO_STORAGE_DIR;
  try {
    execFileSync("mariadb-install-db", ["--no-defaults", `--datadir=${datadir}`, "--auth-root-authentication-method=normal", "--skip-test-db"], { stdio: "pipe" });
    server = spawn("mariadbd", ["--no-defaults", `--datadir=${datadir}`, `--socket=${socket}`, `--pid-file=${dir}/db.pid`, "--skip-networking", "--innodb-buffer-pool-size=32M"], { stdio: ["ignore", "pipe", "pipe"] });
    let log = "";
    server.stdout.on("data", (chunk) => { log += chunk; });
    server.stderr.on("data", (chunk) => { log += chunk; });
    for (let attempt = 0; attempt < 200; attempt++) {
      try { admin = await mysql.createConnection({ socketPath: socket, user: "root" }); break; }
      catch {
        if (server.exitCode !== null) throw new Error(`Temporary MariaDB failed: ${log}`);
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
    assert.ok(admin, "Temporary MariaDB became ready");
    const schema = await readFile(new URL("./schema.sql", import.meta.url), "utf8");
    let targetNumber = 0;
    const connect = (env) => mysql.createConnection({
      socketPath: socket, user: "root", database: env.MYSQL_DATABASE,
      supportBigNumbers: true, bigNumberStrings: true,
    });
    const emptyDatabase = async () => {
      const name = `recovery_${targetNumber++}`;
      await admin.query(`CREATE DATABASE \`${name}\``);
      const conn = await mysql.createConnection({ socketPath: socket, user: "root", database: name, multipleStatements: true });
      try { await conn.query(schema); } finally { await conn.end(); }
      return name;
    };
    await t.test("existing MySQL installation accepts additive product and draft migrations", async () => {
      const name = `migration_${targetNumber++}`;
      await admin.query(`CREATE DATABASE \`${name}\``);
      const conn = await mysql.createConnection({ socketPath: socket, user: "root", database: name, multipleStatements: true });
      try {
        await conn.query(`
          CREATE TABLE bw_businesses (
            id VARCHAR(36) PRIMARY KEY, owner_id VARCHAR(191) NOT NULL UNIQUE,
            data TEXT NOT NULL, next_invoice INT NOT NULL DEFAULT 1,
            next_quotation INT NOT NULL DEFAULT 1, created_at VARCHAR(30) NOT NULL
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
          INSERT INTO bw_businesses SET id='existing-business', owner_id='existing-owner',
            data='{"name":"Existing business"}', next_invoice=1, next_quotation=1,
            created_at='2026-12-07T00:00:00.000Z';
        `);
        const migration = await readFile(new URL("./product-catalog.sql", import.meta.url), "utf8");
        await conn.query(migration);
        await conn.query(migration);
        const draftMigration = await readFile(new URL("./pro-productivity-suite.sql", import.meta.url), "utf8");
        await conn.query(draftMigration);
        await conn.query(draftMigration);
        const [productTables] = await conn.query("SHOW TABLES LIKE 'bw_products'");
        const [draftTables] = await conn.query("SHOW TABLES LIKE 'bw_document_drafts'");
        const [[existingBusiness]] = await conn.query("SELECT COUNT(*) AS count FROM bw_businesses WHERE id='existing-business'");
        assert.equal(productTables.length, 1, "the migration creates the new catalog table");
        assert.equal(draftTables.length, 1, "the migration creates the saved-drafts table");
        assert.equal(Number(existingBusiness.count), 1, "the migration preserves existing business data");
      } finally { await conn.end(); }
    });
    const key = randomBytes(32);
    const env = {
      DB_CLIENT: "mysql2", LOGO_STORAGE_DRIVER: "filesystem", LOGO_STORAGE_DIR: path.join(dir, "source-logos"),
      BACKUP_DIR: path.join(dir, "backups"), BACKUP_ENCRYPTION_KEY: key.toString("base64"),
      MYSQL_DATABASE: await emptyDatabase(), ALLOW_BACKUP_RESTORE: "yes",
    };
    await mkdir(env.LOGO_STORAGE_DIR, { mode: 0o700 });
    const businessId = "aabbccdd-1234-4321-abcd-123456789abc";
    const oldPath = `/objects/logos/${businessId}/${"a".repeat(32)}.webp`;
    const newPath = `/objects/logos/${businessId}/${"b".repeat(32)}.webp`;
    const oldUrl = `/api/business-logos/${businessId}/${"a".repeat(32)}`;
    const newUrl = `/api/business-logos/${businessId}/${"b".repeat(32)}`;
    const signaturePath = `/objects/signatures/${businessId}/${"c".repeat(32)}.webp`;
    const signatureUrl = `/api/business-logos/${businessId}/${"c".repeat(32)}`;
    const oldImage = await sharp({ create: { width: 100, height: 40, channels: 4, background: "#123456" } }).webp().toBuffer();
    const newImage = await sharp({ create: { width: 100, height: 40, channels: 4, background: "#987654" } }).webp().toBuffer();
    const signatureImage = await sharp({ create: { width: 100, height: 40, channels: 4, background: "#654321" } }).webp().toBuffer();
    for (const [objectPath, bytes] of [[oldPath, oldImage], [newPath, newImage], [signaturePath, signatureImage]]) {
      const file = path.join(env.LOGO_STORAGE_DIR, objectPath.slice("/objects/".length));
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, bytes);
    }
    // Unfinished raw uploads and unrelated files must not enter the archive.
    await mkdir(path.join(env.LOGO_STORAGE_DIR, "uploads"));
    await writeFile(path.join(env.LOGO_STORAGE_DIR, "uploads/raw"), "raw upload not for backup");
    await writeFile(path.join(env.LOGO_STORAGE_DIR, ".env"), "fixture-secret-not-for-backup");
    const businessData = {
      name: "Recovery fixture", stateCode: "29", logoUrl: newUrl, signatureUrl,
      _logoAssets: { ["a".repeat(32)]: oldPath, ["b".repeat(32)]: newPath, ["c".repeat(32)]: signaturePath },
      _logoUpload: { path: "/objects/uploads/expired", id: "expired" }, _logoUploadRequestedAt: 1,
    };
    const source = await connect(env);
    await source.query("INSERT INTO bw_businesses SET ?", {
      id: businessId, owner_id: "recovery-fixture-owner", data: JSON.stringify(businessData),
      next_invoice: 2, next_quotation: 1, created_at: "2026-12-07T00:00:00.000Z",
    });
    await source.query("INSERT INTO bw_customers SET ?", { id: "customer", business_id: businessId, name: "Fixture", data: "{}" });
    await source.query("INSERT INTO bw_products SET ?", {
      id: "product", business_id: businessId, name: "Fixture product",
      data: JSON.stringify({ kind: "goods", hsn: "1234", unit: "NOS", rate: 12.5, gstRate: 18 }),
      archived_at: null, created_at: "2026-12-07T00:00:00.000Z", updated_at: "2026-12-07T00:00:00.000Z",
    });
    await source.query("INSERT INTO bw_document_drafts SET ?", {
      id: "draft", business_id: businessId, kind: "invoice",
      data: JSON.stringify({ customerId: "customer", date: "2026-12-07" }),
      created_at: "2026-12-07T00:00:00.000Z", updated_at: "2026-12-07T00:00:00.000Z",
    });
    await source.query("INSERT INTO bw_documents SET ?", {
      id: "invoice", business_id: businessId, customer_id: "customer", kind: "invoice",
      number: "INV-1", date: "2026-12-07", due_date: "2026-12-07", total_paise: "9007199254740993",
      token: "fixture-share-token", data: JSON.stringify({ _business: { name: "Issued branding", logoUrl: oldUrl, signatureUrl } }),
      created_at: "2026-12-07T00:00:00.000Z",
    });
    await source.query("INSERT INTO bw_payments SET ?", {
      id: "payment", business_id: businessId, document_id: "invoice", amount_paise: 100,
      date: "2026-12-07", data: "{}",
    });
    await source.query("INSERT INTO bw_activity SET ?", {
      id: "activity", business_id: businessId, text: "Fixture", type: "invoice", date: "2026-12-07",
    });
    await source.end();
    const result = await backup(env, connect);
    assert.equal(result.rows, 7);
    assert.equal(result.files, 3);
    const archive = await readFile(result.file);
    assert.equal(archive.subarray(0, 4).toString(), "BWB2");
    assert.equal(archive.includes(oldImage), false);
    assert.equal((await stat(result.file)).mode & 0o777, 0o600);
    assert.equal((await stat(env.BACKUP_DIR)).mode & 0o777, 0o700);
    const decipher = createDecipheriv("aes-256-gcm", key, archive.subarray(4, 16));
    decipher.setAuthTag(archive.subarray(-16));
    const text = gunzipSync(Buffer.concat([decipher.update(archive.subarray(16, -16)), decipher.final()])).toString();
    assert.equal(text.includes("fixture-secret-not-for-backup"), false);
    assert.equal(text.includes("raw upload not for backup"), false);
    assert.equal(text.includes("_logoUpload"), false);
    const archiveRecords = text.trimEnd().split("\n").map(JSON.parse);
    const target = async () => ({
      ...env, MYSQL_DATABASE: await emptyDatabase(), LOGO_STORAGE_DIR: path.join(dir, `target-logos-${targetNumber}`),
    });
    const assertEmpty = async (targetEnv) => {
      const conn = await connect(targetEnv);
      try {
        for (const table of tables) {
          const [rows] = await conn.query(`SELECT COUNT(*) AS n FROM \`${table}\``);
          assert.equal(Number(rows[0].n), 0);
        }
      } finally { await conn.end(); }
      assert.deepEqual(await readdir(targetEnv.LOGO_STORAGE_DIR).catch((err) => { if (err.code === "ENOENT") return []; throw err; }), []);
      assert.equal((await readdir(dir)).some((entry) => entry.startsWith(".logo-restore-")), false);
    };
    const writeArchive = async (name, entries, magic = "BWB2") => {
      const iv = randomBytes(12), cipher = createCipheriv("aes-256-gcm", key, iv);
      const compressed = gzipSync(entries.map((r) => JSON.stringify(r)).join("\n") + "\n");
      const bytes = Buffer.concat([Buffer.from(magic), iv, cipher.update(compressed), cipher.final(), cipher.getAuthTag()]);
      const file = path.join(dir, name);
      await writeFile(file, bytes);
      return file;
    };
    await t.test("restored invoice resolves its original logo, not the replacement", async () => {
      const recovered = await target();
      await mkdir(recovered.LOGO_STORAGE_DIR, { mode: 0o700 });
      assert.deepEqual(await restore(result.file, recovered, connect), { rows: 7, files: 3 });
      const conn = await connect(recovered);
      try {
        const [[invoice]] = await conn.query("SELECT * FROM bw_documents");
        const [[business]] = await conn.query("SELECT * FROM bw_businesses");
        const [[product]] = await conn.query("SELECT * FROM bw_products");
        const [[draft]] = await conn.query("SELECT * FROM bw_document_drafts");
        assert.equal(invoice.total_paise, "9007199254740993");
        assert.equal(product.name, "Fixture product");
        assert.equal(JSON.parse(product.data).gstRate, 18);
        assert.equal(JSON.parse(draft.data).customerId, "customer");
        const snapshotUrl = JSON.parse(invoice.data)._business.logoUrl;
        const branding = JSON.parse(business.data);
        assert.equal(snapshotUrl, oldUrl);
        assert.equal(branding.logoUrl, newUrl);
        assert.equal(branding.signatureUrl, signatureUrl);
        assert.notEqual(snapshotUrl, branding.logoUrl);
        const objectPath = branding._logoAssets[snapshotUrl.split("/").at(-1)];
        process.env.LOGO_STORAGE_DRIVER = "filesystem";
        process.env.LOGO_STORAGE_DIR = recovered.LOGO_STORAGE_DIR;
        // The same adapter used by GET /api/business-logos/:business/:logo.
        assert.deepEqual(await readLogoObject(objectPath), oldImage);
        assert.deepEqual(await readLogoObject(newPath), newImage);
        assert.deepEqual(await readLogoObject(signaturePath), signatureImage);
        assert.equal((await stat(path.join(recovered.LOGO_STORAGE_DIR, objectPath.slice(9)))).mode & 0o777, 0o600);
        assert.equal((await stat(recovered.LOGO_STORAGE_DIR)).mode & 0o777, 0o700);
        assert.equal(JSON.stringify(branding).includes(oldImage.toString("base64")), false);
      } finally { await conn.end(); }
      await assert.rejects(restore(result.file, recovered, connect), /empty LOGO_STORAGE_DIR/);
    });
    await t.test("wrong key, tampering and truncation leave no restored data or logos", async () => {
      const corrupted = Buffer.from(archive);
      corrupted[corrupted.length - 1] ^= 1;
      const corruptFile = path.join(dir, "corrupt.bwb");
      const truncated = path.join(dir, "truncated.bwb");
      await writeFile(corruptFile, corrupted);
      await writeFile(truncated, archive.subarray(0, archive.length - 20));
      for (const [file, override] of [[result.file, { BACKUP_ENCRYPTION_KEY: randomBytes(32).toString("base64") }], [corruptFile, {}], [truncated, {}]]) {
        const recovered = { ...await target(), ...override };
        await assert.rejects(restore(file, recovered, connect));
        await assertEmpty(recovered);
      }
    });
    await t.test("missing files, unsafe paths, duplicates and incomplete archives roll back", async () => {
      const firstFile = archiveRecords.findIndex((r) => r.file);
      const cases = [
        archiveRecords.filter((_, i) => i !== firstFile),
        archiveRecords.filter((_, i) => i !== firstFile).map((r) => r.end ? { ...r, files: 1 } : r),
        archiveRecords.map((r, i) => i === firstFile ? { ...r, file: "/objects/logos/../../escape.webp" } : r),
        [...archiveRecords.slice(0, -1), archiveRecords[firstFile], archiveRecords.at(-1)],
        archiveRecords.slice(0, -1),
        archiveRecords.map((r) => r.table === "bw_documents"
          ? { ...r, row: { ...r.row, data: JSON.stringify({ _business: { logoUrl: `/api/business-logos/${businessId}/deadbeef` } }) } }
          : r),
      ];
      for (const [i, entries] of cases.entries()) {
        const recovered = await target();
        const file = await writeArchive(`unsafe-${i}.bwb`, entries);
        await assert.rejects(restore(file, recovered, connect));
        await assertEmpty(recovered);
      }
    });
    await t.test("refuses nonempty database and nonempty files without overwriting", async () => {
      const recovered = await target();
      const conn = await connect(recovered);
      try {
        await conn.query("INSERT INTO bw_businesses SET ?", { id: "existing", owner_id: "existing", data: "{}", created_at: "2026-12-07" });
      } finally { await conn.end(); }
      await assert.rejects(restore(result.file, recovered, connect), /empty database/);
      const filesTarget = await target();
      await mkdir(filesTarget.LOGO_STORAGE_DIR);
      await writeFile(path.join(filesTarget.LOGO_STORAGE_DIR, "keep"), "existing file");
      await assert.rejects(restore(result.file, filesTarget, connect), /empty LOGO_STORAGE_DIR/);
      assert.equal(await readFile(path.join(filesTarget.LOGO_STORAGE_DIR, "keep"), "utf8"), "existing file");
    });
    await t.test("legacy database-only archives restore only when no images are referenced", async () => {
      const legacy = archiveRecords.filter((r) => r.table);
      const metadata = { version: 1, tables, createdAt: "2026-12-07" };
      const file = await writeArchive("legacy-with-logos.bwb", [metadata, ...legacy], "BWB1");
      const recovered = await target();
      await assert.rejects(restore(file, recovered, connect), /Legacy database-only/);
      await assertEmpty(recovered);
      const clean = legacy.map((r) => {
        if (!["bw_businesses", "bw_documents"].includes(r.table)) return r;
        const data = JSON.parse(r.row.data);
        delete data._logoAssets;
        delete data.logoUrl;
        delete data.signatureUrl;
        if (data._business) {
          delete data._business.logoUrl;
          delete data._business.signatureUrl;
        }
        return { ...r, row: { ...r.row, data: JSON.stringify(data) } };
      });
      const cleanFile = await writeArchive("legacy-clean.bwb", [metadata, ...clean], "BWB1");
      assert.deepEqual(await restore(cleanFile, await target(), connect), { rows: 7, files: 0 });
    });
    await t.test("PostgreSQL and cloud storage are rejected before any connection", async () => {
      const forbiddenConnect = () => { throw new Error("Must not connect"); };
      await assert.rejects(backup({ ...env, DB_CLIENT: "pg" }, forbiddenConnect), /External MySQL only/);
      await assert.rejects(restore(result.file, { ...env, DB_CLIENT: "pg" }, forbiddenConnect), /External MySQL only/);
      await assert.rejects(backup({ ...env, LOGO_STORAGE_DRIVER: "app-storage" }, forbiddenConnect), /filesystem/);
      await assert.rejects(restore(result.file, { ...env, ALLOW_BACKUP_RESTORE: "no" }, forbiddenConnect), /ALLOW_BACKUP_RESTORE/);
      await assert.rejects(backup({ ...env, BACKUP_DIR: path.join(dir, "safe/../public_html/backups") }, forbiddenConnect), /private absolute path/);
      await assert.rejects(backup({ ...env, BACKUP_DIR: path.join(env.LOGO_STORAGE_DIR, "backup") }, forbiddenConnect), /non-nested/);
    });
    await t.test("missing or symlinked saved logos fail without publishing a backup", async () => {
      const file = path.join(env.LOGO_STORAGE_DIR, oldPath.slice(9));
      const before = await readdir(env.BACKUP_DIR);
      await rm(file);
      await assert.rejects(backup(env, connect), /ENOENT/);
      assert.deepEqual(await readdir(env.BACKUP_DIR), before);
      await symlink(path.join(env.LOGO_STORAGE_DIR, newPath.slice(9)), file);
      await assert.rejects(backup(env, connect), /ELOOP/);
      assert.deepEqual(await readdir(env.BACKUP_DIR), before);
      const linked = path.join(dir, "linked-logos");
      await symlink(env.LOGO_STORAGE_DIR, linked);
      await assert.rejects(backup({ ...env, LOGO_STORAGE_DIR: linked }, connect), /never symlinks/);
    });
    await t.test("a business without logos restores from a complete new archive", async () => {
      const plain = { ...env, MYSQL_DATABASE: await emptyDatabase(), LOGO_STORAGE_DIR: path.join(dir, "no-logos") };
      await mkdir(plain.LOGO_STORAGE_DIR);
      const conn = await connect(plain);
      try {
        await conn.query("INSERT INTO bw_businesses SET ?", { id: "plain", owner_id: "plain", data: JSON.stringify({ name: "No logo" }), created_at: "2026-12-07" });
      } finally { await conn.end(); }
      const saved = await backup(plain, connect);
      assert.equal(saved.files, 0);
      assert.deepEqual(await restore(saved.file, await target(), connect), { rows: 1, files: 0 });
    });
  } finally {
    if (originalDriver === undefined) delete process.env.LOGO_STORAGE_DRIVER; else process.env.LOGO_STORAGE_DRIVER = originalDriver;
    if (originalDir === undefined) delete process.env.LOGO_STORAGE_DIR; else process.env.LOGO_STORAGE_DIR = originalDir;
    await admin?.end();
    if (server && server.exitCode === null) {
      const exited = once(server, "exit");
      server.kill("SIGTERM");
      await exited;
    }
    await rm(dir, { recursive: true, force: true });
  }
});
