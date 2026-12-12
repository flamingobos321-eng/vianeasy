import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { build } from "esbuild";
import type { Router } from "express";
import { CreateDocumentBody, CreateWorkspaceBody, UpdateWorkspaceBody, type DocumentInput } from "@workspace/api-zod";
import { BILLING_PLANS, PRO_PRICING } from "@workspace/api-zod/plans";
import { createProTrial, resolveEntitlement, usageWindow } from "./plan-entitlements";
import { sql } from "../db/connection";
import { businessView, createDocument, createInTransaction, documentView, type BusinessRow, type DocumentRow } from "./billing-store";
import { today } from "./billing-math";
import documentsRouter from "../routes/documents";
import insightsRouter from "../routes/insights";
import customersRouter from "../routes/customers";
import workspaceRouter from "../routes/workspace";

after(async () => { await sql.destroy(); });
const activeSubscription = () => ({
  plan: "pro", status: "active",
  currentPeriodStart: new Date(Date.now() - 86400000).toISOString(),
  currentPeriodEnd: new Date(Date.now() + 86400000).toISOString(),
});

// Execute real final route handlers with isolated fixture contexts. Production
// auth middleware is not changed or bypassed in any running application.
async function handle(router: Router, path: string, method: string, business: BusinessRow, body = {}, params = {}, query = {}) {
  const route = (router as any).stack.find((layer: any) => layer.route?.path === path && layer.route.methods[method])?.route;
  assert.ok(route, `${method} ${path}`);
  let result: any;
  const response: any = { locals: { billing: { userId: business.owner_id, business } },
    json(value: unknown) { result = value; return response; }, status() { return response; }, setHeader() {} };
  await route.stack.at(-1).handle({ body, params, query }, response, (error: unknown) => { if (error) throw error; });
  return result;
}

async function fixture(run: (business: BusinessRow, input: DocumentInput) => Promise<void>) {
  const id = randomUUID(), customerId = randomUUID();
  const business: BusinessRow = {
    id, owner_id: `plan-test-${id}`, data: JSON.stringify({ name: "Plan test business", stateCode: "29", plan: "free" }),
    next_invoice: 1, next_quotation: 1, created_at: new Date().toISOString(),
  };
  try {
    await sql("bw_businesses").insert(business);
    await sql("bw_customers").insert({ id: customerId, business_id: id, name: "Plan test buyer", data: JSON.stringify({ name: "Plan test buyer", stateCode: "29" }) });
    await run(business, { kind: "invoice", customerId, date: today(), dueDate: today(), taxType: "no_gst", inclusive: false,
      items: [{ name: "Service", quantity: 1, rate: 100, gstRate: 0 }] });
  } finally {
    for (const table of ["bw_activity", "bw_payments", "bw_documents", "bw_customers"]) await sql(table).where("business_id", id).delete();
    await sql("bw_businesses").where("id", id).delete();
  }
}

