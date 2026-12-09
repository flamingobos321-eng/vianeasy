import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { randomUUID } from "node:crypto";
import { sql } from "../db/connection";
import { ensureSubscriptionBillingSchema } from "../db/subscription-billing-schema";
import { issueCapturedSubscriptionInvoice, getSubscriptionInvoice, listSubscriptionInvoices, subscriptionFinancialYear, type CapturedSubscriptionPurchase } from "./subscription-invoices";
import invoiceRouter from "../routes/subscription-invoices";

before(async () => { await ensureSubscriptionBillingSchema(sql); });
after(async () => { await sql.destroy(); });
const now = new Date("2026-12-07T12:00:00.000Z");
async function withBusinesses(run: (ids: string[]) => Promise<void>) {
  const ids = [randomUUID(), randomUUID()];
  try {
    await sql("bw_businesses").insert(ids.map(id => ({
      id, owner_id: `subscription-test-${id}`, data: JSON.stringify({ name: "Test billing owner", stateCode: "27" }),
      next_invoice: 19, next_quotation: 23, created_at: now.toISOString(),
    })));
    await run(ids);
  } finally {
    await sql("bw_subscription_invoices").whereIn("business_id", ids).delete();
    await sql("bw_businesses").whereIn("id", ids).delete();
  }
}
function purchase(businessId: string, extra: Partial<CapturedSubscriptionPurchase> = {}): CapturedSubscriptionPurchase {
  return {
    businessId, cadence: "monthly",
    buyer: { name: "Subscription test buyer", address: "Test billing address, Pune 412105", stateCode: "27", gstin: null },
    serviceStart: "2026-12-07T11:00:00.000Z", serviceEnd: "2027-01-07T11:00:00.000Z",
    payment: { id: `pay_${randomUUID().replaceAll("-", "")}`, status: "captured", currency: "INR", amountPaise: 17582, capturedAt: "2026-12-07T11:00:00.000Z" },
    ...extra,
  };
}

test("seller financial years follow the Indian April boundary", () => {
  assert.equal(subscriptionFinancialYear(new Date("2027-03-31T18:29:59.000Z")), "2627");
  assert.equal(subscriptionFinancialYear(new Date("2027-03-31T18:30:00.000Z")), "2728");
});

test("captured payment creates one immutable seller invoice outside customer quotas", async () => {
  await withBusinesses(async ([id, other]) => {
    const input = purchase(id);
    const results = await Promise.all(Array.from({ length: 6 }, () => issueCapturedSubscriptionInvoice(input, sql, now)));
    assert.equal(new Set(results.map(x => x.id)).size, 1);
    const invoice = results[0];
    assert.match(invoice.number, /^VE2627-\d{6}$/);
    assert.ok(invoice.number.length <= 16);
    assert.equal(invoice.totalPaise, 17582);
    assert.equal(invoice.cgstPaise, 1341);
    assert.equal(invoice.sgstPaise, 1341);
    assert.equal(invoice.seller.gstin, "27ABDFV3473G1ZZ");
    assert.equal(invoice.sac, "998315");
    assert.equal(invoice.status, "paid");
    assert.equal((await listSubscriptionInvoices(id)).length, 1);
    assert.equal((await listSubscriptionInvoices(other)).length, 0);
    await assert.rejects(getSubscriptionInvoice(other, invoice.id), /not found/);
    await sql("bw_businesses").where("id", id).update({ data: JSON.stringify({ name: "Changed name", stateCode: "29" }) });
    assert.deepEqual(await getSubscriptionInvoice(id, invoice.id), invoice);
    assert.deepEqual(await issueCapturedSubscriptionInvoice(input, sql, new Date("2027-04-01T10:00:00Z")), invoice);
    const owner = await sql("bw_businesses").where("id", id).first();
    assert.equal(owner.next_invoice, 19);
    assert.equal(owner.next_quotation, 23);
    assert.equal(Number((await sql("bw_documents").where("business_id", id).count({ count: "*" }).first())?.count), 0);
    await assert.rejects(issueCapturedSubscriptionInvoice({ ...input, businessId: other }, sql, now), /different purchase/);
    await assert.rejects(issueCapturedSubscriptionInvoice({ ...input, cadence: "yearly" }, sql, now), /different purchase/);
  });
});

