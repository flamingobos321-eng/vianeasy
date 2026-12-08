import { Router } from "express";
import { randomUUID } from "node:crypto";
import {
  CreateWorkspaceBody, CreateWorkspaceResponse, GetWorkspaceResponse, UpdateWorkspaceBody, UpdateWorkspaceResponse,
  type BusinessInput,
} from "@workspace/api-zod";
import { sql } from "../db/connection";
import { BillingError } from "../lib/billing-math";
import { addActivity, businessView, type BusinessRow } from "../lib/billing-store";
import { resolveBusinessGstRegistrationType, validateBusinessGstRegistration } from "../lib/gst-document-validation";
import { createProTrial } from "../lib/plan-entitlements";
import { requireUser, requireBusiness, validateContact, type Context } from "./billing-context";

const router = Router();
router.use("/workspace", requireUser);
const cleanBusiness = (input: BusinessInput) => {
  const gstin = input.gstin?.trim().toUpperCase() ?? "";
  const gstRegistrationType = resolveBusinessGstRegistrationType({ ...input, gstin });
  return {
    ...input, name: input.name.trim(), gstRegistrationType, gstin,
    email: input.email?.trim() ?? "", phone: input.phone?.trim() ?? "",
    address: input.address?.trim() ?? "", upiId: input.upiId?.trim() ?? "",
    ...(input.bankAccountHolder !== undefined && { bankAccountHolder: input.bankAccountHolder.trim() }),
    ...(input.bankName !== undefined && { bankName: input.bankName.trim() }),
    ...(input.bankAccountNumber !== undefined && { bankAccountNumber: input.bankAccountNumber.trim() }),
    ...(input.bankIfsc !== undefined && { bankIfsc: input.bankIfsc.trim().toUpperCase() }),
    ...(input.bankBranch !== undefined && { bankBranch: input.bankBranch.trim() }),
  };
};
router.get("/workspace", async (_req, res): Promise<void> => {
  const ctx = res.locals.billing as Context;
  const row = await sql<BusinessRow>("bw_businesses").where("owner_id", ctx.userId).first();
  res.json(GetWorkspaceResponse.parse({ business: row ? businessView(row) : null }));
});
router.post("/workspace", async (req, res): Promise<void> => {
  const input = cleanBusiness(CreateWorkspaceBody.parse(req.body));
  validateContact(input);
  validateBusinessGstRegistration(input);
  const ctx = res.locals.billing as Context;
  const existing = await sql("bw_businesses").where("owner_id", ctx.userId).first();
  if (existing) throw new BillingError("You already have a business workspace.", 409);
  const now = new Date();
  const row: BusinessRow = { id: randomUUID(), owner_id: ctx.userId, data: JSON.stringify({ ...input, plan: "free", _trial: createProTrial(now) }), next_invoice: 1, next_quotation: 1, created_at: now.toISOString() };
  await sql.transaction(async (trx) => {
    await trx("bw_businesses").insert(row);
    await addActivity(trx, row.id, "Business workspace created", "business");
  });
  res.status(201).json(CreateWorkspaceResponse.parse(businessView(row)));
});
router.put("/workspace", requireBusiness, async (req, res): Promise<void> => {
  const input = cleanBusiness(UpdateWorkspaceBody.parse(req.body));
  validateContact(input);
  validateBusinessGstRegistration(input);
  const b = (res.locals.billing as Context).business!;
  const saved = await sql.transaction(async (trx) => {
    const row = await trx<BusinessRow>("bw_businesses").where("id", b.id).forUpdate().first();
    if (!row) throw new BillingError("Business not found.", 404);
    // Only validated editable fields are overwritten; branding and plan are server-owned.
    const data = JSON.stringify({ ...JSON.parse(row.data), ...input });
    await trx("bw_businesses").where("id", b.id).update({ data });
    return businessView({ ...row, data });
  });
  res.json(UpdateWorkspaceResponse.parse(saved));
});
export default router;
