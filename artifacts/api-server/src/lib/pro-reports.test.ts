import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Document } from "@workspace/api-zod";
import { buildProReports } from "./pro-reports";

function document(overrides: Record<string, unknown> = {}): Document {
  return {
    id: "invoice-1",
    kind: "invoice",
    status: "unpaid",
    customerId: "customer-1",
    customerName: "Acme",
    number: "INV-0001",
    date: "2026-06-01",
    dueDate: "2026-06-20",
    subtotal: 1000,
    total: 1180,
    balance: 1180,
    items: [{ name: "Chair", quantity: 2, rate: 500 }],
    lineTotals: [{ total: 1180 }],
    payments: [],
    ...overrides,
  } as unknown as Document;
}

describe("Pro reports", () => {
  it("groups outstanding invoices into day-based overdue buckets", () => {
    const report = buildProReports([
      document({ id: "a", dueDate: "2026-06-20", balance: 100 }),
      document({ id: "b", dueDate: "2026-05-16", balance: 200 }),
      document({ id: "c", dueDate: "2026-04-16", balance: 300 }),
      document({ id: "d", dueDate: "2026-03-01", balance: 400 }),
      document({ id: "paid", dueDate: "2026-01-01", balance: 0 }),
      document({ id: "cancelled", dueDate: "2026-01-01", status: "cancelled", balance: 500 }),
    ], "2026-06", "2026-06-30");
    assert.deepEqual(report.overdueAging.map((row) => [row.bucket, row.invoiceCount, row.outstanding]), [
      ["1-30", 1, 100], ["31-60", 1, 200], ["61-90", 1, 300], ["90+", 1, 400],
    ]);
  });

  it("nets credit notes against customer and item sales for their issue month", () => {
    const invoice = document();
    const credit = document({
      id: "credit-1",
      kind: "credit_note",
      number: "CN-0001",
      sourceDocumentId: invoice.id,
      date: "2026-06-15",
      subtotal: 100,
      total: 118,
      items: [{ name: "Chair", quantity: 1, rate: 100 }],
      lineTotals: [{ taxableAmount: 100, total: 118 }],
    });
    const report = buildProReports([invoice, credit], "2026-06", "2026-06-30");
    assert.equal(report.salesByCustomer[0]?.total, 900);
    assert.equal(report.salesByCustomer[0]?.invoiceCount, 1);
    assert.equal(report.salesByItem[0]?.quantity, 1);
    assert.equal(report.salesByItem[0]?.total, 900);
  });

  it("does not include other-month sales in customer or item summaries", () => {
    const report = buildProReports([document({ date: "2026-05-31" })], "2026-06", "2026-06-30");
    assert.equal(report.salesByCustomer.length, 0);
    assert.equal(report.salesByItem.length, 0);
  });
});