test("customer, invoice, quotation, payment, collection, report and sharing workflows persist consistently", async () => {
  await fixture(async (business, input) => {
    const customerName = `ABC Company ${randomUUID().slice(0, 8)}`;
    const customer = await handle(customersRouter, "/customers", "post", business, {
      name: customerName, email: "billing@example.invalid", phone: "9876543210",
      address: "10 Test Market, Pune", stateCode: "29",
      defaultPaymentTerms: "net_30",
      shippingName: "ABC Warehouse",
      shippingAddress: "Plot 44, Peenya Industrial Area",
      shippingStateCode: "29",
    });
    assert.equal(customer.name, customerName);
    assert.equal(customer.defaultPaymentTerms, "net_30");
    assert.equal(customer.shippingName, "ABC Warehouse");
    assert.equal(customer.shippingAddress, "Plot 44, Peenya Industrial Area");
    assert.equal(customer.shippingStateCode, "29");

    await assert.rejects(
      handle(customersRouter, "/customers", "post", business, {
        name: "Invalid Shipping State Co", shippingStateCode: "00",
      }),
      /valid Indian state/,
    );

    const issuedCustomerName = `${customerName} Billing`;
    const editedCustomer = await handle(customersRouter, "/customers/:id", "put", business, {
      name: issuedCustomerName, email: customer.email, phone: customer.phone,
      address: customer.address, stateCode: customer.stateCode,
      defaultPaymentTerms: "net_7",
      shippingName: "ABC Dispatch Hub",
      shippingAddress: customer.shippingAddress,
      shippingStateCode: "27",
    }, { id: customer.id });
    assert.equal(editedCustomer.name, issuedCustomerName);
    assert.equal(editedCustomer.defaultPaymentTerms, "net_7");
    assert.equal(editedCustomer.shippingStateCode, "27");
    const listedCustomer = (await handle(customersRouter, "/customers", "get", business)).find((row: any) => row.id === customer.id);
    assert.equal(listedCustomer?.name, issuedCustomerName);
    assert.equal(listedCustomer?.defaultPaymentTerms, "net_7");
    assert.equal(listedCustomer?.shippingName, "ABC Dispatch Hub");

    const invoiceInput = { ...input, customerId: customer.id, notes: "Invoice before reload" };
    const invoice = await handle(documentsRouter, "/documents", "post", business, invoiceInput);
    const updatedInvoice = await handle(documentsRouter, "/documents/:id", "put", business, {
      ...invoiceInput, notes: "Invoice after edit",
    }, { id: invoice.id });
    assert.equal(updatedInvoice.notes, "Invoice after edit");

    await handle(customersRouter, "/customers/:id", "put", business, {
      name: `${customerName} Changed Later`, email: customer.email, phone: customer.phone,
      address: "Later customer address", stateCode: customer.stateCode,
    }, { id: customer.id });
    const reloadedInvoice = await handle(documentsRouter, "/documents/:id", "get", business, {}, { id: invoice.id });
    assert.equal(reloadedInvoice.customerName, issuedCustomerName, "issued invoices must keep the customer name snapshot");
    assert.equal(reloadedInvoice.notes, "Invoice after edit");
    assert.equal(reloadedInvoice.items[0].name, input.items[0].name);

    const payment = await handle(documentsRouter, "/documents/:id/payments", "post", business, {
      amount: 25, mode: "cash", date: today(),
    }, { id: invoice.id });
    assert.equal(payment.paid, 25);
    assert.equal(payment.balance, 75);
    assert.equal(payment.status, "part_paid");

    const quotationInput = { ...input, customerId: customer.id, kind: "quotation" as const, notes: "Quotation terms" };
    const quotation = await handle(documentsRouter, "/documents", "post", business, quotationInput);
    const reloadedQuotation = await handle(documentsRouter, "/documents/:id", "get", business, {}, { id: quotation.id });
    assert.equal(reloadedQuotation.kind, "quotation");
    assert.equal(reloadedQuotation.notes, "Quotation terms");
    const copiedQuotation = await handle(documentsRouter, "/documents/:id/action", "post", business, { action: "copy" }, { id: quotation.id });
    assert.equal(copiedQuotation.kind, "quotation");
    assert.notEqual(copiedQuotation.id, quotation.id);

    const convertedInvoice = await handle(documentsRouter, "/documents/:id/action", "post", business, { action: "convert" }, { id: quotation.id });
    assert.equal(convertedInvoice.kind, "invoice");
    const linkedQuotation = await handle(documentsRouter, "/documents/:id", "get", business, {}, { id: quotation.id });
    assert.equal(linkedQuotation.convertedId, convertedInvoice.id);
    assert.equal(linkedQuotation.status, "invoiced");
    const conversionAgain = await handle(documentsRouter, "/documents/:id/action", "post", business, { action: "convert" }, { id: quotation.id });
    assert.equal(conversionAgain.id, convertedInvoice.id, "repeated conversion must not create a second invoice");
    await handle(documentsRouter, "/documents/:id/payments", "post", business, {
      amount: convertedInvoice.total, mode: "cash", date: today(),
    }, { id: convertedInvoice.id });

    const cancelCandidate = await handle(documentsRouter, "/documents", "post", business, {
      ...invoiceInput, notes: "Unpaid invoice to cancel",
    });
    const cancelled = await handle(documentsRouter, "/documents/:id/action", "post", business, { action: "cancel" }, { id: cancelCandidate.id });
    assert.equal(cancelled.status, "cancelled");
    assert.equal(cancelled.balance, 0);
    await assert.rejects(
      handle(documentsRouter, "/documents/:id/action", "post", business, { action: "cancel" }, { id: invoice.id }),
      /cannot be cancelled/,
    );

    const customerAfterPayments = await handle(customersRouter, "/customers", "get", business);
    const ledger = customerAfterPayments.find((row: any) => row.id === customer.id);
    assert.equal(ledger.invoiced, invoice.total + convertedInvoice.total);
    assert.equal(ledger.paid, 25 + convertedInvoice.total);
    assert.equal(ledger.balance, 75);
    assert.equal(ledger.documentCount, 2, "cancelled invoices must not count in customer balances");

    const statement = await handle(customersRouter, "/customers/:id/statement", "get", business, {}, { id: customer.id });
    assert.equal(statement.total, invoice.total + convertedInvoice.total);
    assert.equal(statement.paid, 25 + convertedInvoice.total);
    assert.equal(statement.balance, 75);
    const report = await handle(insightsRouter, "/reports", "get", business, {}, {}, { month: today().slice(0, 7) });
    assert.equal(report.invoiced, invoice.total + convertedInvoice.total);
    assert.equal(report.collected, 25 + convertedInvoice.total);
    assert.equal(report.outstanding, 75);
    assert.equal(report.documents.length, 2, "reports must exclude quotations and cancelled invoices");

    const invoiceList = await handle(documentsRouter, "/documents", "get", business, {}, {}, { kind: "invoice" });
    const openForCollection = invoiceList.filter((doc: any) => doc.status !== "cancelled" && doc.balance > 0);
    assert.deepEqual(openForCollection.map((doc: any) => doc.id), [invoice.id]);

    const shared = await handle(documentsRouter, "/public/documents/:token", "get", business, {}, { token: invoice.token });
    assert.equal(shared.customer.name, issuedCustomerName);
    assert.equal(shared.customer.phone, undefined);
    assert.equal(shared.customer.email, undefined);
    assert.equal(shared.document.payments[0].note, undefined);
  });
});

