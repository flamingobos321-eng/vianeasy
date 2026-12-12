import { Router } from "express";
import { randomUUID } from "node:crypto";
import {
  CreateDocumentBody, CreateDocumentResponse, GetDocumentParams, GetDocumentResponse,
  ListDocumentsQueryParams, ListDocumentsResponse, UpdateDocumentBody, UpdateDocumentParams, UpdateDocumentResponse,
  RecordPaymentBody, RecordPaymentParams, RecordPaymentResponse, DocumentActionParams, DocumentActionBody, DocumentActionResponse,
  CreateCreditNoteParams, CreateCreditNoteBody, CreateCreditNoteResponse,
  CreateDocumentDraftBody, CreateDocumentDraftResponse, GetDocumentDraftParams, GetDocumentDraftResponse,
  ListDocumentDraftsResponse, UpdateDocumentDraftParams, UpdateDocumentDraftBody, UpdateDocumentDraftResponse,
  DeleteDocumentDraftParams, DeleteDocumentDraftResponse, IssueDocumentDraftParams, IssueDocumentDraftBody, IssueDocumentDraftResponse,
  GetPublicDocumentParams, GetPublicDocumentResponse, type DocumentInput,
} from "@workspace/api-zod";
import { sql } from "../db/connection";
import { BillingError, paise, rupees, today, validDate } from "../lib/billing-math";
import { resolveEntitlement } from "../lib/plan-entitlements";
import { resolveBankAccountSnapshot } from "../lib/document-numbering";
import {
  addActivity, allDocuments, businessView, createCreditNote, createDocument, createInTransaction,
  creditedPaiseForInvoice, documentView, prepareDocument, requireDocument, unpack, type BusinessRow, type PaymentRow,
} from "../lib/billing-store";
import { businessId, requireUser, requireBusiness } from "./billing-context";

const router = Router();
type DraftRow = { id: string; business_id: string; kind: "invoice" | "quotation"; data: string; created_at: string; updated_at: string };
function requireProForDrafts(business: BusinessRow | undefined) {
  if (!business || resolveEntitlement(unpack(business.data)).plan !== "pro") {
    throw new BillingError("Saved drafts require an active Pro plan.", 403);
  }
}
// Token links are intentionally public, unguessable, and excluded from request logs.
router.get("/public/documents/:token", async (req, res): Promise<void> => {
  const { token } = GetPublicDocumentParams.parse(req.params);
  if (!/^[a-f0-9]{64}$/.test(token)) throw new BillingError("Document not found.", 404);
  const row = await sql("bw_documents").where({ token }).first();
  if (!row) throw new BillingError("Document not found.", 404);
  const data = unpack<{
    _business: unknown;
    _customer: { name: string; gstin?: string; gstTreatment?: string; address?: string; stateCode?: string };
  }>(row.data);
  const payments = await sql<PaymentRow>("bw_payments").where({ document_id: row.id, business_id: row.business_id });
  const credited = row.kind === "invoice" ? await creditedPaiseForInvoice(sql, row.business_id, row.id) : 0;
  const doc = documentView(row, payments, credited);
  // No payment notes or customer contact details are exposed by a shared link.
  doc.payments = doc.payments.map((p) => ({ id: p.id, amount: p.amount, mode: p.mode, date: p.date }));
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  res.json(GetPublicDocumentResponse.parse({
    document: doc, business: data._business,
    customer: {
      name: data._customer.name, gstin: data._customer.gstin, gstTreatment: data._customer.gstTreatment,
      address: data._customer.address, stateCode: data._customer.stateCode,
    },
  }));
});

