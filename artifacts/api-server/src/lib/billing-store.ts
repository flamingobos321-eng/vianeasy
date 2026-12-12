import { randomBytes, randomUUID } from "node:crypto";
import type { Knex } from "knex";
import type { Business, CreditNoteInput, Customer, CustomerInput, Document, DocumentInput, Payment, PaymentInput } from "@workspace/api-zod";
import { sql } from "../db/connection";
import { BillingError, calculate, paise, rupees, today, validDate } from "./billing-math";
import {
  resolveBusinessGstRegistrationType, resolveCustomerGstTreatment, validateGstDocument,
} from "./gst-document-validation";
import { issuancePresentation, resolveEntitlement, usageWindow } from "./plan-entitlements";
import { nextDocumentNumber, resolveBankAccountSnapshot } from "./document-numbering";

export interface BusinessRow {
  id: string; owner_id: string; data: string; next_invoice: number; next_quotation: number; created_at: string;
}
export interface CustomerRow { id: string; business_id: string; name: string; data: string }
export interface DocumentRow {
  id: string; business_id: string; customer_id: string; kind: "invoice" | "quotation" | "credit_note"; number: string;
  date: string; due_date: string; state: string; total_paise: string | number; paid_paise: string | number;
  token: string; converted_id: string | null; sent_at: string | null; data: string; created_at: string;
}
export interface PaymentRow { id: string; business_id: string; document_id: string; amount_paise: number | string; date: string; data: string }
export const unpack = <T>(s: string): T => JSON.parse(s) as T;
export const businessView = (row: BusinessRow): Business => {
  const raw = unpack<Business>(row.data);
  const { name, stateCode, email, phone, gstin, address, upiId, logoUrl, signatureUrl,
    bankAccountHolder, bankName, bankAccountNumber, bankIfsc, bankBranch } = raw;
  return {
    id: row.id, createdAt: row.created_at, name, stateCode, email, phone, gstin,
    gstRegistrationType: resolveBusinessGstRegistrationType(raw),
     address, upiId, plan: resolveEntitlement(unpack(row.data)).plan, logoUrl, signatureUrl: signatureUrl ?? null,
    bankAccountHolder, bankName, bankAccountNumber, bankIfsc, bankBranch,
  };
};
export function creditedByInvoice(rows: DocumentRow[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of rows) {
    if (row.kind !== "credit_note" || row.state === "cancelled") continue;
    const sourceId = unpack<{ sourceDocumentId?: string | null }>(row.data).sourceDocumentId;
    if (!sourceId) continue;
    map.set(sourceId, (map.get(sourceId) ?? 0) + Number(row.total_paise));
  }
  return map;
}
export async function creditedPaiseForInvoice(trx: Knex | Knex.Transaction, businessId: string, invoiceId: string): Promise<number> {
  const rows = await trx<DocumentRow>("bw_documents").where({ business_id: businessId, kind: "credit_note" }).whereNot("state", "cancelled");
  return creditedByInvoice(rows).get(invoiceId) ?? 0;
}
export function documentView(row: DocumentRow, payments: PaymentRow[] = [], creditedPaise = 0): Document {
  const data = unpack<Document>(row.data);
  const paid = rupees(row.paid_paise);
  const total = rupees(row.total_paise);
  const netDuePaise = row.kind === "invoice" && row.state !== "cancelled"
    ? Math.max(0, Number(row.total_paise) - Number(row.paid_paise) - creditedPaise)
    : 0;
  const balance = rupees(netDuePaise);
  const status = row.state === "cancelled" ? "cancelled"
    : row.kind === "credit_note" ? "issued"
    : row.kind === "quotation" ? row.converted_id ? "invoiced" : "open"
    : netDuePaise <= 0 && Number(row.paid_paise) === 0 && creditedPaise > 0 ? "credited"
    : netDuePaise <= 0 ? "paid"
    : row.due_date < today() ? "overdue"
    : (paid > 0 || creditedPaise > 0) ? "part_paid" : "unpaid";
  return {
    ...data, id: row.id, number: row.number, customerId: row.customer_id,
    status, total, paid, balance, credited: row.kind === "invoice" ? rupees(creditedPaise) : 0,
    token: row.token, convertedId: row.converted_id,
    sentAt: row.sent_at, initialPayment: 0,
    payments: payments.filter((p) => p.document_id === row.id).map((p) => ({
      ...unpack<Payment>(p.data), id: p.id, amount: rupees(p.amount_paise), date: p.date,
    })),
  };
}
export async function addActivity(trx: Knex | Knex.Transaction, businessId: string, text: string, type: string) {
  await trx("bw_activity").insert({ id: randomUUID(), business_id: businessId, text, type, date: new Date().toISOString() });
}
export async function allDocuments(businessId: string, trx: Knex | Knex.Transaction = sql): Promise<Document[]> {
  const [rows, payments] = await Promise.all([
    trx<DocumentRow>("bw_documents").where("business_id", businessId).orderBy("created_at", "desc"),
    trx<PaymentRow>("bw_payments").where("business_id", businessId).orderBy("date", "desc"),
  ]);
  const creditedMap = creditedByInvoice(rows);
  return rows.map((r) => documentView(r, payments, r.kind === "invoice" ? (creditedMap.get(r.id) ?? 0) : 0));
}
export async function customerViews(businessId: string, docs?: Document[], trx: Knex | Knex.Transaction = sql): Promise<Customer[]> {
  const customers = await trx<CustomerRow>("bw_customers").where("business_id", businessId).orderBy("name");
  const documents = docs ?? await allDocuments(businessId, trx);
  return customers.map((row) => {
    const invoices = documents.filter((d) => d.customerId === row.id && d.kind === "invoice" && d.status !== "cancelled");
    const creditNotes = documents.filter((d) => d.customerId === row.id && d.kind === "credit_note" && d.status !== "cancelled");
    const invoiced = invoices.reduce((s, d) => s + paise(d.total), 0) - creditNotes.reduce((s, d) => s + paise(d.total), 0);
    const paid = invoices.reduce((s, d) => s + paise(d.paid), 0);
    const raw = unpack<CustomerInput>(row.data);
    return {
      ...raw,
      gstTreatment: resolveCustomerGstTreatment(raw),
      id: row.id, balance: rupees(invoiced - paid), invoiced: rupees(invoiced), paid: rupees(paid), documentCount: invoices.length,
    };
  });
}
export async function requireDocument(trx: Knex | Knex.Transaction, businessId: string, id: string, lock = false): Promise<DocumentRow> {
  let query = trx<DocumentRow>("bw_documents").where({ id, business_id: businessId });
  if (lock) query = query.forUpdate();
  const row = await query.first();
  if (!row) throw new BillingError("Document not found.", 404);
  return row;
}
export async function prepareDocument(trx: Knex.Transaction, business: BusinessRow, input: DocumentInput) {
  const b = businessView(business);
  const customer = await trx<CustomerRow>("bw_customers").where({ id: input.customerId, business_id: b.id }).first();
  if (!customer) throw new BillingError("Choose a customer from your business.", 404);
  const totals = calculate(input);
  const rawCustomer = unpack<CustomerInput>(customer.data);
  const customerData: CustomerInput = { ...rawCustomer, gstTreatment: resolveCustomerGstTreatment(rawCustomer) };
  const canonical = validateGstDocument(input, b, customerData, totals);
  return {
    b,
    customer,
    totals: { ...totals, stateTaxLabel: canonical.stateTaxLabel, documentClass: canonical.documentClass },
    customerData,
    input: canonical,
  };
}
export async function createInTransaction(trx: Knex.Transaction, business: BusinessRow, rawInput: DocumentInput): Promise<DocumentRow> {
  if (rawInput.kind === "credit_note") throw new BillingError("Issue credit notes from an existing invoice.");
  // Reacquire the tenant lock even for internal callers: quota + numbering share
  // one serialization point for create, copy and conversion.
  const locked = await trx<BusinessRow>("bw_businesses").where("id", business.id).forUpdate().first();
  if (!locked) throw new BillingError("Business not found.", 404);
  business = locked;
  const entitlement = resolveEntitlement(unpack(business.data));
  const businessData = unpack<Record<string, unknown>>(business.data);
  const hasProductDetails = rawInput.items.some((item) =>
    item.description?.trim() || item.specifications?.some((specification) => specification.name.trim() || specification.value.trim()));
  const hasProReferences = [rawInput.purchaseOrderNumber, rawInput.purchaseOrderDate, rawInput.vehicleNumber, rawInput.ewayBillNumber]
    .some((value) => value?.trim());
  if (entitlement.plan !== "pro" && (hasProductDetails || hasProReferences ||
    (rawInput.bankAccountId && rawInput.bankAccountId !== "legacy-default"))) {
    throw new BillingError("Product details and advanced document options require an active Pro plan.", 403);
  }
  const { b, customer, totals, customerData, input } = await prepareDocument(trx, business, rawInput);
  const window = usageWindow();
  const usage = await trx("bw_documents").where({ business_id: b.id, kind: input.kind })
    .where("created_at", ">=", window.start).where("created_at", "<", window.end).count({ count: "*" }).first();
  if (Number(usage?.count) >= entitlement.limit) {
    throw new BillingError(`Your ${entitlement.plan} monthly allowance of ${entitlement.limit} ${input.kind}s is used. Existing records remain accessible.`, 403);
  }
  const presentation = issuancePresentation(unpack(business.data), input.template);
  const initial = paise(input.initialPayment ?? 0);
  if (rupees(initial) !== (input.initialPayment ?? 0)) throw new BillingError("Received amount can have at most two decimal places.");
  if (initial > 0 && input.date > today()) throw new BillingError("A payment cannot be recorded for a future invoice date.");
  if (input.kind === "quotation" && initial !== 0) throw new BillingError("Record payments on an invoice, not on a quotation.");
  if (initial > paise(totals.total)) throw new BillingError("Received amount cannot exceed the total.");
  const number = await nextDocumentNumber(trx, business, input.kind, input.date);
  const bankAccountSnapshot = resolveBankAccountSnapshot(businessData, input.bankAccountId);
  const signatureUrl = entitlement.plan === "pro" && typeof businessData.signatureUrl === "string" ? businessData.signatureUrl : null;
  const businessSnapshot = { ...b, signatureUrl, upiQrEnabled: entitlement.plan === "pro" };
  const snapshot = {
    ...input, bankAccountSnapshot, presentation, initialPayment: 0,
    customerName: customer.name, ...totals, _customer: customerData, _business: businessSnapshot,
  };
  const row: DocumentRow = {
    id: randomUUID(), business_id: b.id, customer_id: customer.id, kind: input.kind, number,
    date: input.date, due_date: input.dueDate, state: "active",
    total_paise: paise(totals.total), paid_paise: initial,
    token: randomBytes(32).toString("hex"), converted_id: null, sent_at: null,
    data: JSON.stringify(snapshot), created_at: new Date().toISOString(),
  };
  await trx("bw_documents").insert(row);
  if (input.kind === "invoice" || input.kind === "quotation") {
    await trx("bw_businesses").where("id", b.id).increment(input.kind === "invoice" ? "next_invoice" : "next_quotation", 1);
  }
  if (initial > 0) {
    const payment: PaymentInput = { amount: rupees(initial), mode: input.paymentMode ?? "cash", date: input.date, note: "Payment recorded at creation" };
    await trx("bw_payments").insert({
      id: randomUUID(), business_id: b.id, document_id: row.id, amount_paise: initial,
      date: payment.date, data: JSON.stringify(payment),
    });
  }
  await addActivity(trx, b.id, `${number} created for ${customer.name}`, input.kind);
  return row;
}
export async function createDocument(businessId: string, input: DocumentInput) {
  return sql.transaction(async (trx) => {
    const b = await trx<BusinessRow>("bw_businesses").where("id", businessId).forUpdate().first();
    if (!b) throw new BillingError("Business not found.", 404);
    return createInTransaction(trx, b, input);
  });
}

