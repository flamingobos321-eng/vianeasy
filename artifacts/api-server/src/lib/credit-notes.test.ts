import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import type { Router } from "express";
import type { DocumentInput } from "@workspace/api-zod";
import { sql } from "../db/connection";
import { today } from "./billing-math";
import type { BusinessRow } from "./billing-store";
import { createProTrial } from "./plan-entitlements";
import customersRouter from "../routes/customers";
import documentsRouter from "../routes/documents";
import insightsRouter from "../routes/insights";

async function handle(router: Router, path: string, method: string, business: BusinessRow, body = {}, params = {}, query = {}) {
  const route = (router as any).stack.find((layer: any) => layer.route?.path === path && layer.route.methods[method])?.route;
  assert.ok(route, `${method} ${path}`);
  let result: any;
  const response: any = {
    locals: { billing: { userId: business.owner_id, business } },
    json(value: unknown) { result = value; return response; },
    status() { return response; },
    setHeader() {},
  };
  await route.stack.at(-1).handle({ body, params, query }, response, (error: unknown) => { if (error) throw error; });
  return result;
}

async function fixture(run: (business: BusinessRow, customerId: string, baseInvoice: DocumentInput) => Promise<void>) {
  const bId = randomUUID();
  const cId = randomUUID();
  const owner = `test_cn_${randomUUID()}`;
  const bData = {
    name: "ABC Billing Services",
    stateCode: "27",
    gstin: "27AABCU9603R1ZM",
    address: "101 Commercial Plaza, Pune",
    email: "accounts@example.invalid",
    phone: "9876543210",
    plan: "free",
  };
  const cData = {
    name: "ABC Company",
    stateCode: "27",
    gstin: "27AADCB2230M1Z2",
    address: "202 Industrial Estate, Mumbai",
    email: "buyer@example.invalid",
    phone: "9876500000",
  };
  const business: BusinessRow = {
    id: bId,
    owner_id: owner,
    data: JSON.stringify(bData),
    next_invoice: 1,
    next_quotation: 1,
    created_at: new Date().toISOString(),
  };
  const date = today();
  const baseInvoice: DocumentInput = {
    kind: "invoice",
    customerId: cId,
    date,
    dueDate: date,
    taxType: "same_state",
    inclusive: false,
    placeOfSupply: "27",
    hsnRequirement: "four_digit",
    items: [{ kind: "goods", name: "Consulting Kit", hsn: "9983", unit: "NOS", quantity: 2, rate: 500, discountPercent: 0, gstRate: 18 }],
    notes: "Original invoice",
  };
  await sql("bw_businesses").insert(business);
  await sql("bw_customers").insert({ id: cId, business_id: bId, name: cData.name, data: JSON.stringify(cData) });
  try {
    await run(business, cId, baseInvoice);
  } finally {
    await sql("bw_activity").where("business_id", bId).delete();
    await sql("bw_payments").where("business_id", bId).delete();
    await sql("bw_documents").where("business_id", bId).delete();
    await sql("bw_customers").where("business_id", bId).delete();
    await sql("bw_businesses").where("id", bId).delete();
  }
}

