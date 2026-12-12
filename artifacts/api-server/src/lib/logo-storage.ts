import path from "node:path";
import { mkdir, readFile, writeFile, unlink, stat } from "node:fs/promises";
import { ObjectStorageService, objectStorageClient } from "./objectStorage";
import { BillingError } from "./billing-math";

export const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const objects = new ObjectStorageService();
export function usesHostedLogoFiles(): boolean {
  const driver = process.env.LOGO_STORAGE_DRIVER ?? "app-storage";
  if (!["app-storage", "filesystem"].includes(driver)) throw new Error("Unsupported logo storage driver.");
  return driver === "filesystem";
}
function localPath(objectPath: string): string {
  const dir = process.env.LOGO_STORAGE_DIR;
  if (!dir || !path.isAbsolute(dir) || /(^|[/\\])(public|public_html|www)([/\\]|$)/i.test(dir)) {
    throw new Error("Set LOGO_STORAGE_DIR to a private absolute directory outside every web root on persistent hosting storage.");
  }
  if (!/^\/objects\/(?:uploads|logos|signatures)\/[a-f0-9/-]+(?:\.webp)?$/.test(objectPath)) throw new Error("Invalid business image object path.");
  return path.join(dir, objectPath.slice("/objects/".length));
}
function cloudFile(objectPath: string) {
  if (!objectPath.startsWith("/objects/")) throw new Error("Invalid logo object path.");
  const full = `${objects.getPrivateObjectDir().replace(/\/$/, "")}/${objectPath.slice("/objects/".length)}`;
  const parts = full.replace(/^\//, "").split("/");
  const bucket = parts.shift()!;
  return objectStorageClient.bucket(bucket).file(parts.join("/"));
}
export async function issueLogoUpload(businessId: string, uploadId: string) {
  if (usesHostedLogoFiles()) {
    localPath(`/objects/uploads/${businessId}/${uploadId}`);
    return {
      objectPath: `/objects/uploads/${businessId}/${uploadId}`,
      uploadUrl: `/api/workspace/logo/uploads/${uploadId}`,
    };
  }
  const uploadUrl = await objects.getObjectEntityUploadURL(`uploads/logo-staging/${businessId}/${uploadId}`);
  return { uploadUrl, objectPath: objects.normalizeObjectEntityPath(uploadUrl) };
}
export async function writeHostedUpload(objectPath: string, data: Buffer): Promise<void> {
  if (!usesHostedLogoFiles()) throw new BillingError("Upload directly to the supplied storage URL.", 404);
  const file = localPath(objectPath);
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  await writeFile(file, data, { flag: "wx", mode: 0o600 });
}
export async function readLogoObject(objectPath: string, limit = MAX_LOGO_BYTES): Promise<Buffer> {
  if (usesHostedLogoFiles()) {
    const file = localPath(objectPath);
    if ((await stat(file)).size > limit) throw new BillingError("Logo must be 2 MB or smaller.", 413);
    return readFile(file);
  }
  const stream = cloudFile(objectPath).createReadStream();
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > limit) { stream.destroy(); throw new BillingError("Logo must be 2 MB or smaller.", 413); }
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}
export async function saveLogoObject(objectPath: string, data: Buffer): Promise<void> {
  if (usesHostedLogoFiles()) {
    const file = localPath(objectPath);
    await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
    await writeFile(file, data, { flag: "wx", mode: 0o600 });
  } else {
    await cloudFile(objectPath).save(data, { resumable: false, contentType: "image/webp", metadata: { cacheControl: "private, max-age=3600" } });
  }
}
export async function deleteLogoObject(objectPath: string): Promise<void> {
  if (usesHostedLogoFiles()) await unlink(localPath(objectPath));
  else await cloudFile(objectPath).delete({ ignoreNotFound: true });
}
