import path from "node:path";
import { lstat, readdir, unlink } from "node:fs/promises";
import { ObjectStorageService, objectStorageClient } from "./objectStorage";
import { usesHostedLogoFiles } from "./logo-storage";
import { logger } from "./logger";

// Tickets and signed URLs expire after 15 minutes. Leave ample time for in-flight
// uploads/finalisation and clock skew; late/replayed PUTs are swept on a later run.
export const LOGO_STAGING_RETENTION_MS = 24 * 60 * 60_000;
const businessName = /^[a-f0-9-]+$/;
const uploadName = /^[a-f0-9]{32}$/;
export function expiredStagingObject(relative: string, modified: number, now: number): boolean {
  const parts = relative.split("/");
  return parts.length === 2 && businessName.test(parts[0]) && uploadName.test(parts[1])
    && Number.isFinite(modified) && modified < now - LOGO_STAGING_RETENTION_MS;
}

async function realDirectory(dir: string): Promise<void> {
  let current = path.parse(dir).root;
  for (const part of dir.slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    const info = await lstat(current);
    if (info.isSymbolicLink() || !info.isDirectory()) throw new Error("Logo cleanup refuses symlinked storage directories.");
  }
}
function missing(err: unknown): boolean {
  return (err as NodeJS.ErrnoException).code === "ENOENT";
}

export async function cleanupHostedLogoUploads(now = Date.now()): Promise<number> {
  if (!usesHostedLogoFiles()) throw new Error("Filesystem logo cleanup requires LOGO_STORAGE_DRIVER=filesystem.");
  const root = process.env.LOGO_STORAGE_DIR;
  if (!root || !path.isAbsolute(root) || path.resolve(root) === path.parse(root).root
    || /(^|[/\\])(public|public_html|www)([/\\]|$)/i.test(root)) {
    throw new Error("LOGO_STORAGE_DIR must be a private absolute directory outside every web root.");
  }
  await realDirectory(path.resolve(root));
  const uploads = path.join(root, "uploads");
  try { await realDirectory(uploads); } catch (err) { if (missing(err)) return 0; throw err; }
  let deleted = 0;
  // Never traverse logos/, arbitrary subtrees, or symlinks.
  for (const tenant of await readdir(uploads, { withFileTypes: true })) {
    if (!tenant.isDirectory() || !businessName.test(tenant.name)) continue;
    const dir = path.join(uploads, tenant.name);
    await realDirectory(dir);
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (!entry.isFile() || !uploadName.test(entry.name)) continue;
      const file = path.join(dir, entry.name);
      try {
        const info = await lstat(file);
        if (!info.isFile() || info.isSymbolicLink()
          || !expiredStagingObject(`${tenant.name}/${entry.name}`, Math.max(info.mtimeMs, info.ctimeMs), now)) continue;
        await unlink(file);
        deleted++;
      } catch (err) { if (!missing(err)) throw err; }
    }
  }
  return deleted;
}

export interface StagingObject {
  relative: string;
  modified: number;
  delete: () => Promise<unknown>;
}
// The cloud adapter supplies a generation-conditional delete, preventing removal
// of a newer upload which replaced an expired generation after it was listed.
export async function reclaimStagingObjects(entries: AsyncIterable<StagingObject>, now: number): Promise<number> {
  let deleted = 0;
  for await (const entry of entries) {
    if (!expiredStagingObject(entry.relative, entry.modified, now)) continue;
    try { await entry.delete(); deleted++; }
    catch (err) {
      if (![404, 412].includes(Number((err as { code?: number }).code))) throw err;
    }
  }
  return deleted;
}

export async function cleanupCloudLogoUploads(now = Date.now()): Promise<number> {
  const full = `${new ObjectStorageService().getPrivateObjectDir().replace(/\/$/, "")}/uploads/logo-staging/`;
  const [bucket, ...parts] = full.replace(/^\//, "").split("/");
  const prefix = parts.join("/");
  async function* entries(): AsyncGenerator<StagingObject> {
    const stream = objectStorageClient.bucket(bucket).getFilesStream({ prefix });
    for await (const file of stream) {
      // No metadata means no safe age/generation: skip rather than guess.
      if (!file.name.startsWith(prefix) || !file.metadata.generation) continue;
      yield {
        relative: file.name.slice(prefix.length),
        modified: Math.max(Date.parse(file.metadata.timeCreated ?? ""), Date.parse(file.metadata.updated ?? "")),
        delete: () => file.delete({ ifGenerationMatch: file.metadata.generation, ignoreNotFound: true }),
      };
    }
  }
  return reclaimStagingObjects(entries(), now);
}

export function startLogoUploadCleanup(): void {
  // Hostinger uses its cron entry point; no additional persistent worker needed.
  if (usesHostedLogoFiles()) return;
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      const deleted = await cleanupCloudLogoUploads();
      logger.info({ deleted }, "Expired logo staging cleanup finished");
    } catch (err) {
      logger.error({ err }, "Logo staging cleanup failed; will retry next hour");
    } finally { running = false; }
  };
  void run();
  setInterval(() => void run(), 60 * 60_000).unref();
}