async function setPro(business: BusinessRow, expired = false) {
  const sub = activeSubscription();
  if (expired) {
    sub.currentPeriodStart = new Date(Date.now() - 172800000).toISOString();
    sub.currentPeriodEnd = new Date(Date.now() - 86400000).toISOString();
  }
  business.data = JSON.stringify({ ...JSON.parse(business.data), _subscription: sub });
  await sql("bw_businesses").where("id", business.id).update({ data: business.data });
}

test("approved prices, effective entitlements, exact expiry boundaries and UTC month windows", () => {
  assert.equal(PRO_PRICING.monthly * 12 - PRO_PRICING.yearly, PRO_PRICING.annualSaving);
  assert.equal(BILLING_PLANS.pro.monthlyLimit, 200);
  assert.equal(resolveEntitlement({ plan: "pro" }).plan, "free");
  const sub = { plan: "pro", status: "active", currentPeriodStart: "2026-12-01T00:00:00.000Z", currentPeriodEnd: "2027-01-01T00:00:00.000Z" };
  assert.equal(resolveEntitlement({ _subscription: sub }, new Date(sub.currentPeriodStart)).plan, "pro");
  assert.equal(resolveEntitlement({ _subscription: sub }, new Date(sub.currentPeriodEnd)).entitlementStatus, "expired");
  assert.equal(resolveEntitlement({ _subscription: sub }, new Date("2026-11-30T23:59:59Z")).plan, "free");
  for (const bad of [{ ...sub, status: "cancelled" }, { ...sub, currentPeriodEnd: "invalid" }, { ...sub, currentPeriodEnd: "2027-02-30T00:00:00Z" }, { ...sub, currentPeriodEnd: sub.currentPeriodStart }]) {
    assert.equal(resolveEntitlement({ _subscription: bad }, new Date("2026-12-02")).plan, "free");
  }
  assert.deepEqual(usageWindow(new Date("2026-12-31T23:59:59Z")), {
    start: "2026-12-01T00:00:00.000Z", end: "2027-01-01T00:00:00.000Z", period: "2026-12",
  });
});

