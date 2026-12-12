import { Router } from "express";
import { randomUUID } from "node:crypto";
import {
  CreateWorkspaceBody, CreateWorkspaceResponse, GetNotificationPreferencesResponse,
  GetWorkspaceResponse, GetDocumentPreferencesResponse, UpdateDocumentPreferencesBody, UpdateDocumentPreferencesResponse,
  UpdateNotificationPreferencesBody, UpdateNotificationPreferencesResponse,
  UpdateWorkspaceBody, UpdateWorkspaceResponse,
  type BusinessInput,
} from "@workspace/api-zod";
import { sql } from "../db/connection";
import { BillingError } from "../lib/billing-math";
import { addActivity, businessView, type BusinessRow } from "../lib/billing-store";
import { resolveBusinessGstRegistrationType, validateBusinessGstRegistration } from "../lib/gst-document-validation";
import { createProTrial, resolveEntitlement } from "../lib/plan-entitlements";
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
router.get("/workspace/document-preferences", requireBusiness, async (_req, res): Promise<void> => {
  const ctx = res.locals.billing as Context;
  const business = ctx.business!;
  const data = JSON.parse(business.data) as Record<string, any>;
  const saved = data._documentPreferences ?? {};
  const hasLegacyBank = [data.bankAccountHolder, data.bankName, data.bankAccountNumber, data.bankIfsc, data.bankBranch].some((v) => String(v ?? "").trim());
  const response = {
    plan: resolveEntitlement(data).plan,
    bankAccounts: saved.bankAccounts ?? (hasLegacyBank ? [{
      id: "legacy-default",
      label: "Primary bank account",
      accountHolder: data.bankAccountHolder ?? "",
      bankName: data.bankName ?? "",
      accountNumber: data.bankAccountNumber ?? "",
      ifsc: data.bankIfsc ?? "",
      branch: data.bankBranch ?? "",
    }] : []),
    termsPresets: saved.termsPresets ?? [],
    numbering: saved.numbering ?? {
      invoicePrefix: "INV", quotationPrefix: "QT", creditNotePrefix: "CN",
      financialYear: false, startNumber: 1,
    },
    whatsappTemplates: saved.whatsappTemplates ?? {
      invoice: "Hello {customer}, here is invoice {invoice} for {amount}. {link}",
      reminder: "Hello {customer}, a payment of {amount} is due for invoice {invoice}. {link}",
    },
  };
  res.json(GetDocumentPreferencesResponse.parse(response));
});
router.put("/workspace/document-preferences", requireBusiness, async (req, res): Promise<void> => {
  const input = UpdateDocumentPreferencesBody.parse(req.body);
  const numbering = {
    ...input.numbering,
    invoicePrefix: input.numbering.invoicePrefix.trim().toUpperCase(),
    quotationPrefix: input.numbering.quotationPrefix.trim().toUpperCase(),
    creditNotePrefix: input.numbering.creditNotePrefix.trim().toUpperCase(),
  };
  if ([numbering.invoicePrefix, numbering.quotationPrefix, numbering.creditNotePrefix]
    .some((prefix) => !/^[A-Za-z0-9_-]+$/.test(prefix))) {
    throw new BillingError("Number prefixes can use letters, numbers, hyphens, and underscores only.");
  }
  if (new Set([numbering.invoicePrefix, numbering.quotationPrefix, numbering.creditNotePrefix]).size !== 3) {
    throw new BillingError("Invoice, quotation, and credit note prefixes must be different.");
  }
  if (input.bankAccounts.some((x) => !x.label.trim()) || input.termsPresets.some((x) => !x.name.trim()) ||
    !input.whatsappTemplates.invoice.trim() || !input.whatsappTemplates.reminder.trim()) {
    throw new BillingError("Give every saved account and terms preset a name, and keep both WhatsApp messages non-empty.");
  }
  const ctx = res.locals.billing as Context;
  const saved = await sql.transaction(async (trx) => {
    const row = await trx<BusinessRow>("bw_businesses").where("id", ctx.business!.id).forUpdate().first();
    if (!row) throw new BillingError("Business not found.", 404);
    const data = JSON.parse(row.data) as Record<string, any>;
    if (resolveEntitlement(data).plan !== "pro") throw new BillingError("Document presets and custom numbering require Pro.", 403);
    const ids = [...input.bankAccounts.map((x) => x.id), ...input.termsPresets.map((x) => x.id)];
    if (new Set(ids).size !== ids.length) throw new BillingError("Saved preset IDs must be unique.");
    const prefs = {
      bankAccounts: input.bankAccounts.map((x) => ({ ...x, label: x.label.trim(), ifsc: (x.ifsc ?? "").trim().toUpperCase() })),
      termsPresets: input.termsPresets.map((x) => ({ ...x, name: x.name.trim() })),
      numbering,
      whatsappTemplates: {
        invoice: input.whatsappTemplates.invoice.trim(),
        reminder: input.whatsappTemplates.reminder.trim(),
      },
    };
    data._documentPreferences = prefs;
    await trx("bw_businesses").where("id", row.id).update({ data: JSON.stringify(data) });
    return { ...prefs, plan: "pro" as const };
  });
  res.json(UpdateDocumentPreferencesResponse.parse(saved));
});
export default router;
