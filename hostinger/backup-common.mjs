import path from "node:path";
import { lstat, mkdir, open } from "node:fs/promises";
import { constants } from "node:fs";
import { StringDecoder } from "node:string_decoder";

export const legacyTables = ["bw_businesses", "bw_customers", "bw_products", "bw_documents", "bw_payments", "bw_activity"];
export const tables = ["bw_businesses", "bw_customers", "bw_products", "bw_documents", "bw_document_drafts", "bw_payments", "bw_activity"];
export const MAX_LOGO_BYTES = 2 * 1024 * 1024;
export const MAX_LINE_BYTES = 4 * 1024 * 1024;

export function configuration(env, restoring = false) {
  if (env.DB_CLIENT !== "mysql2" || (restoring && env.ALLOW_BACKUP_RESTORE !== "yes")) {
    throw new Error("External MySQL only; restore also requires ALLOW_BACKUP_RESTORE=yes.");
  }
  if (env.LOGO_STORAGE_DRIVER !== "filesystem") throw new Error("LOGO_STORAGE_DRIVER=filesystem is required; App Storage is not backed up by this tooling.");
  const key = Buffer.from(env.BACKUP_ENCRYPTION_KEY || "", "base64");
  if (key.length !== 32) throw new Error("A base64-encoded 32-byte BACKUP_ENCRYPTION_KEY is required.");
  const logoDir = privatePath(env.LOGO_STORAGE_DIR, "LOGO_STORAGE_DIR");
  const backupDir = restoring ? undefined : privatePath(env.BACKUP_DIR, "BACKUP_DIR");
  if (backupDir && (within(backupDir, logoDir) || within(logoDir, backupDir))) {
    throw new Error("Backup and logo directories must be separate, non-nested paths.");
  }
  return { key, logoDir, backupDir };
}

function within(parent, child) {
  const relative = path.relative(parent, child);
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative));
}

export function privatePath(value, name) {
  if (!value || !path.isAbsolute(value)) throw new Error(`${name} must be a private absolute path outside every web root.`);
  const result = path.resolve(value);
  if (result === path.parse(result).root || /(^|[/\\])(public|public_html|www)([/\\]|$)/i.test(result)) {
    throw new Error(`${name} must be a private absolute path outside every web root.`);
  }
  return result;
}

// Check every ancestor, not only the final file: a private-looking path must not
// resolve through a symlink into a web root or another storage tree.
export async function safeDirectory(dir, create = false) {
  let current = path.parse(dir).root;
  for (const part of dir.slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    if (create) await mkdir(current, { mode: 0o700 }).catch((err) => { if (err.code !== "EEXIST") throw err; });
    const info = await lstat(current);
    if (!info.isDirectory() || info.isSymbolicLink()) throw new Error("Storage paths must be real directories, never symlinks.");
  }
}

export function logoRelativePath(objectPath) {
  if (typeof objectPath !== "string" || !/^\/objects\/(?:logos|signatures)\/[a-f0-9-]+\/[a-f0-9]+\.webp$/.test(objectPath)) {
    throw new Error("Invalid saved business image path.");
  }
  return objectPath.slice("/objects/".length);
}

export async function readSavedLogo(dir, objectPath) {
  const file = path.join(dir, logoRelativePath(objectPath));
  await safeDirectory(path.dirname(file));
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const info = await handle.stat();
    if (!info.isFile() || info.size === 0 || info.size > MAX_LOGO_BYTES) throw new Error("Invalid saved business image size or file type.");
    const data = await handle.readFile();
    if (data.length !== info.size) throw new Error("Saved logo changed while being backed up.");
    return data;
  } finally {
    await handle.close();
  }
}

// Collect all immutable versions, including those no longer used by settings.
export function collectReferences(table, row, assets, urls) {
  if (!["bw_businesses", "bw_documents"].includes(table)) return;
  const data = typeof row.data === "string" ? JSON.parse(row.data) : row.data;
  if (!data || typeof data !== "object") throw new Error("Invalid business/document data.");
  if (table === "bw_businesses") {
    if (data._logoAssets != null && (typeof data._logoAssets !== "object" || Array.isArray(data._logoAssets))) throw new Error("Invalid business image asset map.");
    for (const [id, objectPath] of Object.entries(data._logoAssets ?? {})) {
      logoRelativePath(objectPath);
      if (!/^[a-f0-9]+$/.test(id) || ![`/objects/logos/${row.id}/${id}.webp`, `/objects/signatures/${row.id}/${id}.webp`].includes(objectPath)) {
        throw new Error("Business image asset does not match its business.");
      }
      assets.set(objectPath, `/api/business-logos/${row.id}/${id}`);
    }
    if (data.logoUrl) urls.add(data.logoUrl);
    if (data.signatureUrl) urls.add(data.signatureUrl);
  } else {
    if (data._business?.logoUrl) urls.add(data._business.logoUrl);
    if (data._business?.signatureUrl) urls.add(data._business.signatureUrl);
  }
}

export function verifyReferences(assets, urls) {
  const savedUrls = new Set(assets.values());
  for (const url of urls) if (!savedUrls.has(url)) throw new Error("A business or issued document references a missing logo asset.");
}

export async function* records(source) {
  const decoder = new StringDecoder("utf8");
  let pending = "";
  for await (const chunk of source) {
    pending += decoder.write(chunk);
    let index;
    while ((index = pending.indexOf("\n")) !== -1) {
      const line = pending.slice(0, index);
      if (Buffer.byteLength(line) > MAX_LINE_BYTES) throw new Error("Backup record is too large.");
      pending = pending.slice(index + 1);
      yield JSON.parse(line);
    }
    if (Buffer.byteLength(pending) > MAX_LINE_BYTES) throw new Error("Backup record is too large.");
  }
  pending += decoder.end();
  if (pending) throw new Error("Truncated backup record.");
}

export async function connectMysql(env) {
  const { default: mysql } = await import("mysql2/promise");
  return mysql.createConnection({
    host: env.MYSQL_HOST, port: Number(env.MYSQL_PORT || 3306),
    user: env.MYSQL_USER, password: env.MYSQL_PASSWORD,
    database: env.MYSQL_DATABASE, supportBigNumbers: true, bigNumberStrings: true,
  });
}