export async function createCreditNote(businessId: string, sourceInvoiceId: string, input: CreditNoteInput): Promise<DocumentRow> {
  return sql.transaction(async (trx) => {
    const business = await trx<BusinessRow>("bw_businesses").where("id", businessId).forUpdate().first();
    if (!business) throw new BillingError("Business not found.", 404);
    const source = await requireDocument(trx, businessId, sourceInvoiceId, true);
    if (source.kind !== "invoice" || source.state === "cancelled") {
      throw new BillingError("Credit notes can only be issued against an active invoice.", 409);
    }
    if (!validDate(input.date) || input.date < source.date) {
      throw new BillingError("Credit note date must be a valid date on or after the invoice date.");
    }
    const businessJson = unpack<Record<string, unknown>>(business.data);
    const sourceData = unpack<Document & { _customer: CustomerInput; _business: Business }>(source.data);
    const template = resolveEntitlement(businessJson).plan === "pro" ? (sourceData.template ?? "standard") : "standard";
    const cnInput: DocumentInput = {
      template,
      kind: "credit_note",
      customerId: source.customer_id,
      date: input.date,
      dueDate: input.date,
      taxType: sourceData.taxType,
      inclusive: sourceData.inclusive,
      items: input.items.map((it) => ({
        kind: it.kind ?? "goods",
        name: it.name.trim(),
        description: it.description?.trim() ?? "",
        specifications: it.specifications ?? [],
        hsn: it.hsn?.trim() ?? "",
        unit: it.unit?.trim().toUpperCase() ?? "",
        quantity: it.quantity,
        rate: it.rate,
        discountPercent: it.discountPercent ?? 0,
        taxPreference: it.taxPreference ?? "taxable",
        gstRate: sourceData.taxType === "no_gst" ? 0 : it.gstRate,
      })),
      notes: input.notes?.trim() ?? "",
      placeOfSupply: sourceData.placeOfSupply ?? "",
      deliveryDifferent: !!sourceData.deliveryDifferent,
      deliveryName: sourceData.deliveryName ?? "",
      deliveryAddress: sourceData.deliveryAddress ?? "",
      deliveryStateCode: sourceData.deliveryStateCode ?? "",
      reverseCharge: !!sourceData.reverseCharge,
      hsnRequirement: sourceData.hsnRequirement ?? "four_digit",
      paymentTerms: "",
      deliveryTerms: "",
      authorisedSignatory: sourceData.authorisedSignatory ?? "",
      signatoryDesignation: sourceData.signatoryDesignation ?? "",
      initialPayment: 0,
    };
    const totals = calculate(cnInput);
    const alreadyCredited = await creditedPaiseForInvoice(trx, businessId, source.id);
    const remaining = Math.max(0, Number(source.total_paise) - alreadyCredited);
    if (paise(totals.total) > remaining) {
      throw new BillingError(
        `Credit note total cannot exceed the remaining creditable amount of ₹${rupees(remaining).toFixed(2)} for ${source.number}.`,
      );
    }
    const number = await nextDocumentNumber(trx, business, "credit_note", input.date);
    const presentation = issuancePresentation(businessJson, template);
    const snapshot = {
      ...cnInput,
      presentation,
      initialPayment: 0,
      customerName: sourceData.customerName,
      sourceDocumentId: source.id,
      sourceDocumentNumber: source.number,
      creditReason: input.reason?.trim() ?? "",
      ...totals,
      stateTaxLabel: sourceData.stateTaxLabel,
      documentClass: "credit_note" as const,
      _customer: sourceData._customer,
      _business: {
        ...businessView(business),
        signatureUrl: resolveEntitlement(businessJson).plan === "pro" && typeof businessJson.signatureUrl === "string"
          ? businessJson.signatureUrl : null,
      },
      bankAccountSnapshot: sourceData.bankAccountSnapshot ?? null,
    };
    const row: DocumentRow = {
      id: randomUUID(),
      business_id: businessId,
      customer_id: source.customer_id,
      kind: "credit_note",
      number,
      date: input.date,
      due_date: input.date,
      state: "active",
      total_paise: paise(totals.total),
      paid_paise: 0,
      token: randomBytes(32).toString("hex"),
      converted_id: null,
      sent_at: null,
      data: JSON.stringify(snapshot),
      created_at: new Date().toISOString(),
    };
    await trx("bw_documents").insert(row);
    await addActivity(trx, businessId, `${number} issued against ${source.number} for ${sourceData.customerName}`, "credit_note");
    return row;
  });
}