router.use("/documents", requireUser, requireBusiness);
router.use("/drafts", requireUser, requireBusiness);
router.get("/drafts", async (_req, res): Promise<void> => {
  const b = businessId(res.locals);
  const rows = await sql<DraftRow>("bw_document_drafts").where({ business_id: b }).orderBy("updated_at", "desc");
  res.json(ListDocumentDraftsResponse.parse(rows.map((row) => ({
    id: row.id, kind: row.kind, data: unpack<Record<string, unknown>>(row.data), updatedAt: row.updated_at,
  }))));
});
router.post("/drafts", async (req, res): Promise<void> => {
  const input = CreateDocumentDraftBody.parse(req.body);
  const b = businessId(res.locals);
  const business = (res.locals.billing as { business?: BusinessRow }).business;
  requireProForDrafts(business);
  const id = randomUUID();
  const now = new Date().toISOString();
  const data = JSON.stringify(input.data ?? {});
  if (Buffer.byteLength(data) > 200_000) throw new BillingError("This draft is too large to save.", 413);
  await sql("bw_document_drafts").insert({ id, business_id: b, kind: input.kind, data, created_at: now, updated_at: now });
  res.status(201).json(CreateDocumentDraftResponse.parse({ id, kind: input.kind, data: JSON.parse(data), updatedAt: now }));
});
router.get("/drafts/:id", async (req, res): Promise<void> => {
  const { id } = GetDocumentDraftParams.parse(req.params);
  const b = businessId(res.locals);
  const row = await sql<DraftRow>("bw_document_drafts").where({ id, business_id: b }).first();
  if (!row) throw new BillingError("Draft not found.", 404);
  res.json(GetDocumentDraftResponse.parse({ id, kind: row.kind, data: unpack(row.data), updatedAt: row.updated_at }));
});
router.put("/drafts/:id", async (req, res): Promise<void> => {
  const { id } = UpdateDocumentDraftParams.parse(req.params);
  const input = UpdateDocumentDraftBody.parse(req.body);
  const b = businessId(res.locals);
  const business = (res.locals.billing as { business?: BusinessRow }).business;
  requireProForDrafts(business);
  const data = JSON.stringify(input.data ?? {});
  if (Buffer.byteLength(data) > 200_000) throw new BillingError("This draft is too large to save.", 413);
  const updatedAt = new Date().toISOString();
  const count = await sql<DraftRow>("bw_document_drafts").where({ id, business_id: b })
    .update({ kind: input.kind, data, updated_at: updatedAt });
  if (!count) throw new BillingError("Draft not found.", 404);
  res.json(UpdateDocumentDraftResponse.parse({ id, kind: input.kind, data: JSON.parse(data), updatedAt }));
});
router.delete("/drafts/:id", async (req, res): Promise<void> => {
  const { id } = DeleteDocumentDraftParams.parse(req.params);
  const b = businessId(res.locals);
  const deleted = await sql<DraftRow>("bw_document_drafts").where({ id, business_id: b }).delete();
  if (!deleted) throw new BillingError("Draft not found.", 404);
  res.json(DeleteDocumentDraftResponse.parse({ success: true }));
});
router.post("/drafts/:id/issue", async (req, res): Promise<void> => {
  const { id } = IssueDocumentDraftParams.parse(req.params);
  const input = IssueDocumentDraftBody.parse(req.body) as DocumentInput;
  const b = businessId(res.locals);
  const result = await sql.transaction(async (trx) => {
    const business = await trx<BusinessRow>("bw_businesses").where("id", b).forUpdate().first();
    if (!business) throw new BillingError("Business not found.", 404);
    const draft = await trx<DraftRow>("bw_document_drafts").where({ id, business_id: b }).forUpdate().first();
    if (!draft) throw new BillingError("Draft not found.", 404);
    if (draft.kind !== input.kind) throw new BillingError("Draft type cannot be changed.");
    const document = await createInTransaction(trx, business, input);
    await trx("bw_document_drafts").where({ id, business_id: b }).delete();
    return document;
  });
  const payments = await sql<PaymentRow>("bw_payments").where({ document_id: result.id, business_id: b });
  res.status(201).json(IssueDocumentDraftResponse.parse(documentView(result, payments)));
});
router.get("/documents", async (req, res): Promise<void> => {
  const q = ListDocumentsQueryParams.parse(req.query);
  let docs = await allDocuments(businessId(res.locals));
  if (q.kind) docs = docs.filter((d) => d.kind === q.kind);
  if (q.status && q.status !== "all") docs = docs.filter((d) => q.status === "unpaid" ? d.kind === "invoice" && d.balance > 0 : d.status === q.status);
  if (q.search) {
    const s = q.search.toLowerCase();
    docs = docs.filter((d) => d.number.toLowerCase().includes(s) || d.customerName.toLowerCase().includes(s));
  }
  res.json(ListDocumentsResponse.parse(docs));
});
router.post("/documents", async (req, res): Promise<void> => {
  const input = CreateDocumentBody.parse(req.body);
  const b = businessId(res.locals);
  const row = await createDocument(b, input);
  const payments = await sql<PaymentRow>("bw_payments").where({ document_id: row.id, business_id: b });
  res.status(201).json(CreateDocumentResponse.parse(documentView(row, payments)));
});
router.get("/documents/:id", async (req, res): Promise<void> => {
  const { id } = GetDocumentParams.parse(req.params);
  const b = businessId(res.locals);
  const row = await requireDocument(sql, b, id);
  const payments = await sql<PaymentRow>("bw_payments").where({ document_id: id, business_id: b }).orderBy("date", "desc");
  const credited = row.kind === "invoice" ? await creditedPaiseForInvoice(sql, b, id) : 0;
  res.json(GetDocumentResponse.parse(documentView(row, payments, credited)));
});
router.put("/documents/:id", async (req, res): Promise<void> => {
  const { id } = UpdateDocumentParams.parse(req.params);
  const input = UpdateDocumentBody.parse(req.body);
  if (input.kind === "credit_note") throw new BillingError("Credit notes cannot be edited after issuance.", 409);
  const b = businessId(res.locals);
  await sql.transaction(async (trx) => {
    const business = await trx<BusinessRow>("bw_businesses").where("id", b).forUpdate().first();
    const row = await requireDocument(trx, b, id, true);
    if (row.kind === "credit_note") throw new BillingError("Credit notes cannot be edited after issuance.", 409);
    if (row.state === "cancelled" || row.converted_id) throw new BillingError("Cancelled or converted documents cannot be edited.", 409);
    if (row.kind !== input.kind) throw new BillingError("Document type cannot be changed.");
    if ((input.initialPayment ?? 0) !== 0) throw new BillingError("Use Record payment to add receipts to an existing invoice.");
    const credited = row.kind === "invoice" ? await creditedPaiseForInvoice(trx, b, id) : 0;
    if (credited > 0) throw new BillingError("Invoices with active credit notes cannot be edited.", 409);
    const plan = resolveEntitlement(unpack(business!.data)).plan;
    const original = unpack<DocumentInput & {
      bankAccountSnapshot?: unknown;
      _business?: { plan?: string; signatureUrl?: string | null; upiQrEnabled?: boolean };
    }>(row.data);
    if (plan !== "pro") {
      const originalItems = original.items;
      const addsOrChangesDetails = input.items.some((item) => {
        if (!item.description?.trim() && !item.specifications?.some((specification) => specification.name.trim() || specification.value.trim())) {
          return false;
        }
        return !originalItems.some((original) =>
          (original.description?.trim() ?? "") === (item.description?.trim() ?? "") &&
          JSON.stringify(original.specifications ?? []) === JSON.stringify(item.specifications ?? []));
      });
      const referenceFields = ["purchaseOrderNumber", "purchaseOrderDate", "vehicleNumber", "ewayBillNumber"] as const;
      const addsOrChangesReferences = referenceFields.some((field) =>
        (input[field] ?? "") !== (original[field] ?? ""));
      const changesBank = (input.bankAccountId ?? "") !== (original.bankAccountId ?? "");
      if (addsOrChangesDetails || addsOrChangesReferences || changesBank) {
        throw new BillingError("New product details and advanced document options require an active Pro plan.", 403);
      }
    }
    const { totals, customer, customerData, input: canonical } = await prepareDocument(trx, business!, input);
    if (paise(totals.total) < Number(row.paid_paise)) throw new BillingError("The total cannot be less than payments already recorded.");
    const businessData = unpack<Record<string, unknown>>(business!.data);
    const snapshot = {
      ...canonical, initialPayment: 0, customerName: customer.name, ...totals,
      bankAccountSnapshot: canonical.bankAccountId
        ? resolveBankAccountSnapshot(businessData, canonical.bankAccountId)
        : null,
      // Presentation is fixed at issuance, including absence on legacy records.
      template: unpack<DocumentInput>(row.data).template,
      presentation: documentView(row).presentation,
      _customer: customerData,
      _business: {
        ...businessView(business!),
        signatureUrl: plan === "pro" && typeof businessData.signatureUrl === "string"
          ? businessData.signatureUrl : original._business?.signatureUrl ?? null,
        upiQrEnabled: plan === "pro" || (original._business?.upiQrEnabled ?? original._business?.plan === "pro"),
      },
    };
    await trx("bw_documents").where({ id, business_id: b }).update({
      customer_id: input.customerId, date: input.date, due_date: input.dueDate,
      total_paise: paise(totals.total), data: JSON.stringify(snapshot),
    });
    await addActivity(trx, b, `${row.number} updated`, "document");
  });
  const row = await requireDocument(sql, b, id);
  const payments = await sql<PaymentRow>("bw_payments").where({ document_id: id, business_id: b });
  const credited = row.kind === "invoice" ? await creditedPaiseForInvoice(sql, b, id) : 0;
  res.json(UpdateDocumentResponse.parse(documentView(row, payments, credited)));
});
router.post("/documents/:id/payments", async (req, res): Promise<void> => {
  const { id } = RecordPaymentParams.parse(req.params);
  const input = RecordPaymentBody.parse(req.body);
  if (!validDate(input.date) || input.date > today()) throw new BillingError("Payment date must be valid and cannot be in the future.");
  const amount = paise(input.amount);
  if (amount <= 0 || rupees(amount) !== input.amount) throw new BillingError("Enter a positive payment with no more than two decimal places.");
  const b = businessId(res.locals);
  await sql.transaction(async (trx) => {
    const row = await requireDocument(trx, b, id, true);
    if (row.kind !== "invoice" || row.state === "cancelled") throw new BillingError("Payments can only be recorded on active invoices.");
    if (input.date < row.date) throw new BillingError("Payment date cannot be before the invoice date.");
    const credited = await creditedPaiseForInvoice(trx, b, id);
    const balance = Math.max(0, Number(row.total_paise) - Number(row.paid_paise) - credited);
    if (amount > balance) throw new BillingError("Payment cannot exceed the outstanding balance.");
    await trx("bw_payments").insert({
      id: randomUUID(), business_id: b, document_id: id, amount_paise: amount, date: input.date, data: JSON.stringify(input),
    });
    await trx("bw_documents").where({ id, business_id: b }).increment("paid_paise", amount);
    await addActivity(trx, b, `₹${rupees(amount).toLocaleString("en-IN")} received for ${row.number}`, "payment");
  });
  const row = await requireDocument(sql, b, id);
  const payments = await sql<PaymentRow>("bw_payments").where({ document_id: id, business_id: b }).orderBy("date", "desc");
  const credited = await creditedPaiseForInvoice(sql, b, id);
  res.json(RecordPaymentResponse.parse(documentView(row, payments, credited)));
});
router.post("/documents/:id/credit-notes", async (req, res): Promise<void> => {
  const { id } = CreateCreditNoteParams.parse(req.params);
  const input = CreateCreditNoteBody.parse(req.body);
  const b = businessId(res.locals);
  const row = await createCreditNote(b, id, input);
  res.status(201).json(CreateCreditNoteResponse.parse(documentView(row, [])));
});
router.post("/documents/:id/action", async (req, res): Promise<void> => {
  const { id } = DocumentActionParams.parse(req.params);
  const { action } = DocumentActionBody.parse(req.body);
  const b = businessId(res.locals);
  const result = await sql.transaction(async (trx) => {
    const business = await trx<BusinessRow>("bw_businesses").where("id", b).forUpdate().first();
    const row = await requireDocument(trx, b, id, true);
    if (action === "copy" || action === "convert") {
      if (row.kind === "credit_note") throw new BillingError("Credit notes cannot be duplicated or converted.", 409);
      if (action === "convert" && (row.kind !== "quotation" || row.state === "cancelled")) throw new BillingError("Only an active quotation can be converted.");
      if (action === "convert" && row.converted_id) return requireDocument(trx, b, row.converted_id);
      const input = CreateDocumentBody.parse({
        ...unpack<DocumentInput>(row.data), kind: action === "convert" ? "invoice" : row.kind,
        // Copies/conversions are new issuances, not inherited paid entitlements.
        template: undefined,
        date: today(), dueDate: new Date(`${today()}T12:00:00Z`).toISOString().slice(0, 10),
        initialPayment: 0,
      });
      const due = new Date(`${today()}T12:00:00Z`);
      due.setUTCDate(due.getUTCDate() + 15);
      input.dueDate = due.toISOString().slice(0, 10);
      const created = await createInTransaction(trx, business!, input);
      if (action === "convert") {
        await trx("bw_documents").where({ id, business_id: b }).update({ converted_id: created.id });
        await addActivity(trx, b, `${row.number} converted to ${created.number}`, "quotation");
      }
      return created;
    }
    if (row.state === "cancelled" || row.converted_id) throw new BillingError("This document is already cancelled or converted.", 409);
    if (action === "cancel") {
      if (Number(row.paid_paise) > 0) throw new BillingError("An invoice with recorded payments cannot be cancelled. Issue a credit note instead.", 409);
      if (row.kind === "invoice" && (await creditedPaiseForInvoice(trx, b, id)) > 0) {
        throw new BillingError("An invoice with active credit notes cannot be cancelled. Cancel the credit notes first.", 409);
      }
      await trx("bw_documents").where({ id, business_id: b }).update({ state: "cancelled" });
      await addActivity(trx, b, `${row.number} cancelled`, "document");
    } else {
      await trx("bw_documents").where({ id, business_id: b }).update({ sent_at: new Date().toISOString() });
      await addActivity(trx, b, `${row.number} marked as shared (delivery not verified)`, "document");
    }
    return requireDocument(trx, b, id);
  });
  const payments = await sql<PaymentRow>("bw_payments").where({ document_id: result.id, business_id: b });
  const credited = result.kind === "invoice" ? await creditedPaiseForInvoice(sql, b, result.id) : 0;
  res.json(DocumentActionResponse.parse(documentView(result, payments, credited)));
});
export default router;