test("concurrent businesses share a unique seller series; annual interstate GST is correct", async () => {
  await withBusinesses(async ([first, second]) => {
    const one = purchase(first);
    const two = purchase(second, { cadence: "yearly", buyer: { name: "Annual buyer", address: "Test Bengaluru billing address", stateCode: "29", gstin: "29ABCDE1234F1Z5" }, serviceEnd: "2027-12-07T11:00:00.000Z" });
    two.payment.amountPaise = 176882;
    const invoices = await Promise.all([one, two].map(p => issueCapturedSubscriptionInvoice(p, sql, now)));
    assert.notEqual(invoices[0].number, invoices[1].number);
    assert.equal(invoices[1].igstPaise, 26982);
    assert.equal(invoices[1].cgstPaise + invoices[1].sgstPaise, 0);
    assert.equal(invoices[1].basePaise, 149900);
  });
});

test("rejects mismatched, unconfirmed and unsupported payments without issuing documents", async () => {
  await withBusinesses(async ([id]) => {
    const original = purchase(id);
    await assert.rejects(issueCapturedSubscriptionInvoice({ ...original, payment: { ...original.payment, amountPaise: 9900 } }, sql, now), /does not match/);
    await assert.rejects(issueCapturedSubscriptionInvoice({ ...original, payment: { ...original.payment, status: "authorized" as "captured" } }, sql, now), /verified captured/);
    await assert.rejects(issueCapturedSubscriptionInvoice({ ...original, payment: { ...original.payment, currency: "USD" as "INR" } }, sql, now), /verified captured/);
    await assert.rejects(issueCapturedSubscriptionInvoice({ ...original, buyer: { ...original.buyer, stateCode: "US" } }, sql, now), /supported Indian/);
    await assert.rejects(issueCapturedSubscriptionInvoice({ ...original, buyer: { ...original.buyer, gstin: "29ABCDE1234F1Z5" } }, sql, now), /matching GSTIN/);
    await assert.rejects(issueCapturedSubscriptionInvoice({ ...original, serviceEnd: original.serviceStart }, sql, now), /valid service period/);
    await assert.rejects(issueCapturedSubscriptionInvoice({ ...original, serviceStart: "2026-02-30T11:00:00Z" }, sql, now), /valid UTC/);
    assert.equal((await listSubscriptionInvoices(id)).length, 0);
  });
});

test("history routes return only the authenticated business and have no public writer", async () => {
  await withBusinesses(async ([id, other]) => {
    const invoice = await issueCapturedSubscriptionInvoice(purchase(id), sql, now);
    const stack = (invoiceRouter as any).stack;
    const routes = stack.filter((layer: any) => layer.route).map((layer: any) => layer.route);
    assert.equal(routes.length, 2);
    assert.ok(routes.every((route: any) => route.methods.get && !route.methods.post && !route.methods.put));
    assert.ok(stack.some((layer: any) => layer.handle.name === "requireUser"));
    assert.ok(stack.some((layer: any) => layer.handle.name === "requireBusiness"));
    async function handle(path: string, businessId: string, params = {}) {
      const route = routes.find((route: any) => route.path === path);
      let result: unknown;
      const res: any = { locals: { billing: { userId: "fixture-only", business: { id: businessId } } }, json: (value: unknown) => { result = value; } };
      await route.stack.at(-1).handle({ params }, res);
      return result;
    }
    assert.deepEqual(await handle("/subscription/invoices", other), []);
    assert.deepEqual(await handle("/subscription/invoices/:id", id, { id: invoice.id }), invoice);
    await assert.rejects(handle("/subscription/invoices/:id", other, { id: invoice.id }), /not found/);
  });
});