test("partial and full credit notes adjust customer statements, balances and monthly GST reports without mutating original invoice snapshots", async () => {
  await fixture(async (business, customerId, baseInvoice) => {
    const invoice = await handle(documentsRouter, "/documents", "post", business, baseInvoice);
    assert.equal(invoice.subtotal, 1000);
    assert.equal(invoice.cgst, 90);
    assert.equal(invoice.sgst, 90);
    assert.equal(invoice.total, 1180);

    // Record full payment on the invoice
    const paidInv = await handle(documentsRouter, "/documents/:id/payments", "post", business, {
      amount: 1180, mode: "upi", date: invoice.date,
    }, { id: invoice.id });
    assert.equal(paidInv.status, "paid");
    assert.equal(paidInv.balance, 0);

    // Capture raw invoice snapshot before issuing any credit note
    const rawBefore = (await sql("bw_documents").where({ id: invoice.id }).first())?.data;
    assert.ok(rawBefore);

    // Paid invoice still cannot be cancelled directly
    await assert.rejects(
      handle(documentsRouter, "/documents/:id/action", "post", business, { action: "cancel" }, { id: invoice.id }),
      /cannot be cancelled/,
    );

    // Direct POST /documents with kind=credit_note is blocked
    await assert.rejects(
      handle(documentsRouter, "/documents", "post", business, { ...baseInvoice, kind: "credit_note" }),
      /existing invoice/,
    );

    // Issue partial credit note (1 of 2 units = ₹500 taxable + ₹90 GST = ₹590)
    const cn1 = await handle(documentsRouter, "/documents/:id/credit-notes", "post", business, {
      date: invoice.date,
      reason: "Sales return",
      notes: "1 unit returned",
      items: [{ kind: "goods", name: "Consulting Kit", hsn: "9983", unit: "NOS", quantity: 1, rate: 500, discountPercent: 0, gstRate: 18 }],
    }, { id: invoice.id });
    assert.equal(cn1.kind, "credit_note");
    assert.equal(cn1.number, "CN-0001");
    assert.equal(cn1.status, "issued");
    assert.equal(cn1.sourceDocumentId, invoice.id);
    assert.equal(cn1.sourceDocumentNumber, invoice.number);
    assert.equal(cn1.subtotal, 500);
    assert.equal(cn1.cgst, 45);
    assert.equal(cn1.sgst, 45);
    assert.equal(cn1.total, 590);

    // Original invoice snapshot in DB must be byte-for-byte unchanged
    const rawAfter = (await sql("bw_documents").where({ id: invoice.id }).first())?.data;
    assert.equal(rawAfter, rawBefore, "issuing a credit note must not mutate the original invoice snapshot");

    // Reloaded invoice shows credited amount and stays immutable
    const reloadedInv = await handle(documentsRouter, "/documents/:id", "get", business, {}, { id: invoice.id });
    assert.equal(reloadedInv.total, 1180);
    assert.equal(reloadedInv.paid, 1180);
    assert.equal(reloadedInv.credited, 590);
    assert.equal(reloadedInv.balance, 0);

    // Customer ledger, statement, dashboard, and monthly GST report reflect partial credit
    const month = invoice.date.slice(0, 7);
    const ledger = (await handle(customersRouter, "/customers", "get", business)).find((c: any) => c.id === customerId);
    assert.equal(ledger.invoiced, 590);
    assert.equal(ledger.paid, 1180);
    assert.equal(ledger.balance, -590);

    const statement = await handle(customersRouter, "/customers/:id/statement", "get", business, {}, { id: customerId });
    assert.equal(statement.total, 590);
    assert.equal(statement.paid, 1180);
    assert.equal(statement.balance, -590);
    assert.equal(statement.documents.length, 2);

    const report1 = await handle(insightsRouter, "/reports", "get", business, {}, {}, { month });
    assert.equal(report1.invoiced, 590);
    assert.equal(report1.taxable, 500);
    assert.equal(report1.tax, 90);
    assert.equal(report1.collected, 1180);
    assert.equal(report1.outstanding, 0);
    assert.equal(report1.documents.length, 2);

    const dash1 = await handle(insightsRouter, "/dashboard", "get", business);
    assert.equal(dash1.totalInvoiced, 590);
    assert.equal(dash1.collected, 1180);

    // Over-crediting beyond remaining ₹590 must fail
    await assert.rejects(
      handle(documentsRouter, "/documents/:id/credit-notes", "post", business, {
        date: invoice.date,
        items: [{ kind: "goods", name: "Consulting Kit", hsn: "9983", unit: "NOS", quantity: 1, rate: 510, discountPercent: 0, gstRate: 18 }],
      }, { id: invoice.id }),
      /remaining creditable amount/,
    );

    // Credit note dated before invoice date must fail
    await assert.rejects(
      handle(documentsRouter, "/documents/:id/credit-notes", "post", business, {
        date: "2020-01-01",
        items: [{ kind: "goods", name: "Consulting Kit", hsn: "9983", unit: "NOS", quantity: 1, rate: 100, discountPercent: 0, gstRate: 18 }],
      }, { id: invoice.id }),
      /on or after the invoice date/,
    );

    // Issue second credit note for the remaining ₹590 -> full reversal of ₹1,180 invoice
    const cn2 = await handle(documentsRouter, "/documents/:id/credit-notes", "post", business, {
      date: invoice.date,
      reason: "Invoice reversal",
      items: [{ kind: "goods", name: "Consulting Kit", hsn: "9983", unit: "NOS", quantity: 1, rate: 500, discountPercent: 0, gstRate: 18 }],
    }, { id: invoice.id });
    assert.equal(cn2.number, "CN-0002");

    const reportFull = await handle(insightsRouter, "/reports", "get", business, {}, {}, { month });
    assert.equal(reportFull.invoiced, 0);
    assert.equal(reportFull.taxable, 0);
    assert.equal(reportFull.tax, 0);
    assert.equal(reportFull.collected, 1180);

    const statementFull = await handle(customersRouter, "/customers/:id/statement", "get", business, {}, { id: customerId });
    assert.equal(statementFull.total, 0);
    assert.equal(statementFull.paid, 1180);
    assert.equal(statementFull.balance, -1180);

    // Credit notes cannot be edited, duplicated, or converted
    await assert.rejects(
      handle(documentsRouter, "/documents/:id/action", "post", business, { action: "copy" }, { id: cn1.id }),
      /cannot be duplicated or converted/,
    );
    await assert.rejects(
      handle(documentsRouter, "/documents/:id", "put", business, baseInvoice, { id: cn1.id }),
      /cannot be edited/,
    );
  });
});

