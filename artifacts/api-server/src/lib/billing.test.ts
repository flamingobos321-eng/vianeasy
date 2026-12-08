import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { DocumentInput } from "@workspace/api-zod";
import { CreateDocumentBody, GetDocumentResponse } from "@workspace/api-zod";
import { calculate, paise, today } from "./billing-math";
import { sql } from "../db/connection";
import { createDocument, documentView, requireDocument, type BusinessRow } from "./billing-store";
import { dashboardSummary } from "./billing-summary";

const input: DocumentInput = {
  kind: "invoice", customerId: "test", date: today(), dueDate: today(),
  taxType: "same_state", inclusive: false,
  items: [{ name: "Test product", hsn: "9403", unit: "NOS", quantity: 2, rate: 500, gstRate: 18, taxPreference: "taxable" }],
};
const financial = (v: ReturnType<typeof calculate>) => ({ subtotal: v.subtotal, cgst: v.cgst, sgst: v.sgst, igst: v.igst, total: v.total });
test("same-state, interstate, inclusive and no-GST arithmetic", () => {
  assert.deepEqual(financial(calculate(input)), { subtotal: 1000, cgst: 90, sgst: 90, igst: 0, total: 1180 });
  assert.deepEqual(financial(calculate({ ...input, taxType: "interstate" })), { subtotal: 1000, cgst: 0, sgst: 0, igst: 180, total: 1180 });
  assert.deepEqual(financial(calculate({ ...input, inclusive: true, items: [{ name: "Inclusive", quantity: 1, rate: 1180, gstRate: 18 }] })),
    { subtotal: 1000, cgst: 90, sgst: 90, igst: 0, total: 1180 });
  assert.equal(calculate({ ...input, taxType: "no_gst" }).total, 1000);
});
test("rounding never loses an odd paise of GST", () => {
  const t = calculate({ ...input, items: [{ name: "Small", quantity: 1, rate: 0.03, gstRate: 18 }] });
  assert.equal(t.total, 0.04);
  assert.equal(paise(t.cgst) + paise(t.sgst) + paise(t.subtotal), paise(t.total));
});
test("non-taxable catalog preferences are preserved but do not charge GST", () => {
  for (const taxPreference of ["non_taxable", "out_of_scope", "non_gst_supply"] as const) {
    const result = calculate({
      ...input,
      items: [{ name: "Tax-free item", quantity: 1, rate: 1000, gstRate: 18, taxPreference }],
    });
    assert.deepEqual(financial(result), { subtotal: 1000, cgst: 0, sgst: 0, igst: 0, total: 1000 });
  }
  assert.equal(CreateDocumentBody.safeParse({
    ...input,
    items: [{ name: "Bad preference", quantity: 1, rate: 1000, gstRate: 18, taxPreference: "unknown" }],
  }).success, false);
});
test("invalid dates, totals and input are rejected", () => {
  assert.throws(() => calculate({ ...input, date: "2026-02-30" }));
  assert.throws(() => calculate({ ...input, dueDate: "2020-01-01" }));
  assert.throws(() => calculate({ ...input, items: [{ name: "Free", quantity: 1, rate: 0, gstRate: 0 }] }));
  assert.equal(CreateDocumentBody.safeParse({ ...input, items: [{ name: "", quantity: 0, rate: -1, gstRate: 101 }] }).success, false);
});
test("database persistence, tenant boundaries, paid defaults, numbering and allowance", async () => {
  const id = randomUUID();
  const otherId = randomUUID();
  const customerId = randomUUID();
  const business = (businessId: string): BusinessRow => ({
    id: businessId, owner_id: `test-${businessId}`, data: JSON.stringify({
      name: "Automated test", address: "Test supplier address", stateCode: "29", gstin: "29ABCDE1234F1Z5", plan: "free",
    }), next_invoice: 1, next_quotation: 1, created_at: new Date().toISOString(),
  });
  try {
    await sql("bw_businesses").insert([business(id), business(otherId)]);
    await sql("bw_customers").insert({
      id: customerId, business_id: id, name: "Automated customer",
      data: JSON.stringify({ name: "Automated customer", stateCode: "29" }),
    });
    const first = await createDocument(id, { ...input, customerId });
    const storedRow = await requireDocument(sql, id, first.id);
    const view = GetDocumentResponse.parse(documentView(storedRow));
    assert.deepEqual(view.items, input.items, "invoice items should survive database read-back");
    assert.equal(view.paid, 0);
    assert.equal(view.status, "unpaid");
    assert.equal(view.balance, 1180);
    assert.equal(view.number, "INV-0001");
    await assert.rejects(() => requireDocument(sql, otherId, first.id), /not found/);
    await assert.rejects(() => createDocument(otherId, { ...input, customerId }), /customer from your business/);
    await assert.rejects(() => createDocument(id, { ...input, customerId, initialPayment: 1181 }), /exceed/);
    await assert.rejects(() => createDocument(id, { ...input, customerId, initialPayment: 0.001 }), /decimal/);
    await assert.rejects(() => createDocument(id, { ...input, customerId, taxType: "interstate" }), /states/);
    const next = await Promise.all(Array.from({ length: 9 }, () => createDocument(id, { ...input, customerId })));
    assert.equal(new Set([first, ...next].map((d) => d.number)).size, 10);
    await assert.rejects(() => createDocument(id, { ...input, customerId }), /allowance/);
    const quote = await createDocument(id, { ...input, customerId, kind: "quotation" });
    assert.equal(quote.number, "QT-0001");
    assert.equal(documentView(quote).balance, 0);
    const summary = dashboardSummary([view], []);
    assert.equal(summary.outstanding, 1180);
    assert.equal(summary.collected, 0);
  } finally {
    await sql("bw_activity").whereIn("business_id", [id, otherId]).delete();
    await sql("bw_payments").whereIn("business_id", [id, otherId]).delete();
    await sql("bw_documents").whereIn("business_id", [id, otherId]).delete();
    await sql("bw_customers").whereIn("business_id", [id, otherId]).delete();
    await sql("bw_businesses").whereIn("id", [id, otherId]).delete();
    await sql.destroy();
  }
});