test("client input cannot grant Pro, expiry or attribution privileges", () => {
  const body = { name: "Test business", stateCode: "29", plan: "pro", _subscription: activeSubscription(), _trial: createProTrial(), trialEndsAt: "2099-01-01T00:00:00Z" };
  for (const schema of [CreateWorkspaceBody, UpdateWorkspaceBody]) {
    const parsed = schema.parse(body);
    assert.equal("plan" in parsed, false);
    assert.equal("_subscription" in parsed, false);
    assert.equal("_trial" in parsed, false);
    assert.equal("trialEndsAt" in parsed, false);
  }
  const parsed = CreateDocumentBody.parse({ kind: "invoice", customerId: "id", date: today(), dueDate: today(), taxType: "no_gst", inclusive: false,
    items: [{ name: "Service", quantity: 1, rate: 100, gstRate: 0 }], presentation: { showAttribution: false, template: "classic" } });
  assert.equal("presentation" in parsed, false);
  assert.equal(CreateDocumentBody.safeParse({ ...parsed, template: "unknown" }).success, false);
});

test("one seven-day trial has exact server boundaries and paid Pro takes precedence", () => {
  const start = new Date("2026-12-07T12:34:56.789Z");
  const trial = createProTrial(start);
  assert.equal(Date.parse(trial.endsAt) - start.getTime(), 7 * 86400000);
  const record = { _trial: trial };
  assert.equal(resolveEntitlement(record, new Date(start.getTime() - 1)).plan, "free");
  assert.equal(resolveEntitlement(record, start).entitlementStatus, "trialing");
  assert.equal(resolveEntitlement(record, new Date(Date.parse(trial.endsAt) - 1)).limit, 200);
  assert.equal(resolveEntitlement(record, new Date(trial.endsAt)).entitlementStatus, "expired");
  assert.equal(resolveEntitlement(record, new Date(trial.endsAt)).plan, "free");
  for (const bad of [
    { ...trial, endsAt: "2099-01-01T00:00:00Z" },
    { ...trial, version: 2 }, { ...trial, startedAt: "invalid" },
  ]) assert.equal(resolveEntitlement({ _trial: bad }, start).plan, "free");
  const sub = { plan: "pro", status: "active", currentPeriodStart: start.toISOString(), currentPeriodEnd: "2027-01-01T00:00:00.000Z" };
  const paid = resolveEntitlement({ ...record, _subscription: sub }, new Date(trial.endsAt));
  assert.equal(paid.plan, "pro"); assert.equal(paid.entitlementStatus, "active");
  assert.equal(paid.proExpiresAt, sub.currentPeriodEnd);
  // No backfill merely because a pre-existing business was recently created.
  assert.equal(resolveEntitlement({ plan: "free", createdAt: start.toISOString() }, start).plan, "free");
});

test("cancelled billing ends remaining trial access immediately", () => {
  const start = new Date("2026-12-01T00:00:00.000Z");
  const trial = createProTrial(start);
  const cancelledAt = new Date(start.getTime() + 2 * 86400000);
  const record = { _trial: trial, _billing: { cancelledAt: cancelledAt.toISOString() } };
  const entitlement = resolveEntitlement(record, cancelledAt);
  assert.equal(entitlement.plan, "free");
  assert.equal(entitlement.entitlementStatus, "free");
  assert.equal(entitlement.trialEndsAt, trial.endsAt);
});

