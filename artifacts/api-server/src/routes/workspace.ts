import { Router } from "express";
import { randomUUID } from "node:crypto";
import {
  CreateWorkspaceBody, CreateWorkspaceResponse, GetNotificationPreferencesResponse,
  GetWorkspaceResponse, UpdateNotificationPreferencesBody, UpdateNotificationPreferencesResponse,
  UpdateWorkspaceBody, UpdateWorkspaceResponse,
  type BusinessInput,
} from "@workspace/api-zod";
import { sql } from "../db/connection";
import { BillingError } from "../lib/billing-math";
import { addActivity, businessView, type BusinessRow } from "../lib/billing-store";
import { resolveBusinessGstRegistrationType, validateBusinessGstRegistration } from "../lib/gst-document-validation";
import { createProTrial } from "../lib/plan-entitlements";
import { claimReferral } from "../lib/referrals";
import { getEmailNotificationPreferences, setTrialReminderEmailPreference } from "../lib/trial-reminders";
import { requireUser, requireBusiness, validateContact, type Context } from "./billing-context";

const router = Router();
router.use("/workspace", requireUser);
const cleanBusiness = (input: BusinessInput) => {
  const { referralCode: _ignoredReferralCode, ...rest } = input;
  const gstin = rest.gstin?.trim().toUpperCase() ?? "";
  const gstRegistrationType = resolveBusinessGstRegistrationType({ ...rest, gstin });
  return {
    ...rest, name: rest.name.trim(), gstRegistrationType, gstin,
    email: rest.email?.trim() ?? "", phone: rest.phone?.trim() ?? "",
    address: rest.address?.trim() ?? "", upiId: rest.upiId?.trim() ?? "",
    ...(rest.bankAccountHolder !== undefined && { bankAccountHolder: rest.bankAccountHolder.trim() }),
    ...(rest.bankName !== undefined && { bankName: rest.bankName.trim() }),
    ...(rest.bankAccountNumber !== undefined && { bankAccountNumber: rest.bankAccountNumber.trim() }),
    ...(rest.bankIfsc !== undefined && { bankIfsc: rest.bankIfsc.trim().toUpperCase() }),
    ...(rest.bankBranch !== undefined && { bankBranch: rest.bankBranch.trim() }),
  };
};
router.get("/workspace", async (_req, res): Promise<void> => {
  const ctx = res.locals.billing as Context;
  const row = await sql<BusinessRow>("bw_businesses").where("owner_id", ctx.userId).first();
  res.json(GetWorkspaceResponse.parse({ business: row ? businessView(row) : null }));
});
router.post("/workspace", async (req, res): Promise<void> => {
  const parsed = CreateWorkspaceBody.parse(req.body);
  const referralCode = parsed.referralCode?.trim() ?? "";
  const input = cleanBusiness(parsed);
  validateContact(input);
  validateBusinessGstRegistration(input);
  const ctx = res.locals.billing as Context;
  const existing = await sql("bw_businesses").where("owner_id", ctx.userId).first();
  if (existing) throw new BillingError("You already have a business workspace.", 409);
  const now = new Date();
  const row: BusinessRow = { id: randomUUID(), owner_id: ctx.userId, data: JSON.stringify({ ...input, plan: "free", _trial: createProTrial(now) }), next_invoice: 1, next_quotation: 1, created_at: now.toISOString() };
  await sql.transaction(async (trx) => {
    await trx("bw_businesses").insert(row);
    if (referralCode) {
      await claimReferral(row, referralCode, trx, now);
    }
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
router.get("/workspace/notification-preferences", requireBusiness, async (_req, res): Promise<void> => {
  const b = (res.locals.billing as Context).business!;
  res.json(GetNotificationPreferencesResponse.parse(getEmailNotificationPreferences(JSON.parse(b.data))));
});
router.patch("/workspace/notification-preferences", requireBusiness, async (req, res): Promise<void> => {
  const b = (res.locals.billing as Context).business!;
  const input = UpdateNotificationPreferencesBody.parse(req.body);
  const prefs = await setTrialReminderEmailPreference(b.id, input.trialReminderEmails, "settings");
  res.json(UpdateNotificationPreferencesResponse.parse(prefs));
});
export default router;
