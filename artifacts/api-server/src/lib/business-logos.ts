import sharp from "sharp";
import { randomBytes } from "node:crypto";
import type { Business, BusinessLogoUploadInput } from "@workspace/api-zod";
import { sql } from "../db/connection";
import { BillingError } from "./billing-math";
import { businessView, unpack, type BusinessRow } from "./billing-store";
import { deleteLogoObject, issueLogoUpload, readLogoObject, saveLogoObject } from "./logo-storage";
import { logger } from "./logger";
import { resolveEntitlement } from "./plan-entitlements";

interface PendingLogo { id: string; path: string; createdAt: number; contentType: string; assetType?: "logo" | "signature" }
export interface LogoBusinessData extends Business {
  _logoUpload?: PendingLogo;
  _logoUploadRequestedAt?: number;
  _logoAssets?: Record<string, string>;
}
export async function normaliseLogo(data: Buffer): Promise<Buffer> {
  try {
    const image = sharp(data, { limitInputPixels: 16_000_000, animated: false });
    const meta = await image.metadata();
    if (!["png", "jpeg", "webp"].includes(meta.format ?? "") || (meta.pages ?? 1) > 1) {
      throw new Error("Unsupported format");
    }
    return await image.rotate().resize(600, 240, { fit: "inside", withoutEnlargement: true }).webp({ quality: 90 }).toBuffer();
  } catch {
    throw new BillingError("Choose a valid, non-animated PNG, JPG or WebP image up to 16 megapixels.");
  }
}
export function pendingLogo(row: BusinessRow, uploadId: string): PendingLogo {
  const p = unpack<LogoBusinessData>(row.data)._logoUpload;
  if (!p || p.id !== uploadId) throw new BillingError("This upload does not belong to your business or has already been used.", 404);
  if (Date.now() - p.createdAt > 15 * 60_000) throw new BillingError("The logo upload expired. Select the file again.", 410);
  return p;
}
export async function beginLogoUpload(businessId: string, input: BusinessLogoUploadInput) {
  const uploadId = randomBytes(16).toString("hex");
  const ticket = await issueLogoUpload(businessId, uploadId);
  await sql.transaction(async (trx) => {
    const row = await trx<BusinessRow>("bw_businesses").where("id", businessId).forUpdate().first();
    if (!row) throw new BillingError("Business not found.", 404);
    const data = unpack<LogoBusinessData>(row.data);
    if ((input.assetType ?? "logo") === "signature" && resolveEntitlement(data).plan !== "pro") {
      throw new BillingError("Stamp and signature images require an active Pro plan.", 403);
    }
    if (data._logoUploadRequestedAt && Date.now() - data._logoUploadRequestedAt < 5000) throw new BillingError("Please wait a few seconds before uploading again.", 429);
    data._logoUploadRequestedAt = Date.now();
    data._logoUpload = { id: uploadId, path: ticket.objectPath, createdAt: Date.now(), contentType: input.contentType, assetType: input.assetType ?? "logo" };
    await trx("bw_businesses").where("id", businessId).update({ data: JSON.stringify(data) });
  });
  return { uploadId, uploadUrl: ticket.uploadUrl };
}
export async function finishLogoUpload(businessId: string, uploadId: string, assetType: "logo" | "signature" = "logo"): Promise<Business> {
  const before = await sql<BusinessRow>("bw_businesses").where("id", businessId).first();
  if (!before) throw new BillingError("Business not found.", 404);
  const pending = pendingLogo(before, uploadId);
  if ((pending.assetType ?? "logo") !== assetType) throw new BillingError("This upload was requested for a different image type.", 400);
  if (assetType === "signature" && resolveEntitlement(unpack(before.data)).plan !== "pro") {
    throw new BillingError("Stamp and signature images require an active Pro plan.", 403);
  }
  let raw: Buffer;
  try { raw = await readLogoObject(pending.path); }
  catch (err) {
    if (err instanceof BillingError) throw err;
    throw new BillingError("The image has not finished uploading. Select it again.");
  }
  const image = await normaliseLogo(raw);
  const logoId = randomBytes(16).toString("hex");
  const objectPath = `/objects/${assetType === "signature" ? "signatures" : "logos"}/${businessId}/${logoId}.webp`;
  await saveLogoObject(objectPath, image);
  let result: Business;
  try {
    result = await sql.transaction(async (trx) => {
      const row = await trx<BusinessRow>("bw_businesses").where("id", businessId).forUpdate().first();
      if (!row) throw new BillingError("Business not found.", 404);
      pendingLogo(row, uploadId);
      const data = unpack<LogoBusinessData>(row.data);
      if (assetType === "signature" && resolveEntitlement(data).plan !== "pro") {
        throw new BillingError("Stamp and signature images require an active Pro plan.", 403);
      }
      const servedUrl = `/api/business-logos/${businessId}/${logoId}`;
      if (assetType === "signature") data.signatureUrl = servedUrl;
      else data.logoUrl = servedUrl;
      data._logoAssets = { ...data._logoAssets, [logoId]: objectPath };
      delete data._logoUpload;
      const json = JSON.stringify(data);
      await trx("bw_businesses").where("id", businessId).update({ data: json });
      return businessView({ ...row, data: json });
    });
  } catch (err) {
    await deleteLogoObject(objectPath).catch(() => {});
    throw err;
  }
  await deleteLogoObject(pending.path).catch(() => logger.warn("Could not remove a temporary logo upload"));
  return result;
}
async function removeBusinessImage(businessId: string, assetType: "logo" | "signature"): Promise<Business> {
  return sql.transaction(async (trx) => {
    const row = await trx<BusinessRow>("bw_businesses").where("id", businessId).forUpdate().first();
    if (!row) throw new BillingError("Business not found.", 404);
    const data = unpack<LogoBusinessData>(row.data);
    if (assetType === "signature" && resolveEntitlement(data).plan !== "pro") {
      throw new BillingError("Stamp and signature images require an active Pro plan.", 403);
    }
    if (assetType === "signature") data.signatureUrl = null;
    else data.logoUrl = null;
    // Retain immutable versions referenced by previously issued documents.
    delete data._logoUpload;
    const json = JSON.stringify(data);
    await trx("bw_businesses").where("id", businessId).update({ data: json });
    return businessView({ ...row, data: json });
  });
}

export function removeLogo(businessId: string): Promise<Business> {
  return removeBusinessImage(businessId, "logo");
}

export function removeBusinessSignature(businessId: string): Promise<Business> {
  return removeBusinessImage(businessId, "signature");
}
