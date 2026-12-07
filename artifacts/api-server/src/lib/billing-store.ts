import { randomBytes, randomUUID } from "node:crypto";
import type { Knex } from "knex";
import type { Business, Customer, CustomerInput, Document, DocumentInput, Payment, PaymentInput } from "@workspace/api-zod";
import { sql } from "../db/connection";
import { BillingError, calculate, paise, rupees, today } from "./billing-math";
import { issuancePresentation, resolveEntitlement, usageWindow } from "./plan-entitlements";

export interface BusinessRow {
  id: string; owner_id: string; data: string; next_invoice: number; next_quotation: number; created_at: string;
}
export interface CustomerRow { id: string; business_id: string; name: string; data: string }
export interface DocumentRow {
  id: string; business_id: string; customer_id: string; kind: "invoice" | "quotation"; number: string;
  date: string; due_date: string; state: string; total_paise: string | number; paid_paise: string | number;
  token: string; converted_id: string | null; sent_at: string | null; data: string; created_at: string;
}
export interface PaymentRow { id: string; business_id: string; document_id: string; amount_paise: number | string; date: string; data: string }
export const unpack = <T>(s: string): T => JSON.parse(s) as T;
export const businessView = (row: BusinessRow): Business => {
  const { name, stateCode, email, phone, gstin, address, upiId, logoUrl,
    bankAccountHolder, bankName, bankAccountNumber, bankIfsc, bankBranch } = unpack<Business>(row.data);
  return { id: row.id, createdAt: row.created_at, name, stateCode, email, phone, gstin, address, upiId, plan: resolveEntitlement(unpack(row.data)).plan, logoUrl,
    bankAccountHolder, bankName, bankAccountNumber, bankIfsc, bankBranch };
};
export function documentView(row: DocumentRow, payments: PaymentRow[] = []): Document {
  const data = unpack<Document>(row.data);
  const paid = rupees(row.paid_paise);
  const total = rupees(row.total_paise);
  const balance = row.state === "cancelled" || row.kind === "quotation" ? 0 : rupees(Number(row.total_paise) - Number(row.paid_paise));
  const status = row.state === "cancelled" ? "cancelled"
    : row.kind === "quotation" ? row.converted_id ? "invoiced" : "open"
    : balance <= 0 ? "paid"
    : row.due_date < today() ? "overdue"
    : paid > 0 ? "part_paid" : "unpaid";
  return {
    ...data, id: row.id, number: row.number, customerId: row.customer_id,
    status, total, paid, balance, token: row.token, convertedId: row.converted_id,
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
  return rows.map((r) => documentView(r, payments));
}
export async function customerViews(businessId: string, docs?: Document[], trx: Knex | Knex.Transaction = sql): Promise<Customer[]> {
  const customers = await trx<CustomerRow>("bw_customers").where("business_id", businessId).orderBy("name");
  const documents = docs ?? await allDocuments(businessId, trx);
  return customers.map((row) => {
    const invoices = documents.filter((d) => d.customerId === row.id && d.kind === "invoice" && d.status !== "cancelled");
    const invoiced = invoices.reduce((s, d) => s + paise(d.total), 0);
    const paid = invoices.reduce((s, d) => s + paise(d.paid), 0);
    return { ...unpack<CustomerInput>(row.data), id: row.id, balance: rupees(invoiced - paid), invoiced: rupees(invoiced), paid: rupees(paid), documentCount: invoices.length };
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
  if (input.taxType !== "no_gst" && !b.gstin) {
    throw new BillingError("Add your business GSTIN in Settings before issuing a GST document.");
  }
  const customerData = unpack<CustomerInput>(customer.data);
  if (input.taxType !== "no_gst" && customerData.stateCode) {
    const same = customerData.stateCode === b.stateCode;
    if ((input.taxType === "same_state") !== same) throw new BillingError("GST type does not match the customer and business states.");
  }
  return { b, customer, totals, customerData };
}
export async function createInTransaction(trx: Knex.Transaction, business: BusinessRow, input: DocumentInput): Promise<DocumentRow> {
  // Reacquire the tenant lock even for internal callers: quota + numbering share
  // one serialization point for create, copy and conversion.
  const locked = await trx<BusinessRow>("bw_businesses").where("id", business.id).forUpdate().first();
  if (!locked) throw new BillingError("Business not found.", 404);
  business = locked;
  const { b, customer, totals, customerData } = await prepareDocument(trx, business, input);
  const entitlement = resolveEntitlement(unpack(business.data));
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
  const next = input.kind === "invoice" ? business.next_invoice : business.next_quotation;
  const number = `${input.kind === "invoice" ? "INV" : "QT"}-${String(next).padStart(4, "0")}`;
  const snapshot = { ...input, presentation, initialPayment: 0, customerName: customer.name, ...totals, _customer: customerData, _business: b };
  const row: DocumentRow = {
    id: randomUUID(), business_id: b.id, customer_id: customer.id, kind: input.kind, number,
    date: input.date, due_date: input.dueDate, state: "active",
    total_paise: paise(totals.total), paid_paise: initial,
    token: randomBytes(32).toString("hex"), converted_id: null, sent_at: null,
    data: JSON.stringify(snapshot), created_at: new Date().toISOString(),
  };
  await trx("bw_documents").insert(row);
  await trx("bw_businesses").where("id", b.id).increment(input.kind === "invoice" ? "next_invoice" : "next_quotation", 1);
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
