import { Router, raw } from "express";
import {
  RequestBusinessLogoUploadBody, RequestBusinessLogoUploadResponse,
  SaveBusinessLogoBody, SaveBusinessLogoResponse, RemoveBusinessLogoResponse,
  UploadHostedBusinessLogoParams, GetBusinessLogoParams,
} from "@workspace/api-zod";
import { sql } from "../db/connection";
import { BillingError } from "../lib/billing-math";
import { unpack, type BusinessRow } from "../lib/billing-store";
import { beginLogoUpload, finishLogoUpload, pendingLogo, removeBusinessSignature, removeLogo, type LogoBusinessData } from "../lib/business-logos";
import { MAX_LOGO_BYTES, readLogoObject, usesHostedLogoFiles, writeHostedUpload } from "../lib/logo-storage";
import { businessId, requireUser, requireBusiness } from "./billing-context";

const router = Router();
router.get("/business-logos/:businessId/:logoId", async (req, res): Promise<void> => {
  const p = GetBusinessLogoParams.parse(req.params);
  const row = await sql<BusinessRow>("bw_businesses").where("id", p.businessId).first();
  const path = row && unpack<LogoBusinessData>(row.data)._logoAssets?.[p.logoId];
  if (!path) throw new BillingError("Logo not found.", 404);
  const image = await readLogoObject(path);
  res.set({ "Content-Type": "image/webp", "Cache-Control": "public, max-age=86400, immutable", "X-Robots-Tag": "noindex, nofollow", "Content-Security-Policy": "default-src 'none'; sandbox" });
  res.send(image);
});
router.use("/workspace/logo", requireUser, requireBusiness);
router.use("/workspace/signature", requireUser, requireBusiness);
router.post("/workspace/logo/upload", async (req, res): Promise<void> => {
  const input = RequestBusinessLogoUploadBody.parse(req.body);
  res.json(RequestBusinessLogoUploadResponse.parse(await beginLogoUpload(businessId(res.locals), input)));
});
router.put("/workspace/logo/uploads/:uploadId", (req, res, next) => {
  if (!usesHostedLogoFiles()) { next(new BillingError("Use the supplied storage upload URL.", 404)); return; }
  raw({ type: () => true, limit: MAX_LOGO_BYTES })(req, res, (err) => {
    if (err) next(new BillingError("Logo must be 2 MB or smaller.", 413));
    else next();
  });
}, async (req, res): Promise<void> => {
  const { uploadId } = UploadHostedBusinessLogoParams.parse(req.params);
  const row = await sql<BusinessRow>("bw_businesses").where("id", businessId(res.locals)).first();
  if (!row) throw new BillingError("Business not found.", 404);
  const pending = pendingLogo(row, uploadId);
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) throw new BillingError("Select an image to upload.");
  await writeHostedUpload(pending.path, req.body);
  res.json({ success: true });
});
router.put("/workspace/logo", async (req, res): Promise<void> => {
  const { uploadId, assetType = "logo" } = SaveBusinessLogoBody.parse(req.body);
  res.json(SaveBusinessLogoResponse.parse(await finishLogoUpload(businessId(res.locals), uploadId, assetType)));
});
router.delete("/workspace/logo", async (_req, res): Promise<void> => {
  res.json(RemoveBusinessLogoResponse.parse(await removeLogo(businessId(res.locals))));
});
router.delete("/workspace/signature", async (_req, res): Promise<void> => {
  res.json(RemoveBusinessLogoResponse.parse(await removeBusinessSignature(businessId(res.locals))));
});
export default router;