test("credit notes on unpaid invoices reduce payable balance, enforce payment caps, and restore balance if cancelled", async () => {
  await fixture(async (business, customerId, baseInvoice) => {
    const unpaid = await handle(documentsRouter, "/documents", "post", business, baseInvoice);
    assert.equal(unpaid.balance, 1180);

    // Partial credit of ₹590 reduces payable balance to ₹590
    const partialCn = await handle(documentsRouter, "/documents/:id/credit-notes", "post", business, {
      date: unpaid.date,
      reason: "Rate difference",
      items: [{ kind: "goods", name: "Consulting Kit", hsn: "9983", unit: "NOS", quantity: 1, rate: 500, discountPercent: 0, gstRate: 18 }],
    }, { id: unpaid.id });
    assert.equal(partialCn.total, 590);

    const afterPartial = await handle(documentsRouter, "/documents/:id", "get", business, {}, { id: unpaid.id });
    assert.equal(afterPartial.balance, 590);
    assert.equal(afterPartial.credited, 590);
    assert.equal(afterPartial.status, "part_paid");

    // Payment above post-credit balance (₹600 > ₹590) must fail
    await assert.rejects(
      handle(documentsRouter, "/documents/:id/payments", "post", business, { amount: 600, mode: "cash", date: unpaid.date }, { id: unpaid.id }),
      /cannot exceed the outstanding balance/,
    );

    // Cancelling the invoice while an active credit note exists must fail
    await assert.rejects(
      handle(documentsRouter, "/documents/:id/action", "post", business, { action: "cancel" }, { id: unpaid.id }),
      /active credit notes/,
    );

    // Cancel the credit note -> invoice balance and status restore cleanly
    const cancelledCn = await handle(documentsRouter, "/documents/:id/action", "post", business, { action: "cancel" }, { id: partialCn.id });
    assert.equal(cancelledCn.status, "cancelled");

    const restored = await handle(documentsRouter, "/documents/:id", "get", business, {}, { id: unpaid.id });
    assert.equal(restored.balance, 1180);
    assert.equal(restored.credited, 0);
    assert.equal(restored.status, "unpaid");

    // Full credit note on an unpaid invoice settles balance to 0 with status "credited"
    const fullCn = await handle(documentsRouter, "/documents/:id/credit-notes", "post", business, {
      date: unpaid.date,
      reason: "Full reversal",
      items: baseInvoice.items,
    }, { id: unpaid.id });
    assert.equal(fullCn.total, 1180);

    const creditedInv = await handle(documentsRouter, "/documents/:id", "get", business, {}, { id: unpaid.id });
    assert.equal(creditedInv.balance, 0);
    assert.equal(creditedInv.status, "credited");

    const ledger = (await handle(customersRouter, "/customers", "get", business)).find((c: any) => c.id === customerId);
    assert.equal(ledger.invoiced, 0);
    assert.equal(ledger.balance, 0);

    // Quotation cannot receive a credit note
    const quote = await handle(documentsRouter, "/documents", "post", business, { ...baseInvoice, kind: "quotation" });
    await assert.rejects(
      handle(documentsRouter, "/documents/:id/credit-notes", "post", business, { date: quote.date, items: baseInvoice.items }, { id: quote.id }),
      /active invoice/,
    );
  });
});

test("free-plan business can issue a credit note against an invoice issued with a Pro template", async () => {
  await fixture(async (business, _customerId, baseInvoice) => {
    const proData = {
      ...JSON.parse(business.data),
      _trial: createProTrial(new Date(Date.now() - 86_400_000)),
    };
    await sql("bw_businesses").where({ id: business.id }).update({ data: JSON.stringify(proData) });
    business.data = JSON.stringify(proData);

    const proInvoice = await handle(documentsRouter, "/documents", "post", business, { ...baseInvoice, template: "classic" });
    assert.equal(proInvoice.presentation?.template, "classic");

    // Expire trial -> business is back on Free
    const freeData = {
      ...proData,
      _trial: createProTrial(new Date(Date.now() - 10 * 86_400_000)),
    };
    await sql("bw_businesses").where({ id: business.id }).update({ data: JSON.stringify(freeData) });
    business.data = JSON.stringify(freeData);

    const cn = await handle(documentsRouter, "/documents/:id/credit-notes", "post", business, {
      date: proInvoice.date,
      reason: "Invoice reversal",
      items: baseInvoice.items,
    }, { id: proInvoice.id });
    assert.equal(cn.kind, "credit_note");
    assert.equal(cn.presentation?.template, "standard");
    assert.equal(cn.presentation?.showAttribution, true);

    // Original invoice retains its Pro classic presentation snapshot
    const reloaded = await handle(documentsRouter, "/documents/:id", "get", business, {}, { id: proInvoice.id });
    assert.equal(reloaded.presentation?.template, "classic");
    assert.equal(reloaded.status, "credited");
  });
});