test("only first workspace creation grants a trial; updates, reads and repeat creation cannot restart it", async () => {
  const identity: BusinessRow = { id: randomUUID(), owner_id: `trial-test-${randomUUID()}`, data: "{}", next_invoice: 1, next_quotation: 1, created_at: new Date().toISOString() };
  let row: BusinessRow | undefined;
  try {
    const body = { name: "New trial business", stateCode: "29", _trial: { ...createProTrial(), endsAt: "2099-01-01T00:00:00Z" } };
    const created = await handle(workspaceRouter, "/workspace", "post", identity, body);
    assert.equal(created.plan, "pro");
    row = await sql<BusinessRow>("bw_businesses").where("owner_id", identity.owner_id).first();
    assert.ok(row);
    const trial = JSON.parse(row.data)._trial;
    assert.equal(trial.startedAt, row.created_at);
    assert.equal(Date.parse(trial.endsAt) - Date.parse(row.created_at), 7 * 86400000);
    await assert.rejects(handle(workspaceRouter, "/workspace", "post", identity, body), /already have a business/);
    await handle(workspaceRouter, "/workspace", "put", row, { ...body, name: "Updated name" });
    const saved = (await sql<BusinessRow>("bw_businesses").where("id", row.id).first())!;
    assert.deepEqual(JSON.parse(saved.data)._trial, trial);
    const usage = await handle(insightsRouter, "/subscription", "get", saved);
    assert.equal(usage.entitlementStatus, "trialing"); assert.equal(usage.trialEndsAt, trial.endsAt);
    assert.equal(usage.checkoutAvailable, false); assert.equal(usage.limit, 200);
    await handle(workspaceRouter, "/workspace", "get", saved);
    assert.deepEqual(JSON.parse((await sql<BusinessRow>("bw_businesses").where("id", row.id).first())!.data)._trial, trial);
  } finally {
    if (row) {
      await sql("bw_activity").where("business_id", row.id).delete();
      await sql("bw_businesses").where("id", row.id).delete();
    }
  }
});

test("trial expiry restores Free without resetting usage or changing issued presentation", async () => {
  await fixture(async (business, input) => {
    business.data = JSON.stringify({ ...JSON.parse(business.data), _trial: createProTrial() });
    await sql("bw_businesses").where("id", business.id).update({ data: business.data });
    const issued = await createDocument(business.id, { ...input, template: "compact" });
    assert.equal(documentView(issued).presentation?.showAttribution, false);
    await sql("bw_documents").insert(Array.from({ length: 10 }, (_, i) => ({
      ...issued, id: randomUUID(), token: randomBytes(32).toString("hex"), number: `TRIAL-${i}`,
    })));
    business.data = JSON.stringify({ ...JSON.parse(business.data), _trial: createProTrial(new Date(Date.now() - 8 * 86400000)) });
    await sql("bw_businesses").where("id", business.id).update({ data: business.data });
    const usage = await handle(insightsRouter, "/subscription", "get", business);
    assert.equal(usage.plan, "free"); assert.equal(usage.limit, 10); assert.equal(usage.invoiceUsage, 11);
    await assert.rejects(createDocument(business.id, input), /monthly allowance/);
    const edited = await handle(documentsRouter, "/documents/:id", "put", business, { ...input, template: "standard" }, { id: issued.id });
    assert.deepEqual(edited.presentation, { version: 1, template: "compact", showAttribution: false });
    const publicDoc = await handle(documentsRouter, "/public/documents/:token", "get", business, {}, { token: issued.token });
    assert.equal(publicDoc.document.presentation.showAttribution, false);
    const newQuote = documentView(await createDocument(business.id, { ...input, kind: "quotation" }));
    assert.equal(newQuote.presentation?.showAttribution, true);
    await assert.rejects(handle(workspaceRouter, "/workspace", "post", business, { name: "Try again", stateCode: "29" }), /already have a business/);
  });
});

test("Free quota is atomic, per kind and per creation month, including cancelled documents", async () => {
  await fixture(async (business, input) => {
    const first = await createDocument(business.id, input);
    const old = { ...first, id: randomUUID(), token: randomBytes(32).toString("hex"), number: "OLD", created_at: "2020-01-01T00:00:00.000Z" };
    const future = { ...old, id: randomUUID(), token: randomBytes(32).toString("hex"), number: "FUTURE", created_at: "2099-01-01T00:00:00.000Z" };
    await sql("bw_documents").insert([old, future]);
    await Promise.all(Array.from({ length: 8 }, () => createDocument(business.id, input)));
    await sql("bw_documents").where("id", first.id).update({ state: "cancelled" });
    const results = await Promise.allSettled([createDocument(business.id, input), createDocument(business.id, input)]);
    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    const count = await sql("bw_documents").where("business_id", business.id).where("created_at", ">=", usageWindow().start).where("created_at", "<", usageWindow().end).count({ count: "*" }).first();
    assert.equal(Number(count?.count), 10);
    const quote = await createDocument(business.id, { ...input, kind: "quotation" });
    assert.equal(documentView(quote).presentation?.showAttribution, true);
    const usage = await handle(insightsRouter, "/subscription", "get", business);
    assert.equal(usage.invoiceUsage, 10); assert.equal(usage.quotationUsage, 1); assert.equal(usage.limit, 10);
    assert.equal(usage.checkoutAvailable, false);
    await assert.rejects(handle(documentsRouter, "/documents/:id/action", "post", business, { action: "convert" }, { id: quote.id }), /allowance/);
    await assert.rejects(handle(documentsRouter, "/documents/:id/action", "post", business, { action: "copy" }, { id: first.id }), /allowance/);
    // Quota blocks creation, not reads, edits or manual payments.
    const row = await sql<DocumentRow>("bw_documents").where("business_id", business.id).whereNot("id", first.id).where("number", "like", "INV-%").first();
    const edited = await handle(documentsRouter, "/documents/:id", "put", business, { ...input, notes: "Allowed at quota", template: "classic" }, { id: row!.id });
    assert.equal(edited.presentation.template, "standard");
    const payment = await handle(documentsRouter, "/documents/:id/payments", "post", business, { amount: 1, mode: "cash", date: today() }, { id: row!.id });
    assert.equal(payment.paid, 1);
    const publicView = await handle(documentsRouter, "/public/documents/:token", "get", business, {}, { token: row!.token });
    assert.equal(publicView.document.presentation.showAttribution, true);
    assert.equal(publicView.document.payments[0].note, undefined);
  });
});

test("Pro is capped at 200, expiry downgrades creation only, issued branding survives edit/copy/conversion", async () => {
  await fixture(async (business, input) => {
    await assert.rejects(createDocument(business.id, { ...input, template: "classic" }), /active Pro/);
    await setPro(business);
    assert.equal(businessView(business).plan, "pro");
    const first = await createDocument(business.id, { ...input, template: "classic" });
    const compact = await createDocument(business.id, { ...input, template: "compact", kind: "quotation" });
    assert.deepEqual(documentView(first).presentation, { version: 1, template: "classic", showAttribution: false });
    // Fill to 199 with fixture-only inserts, then race the final two creations.
    const rows = Array.from({ length: 198 }, (_, i) => ({ ...first, id: randomUUID(), token: randomBytes(32).toString("hex"), number: `SEED-${i}` }));
    await sql("bw_documents").insert(rows);
    const results = await Promise.allSettled([createDocument(business.id, input), createDocument(business.id, input)]);
    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal((await handle(insightsRouter, "/subscription", "get", business)).limit, 200);
    const statement = await handle(customersRouter, "/customers/:id/statement", "get", business, {}, { id: input.customerId });
    assert.equal(statement.showAttribution, false);
    await setPro(business, true);
    const usage = await handle(insightsRouter, "/subscription", "get", business);
    assert.equal(usage.plan, "free"); assert.equal(usage.entitlementStatus, "expired"); assert.equal(usage.limit, 10);
    await assert.rejects(createDocument(business.id, input), /allowance/);
    const edited = await handle(documentsRouter, "/documents/:id", "put", business, { ...input, template: "standard", notes: "After expiry" }, { id: first.id });
    assert.equal(edited.presentation.template, "classic"); assert.equal(edited.presentation.showAttribution, false);
    const publicView = await handle(documentsRouter, "/public/documents/:token", "get", business, {}, { token: first.token });
    assert.equal(publicView.document.presentation.showAttribution, false);
    assert.equal((await handle(customersRouter, "/customers/:id/statement", "get", business, {}, { id: input.customerId })).showAttribution, true);
    // A fresh quotation copy uses Free attribution and Standard, not old paid rights.
    const copied = await handle(documentsRouter, "/documents/:id/action", "post", business, { action: "copy" }, { id: compact.id });
    assert.deepEqual(copied.presentation, { version: 1, template: "standard", showAttribution: true });
    // Quota resets by creation month, even if document date remains historical.
    await sql("bw_documents").where("business_id", business.id).where("kind", "invoice").update({ created_at: "2020-01-01T00:00:00.000Z" });
    const converted = await handle(documentsRouter, "/documents/:id/action", "post", business, { action: "convert" }, { id: compact.id });
    assert.equal(converted.kind, "invoice"); assert.equal(converted.presentation.showAttribution, true);
    const again = await handle(documentsRouter, "/documents/:id/action", "post", business, { action: "convert" }, { id: compact.id });
    assert.equal(again.id, converted.id);
    // A tenant other than the fixture cannot read or modify the issued document.
    await assert.rejects(handle(documentsRouter, "/documents/:id", "get", { ...business, id: randomUUID() }, {}, { id: first.id }), /not found/);
  });
});

test("legacy documents stay unversioned after edits, even when business plan changes", async () => {
  await fixture(async (business, input) => {
    const first = await createDocument(business.id, input);
    const data = JSON.parse(first.data); delete data.presentation; delete data.template;
    await sql("bw_documents").where("id", first.id).update({ data: JSON.stringify(data) });
    await setPro(business);
    const edited = await handle(documentsRouter, "/documents/:id", "put", business, { ...input, template: "compact" }, { id: first.id });
    assert.equal(edited.presentation, undefined); assert.equal(edited.template, undefined);
    // Internal callers also acquire the business lock; no unguarded quota path.
    const second = await sql.transaction((trx) => createInTransaction(trx, business, input));
    assert.equal(documentView(second).presentation?.showAttribution, false);
  });
});

test("all templates render identical financial content and correct new/legacy attribution", async () => {
  const frontend = fileURLToPath(new URL("../../../billwise/", import.meta.url));
  const built = await build({
    stdin: { contents: `import {createElement} from "react";import {renderToStaticMarkup} from "react-dom/server";
      import {DocumentPaper} from "./src/components/document-paper";import Pricing from "./src/components/pricing-comparison";
      export const render=(doc)=>renderToStaticMarkup(createElement(DocumentPaper,{doc,business:{name:"Example Company",bankAccountNumber:"000001"}}));
      export const pricing=()=>renderToStaticMarkup(createElement(Pricing));`, resolveDir: frontend, loader: "tsx" },
    bundle: true, platform: "node", format: "cjs", write: false, jsx: "automatic",
    tsconfig: `${frontend}tsconfig.json`, outdir: "/tmp/plan-render-tests", define: { "import.meta.env.BASE_URL": '"/"' },
  });
  const module = { exports: {} as { render: (doc: unknown) => string; pricing: () => string } };
  new Function("require", "module", "exports", built.outputFiles.find((file) => file.path.endsWith(".js"))!.text)(createRequire(import.meta.url), module, module.exports);
  const doc = { id: "id", kind: "invoice", status: "unpaid", number: "INV-TEST", customerName: "Buyer", date: today(), dueDate: today(),
    taxType: "no_gst", inclusive: false, total: 100, subtotal: 100, cgst: 0, sgst: 0, igst: 0, paid: 0, balance: 100,
    items: [{ name: "Service", quantity: 1, rate: 100, gstRate: 0 }], payments: [] };
  for (const template of ["standard", "classic", "compact"]) {
    const html = module.exports.render({ ...doc, presentation: { version: 1, template, showAttribution: false } });
    assert.ok(html.includes(`data-template="${template}"`)); assert.ok(html.includes("INV-TEST")); assert.ok(html.includes("100.00"));
    assert.ok(html.includes("000001")); assert.ok(!html.includes("Created with VianEasy")); assert.ok(!html.includes("Prepared with VianEasy"));
  }
  assert.ok(module.exports.render({ ...doc, presentation: { version: 1, template: "standard", showAttribution: true } }).includes("Created with VianEasy"));
  assert.match(module.exports.render(doc), /prepared with VianEasy/i);
  assert.ok(module.exports.render({ ...doc, kind: "quotation", presentation: { version: 1, template: "classic", showAttribution: false } }).includes("not valid for input tax credit"));
  const pricing = module.exports.pricing();
  for (const text of ["₹149", "₹199", "₹1,499", "₹1,999", "Founding Member Offer", "Founding Member pricing applies only to the first subscription year", "applicable GST", "Sign in to see current Pro checkout availability on your Plans page", "no automatic charges", "7-day free trial", "200 invoices", "10 invoices"]) assert.ok(pricing.includes(text), text);
  const component = await readFile(`${frontend}src/components/pricing-comparison.tsx`, "utf8");
  assert.ok(component.includes('setCadence("yearly")')); assert.ok(component.includes("DISPLAY_PRICING"));
  assert.ok(!/two months free|2 months free/i.test(pricing));
});
