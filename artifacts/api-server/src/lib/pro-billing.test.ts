import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createHash, createHmac, randomUUID } from "node:crypto";
import type { ProCheckoutInput } from "@workspace/api-zod";
import { SUBSCRIPTION_POLICY_VERSION } from "@workspace/api-zod/subscription-billing";
import { sql } from "../db/connection";
import { ensureProBillingSchema } from "../db/pro-billing-schema";
import { ensureSubscriptionBillingSchema } from "../db/subscription-billing-schema";
import {
  applyProviderPayment, billingStatus, cancelRenewal, createCheckout, ownedOrder,
  periodEnd, reconcileBusiness, reconcileOrder, type ProOrder,
} from "./pro-billing";
import { processCashfreeEvent } from "./pro-events";
import {
  checkoutReadiness, requireCashfreeCheckoutReady, verifyCashfreeSignature,
} from "./cashfree";
import type { PaymentProvider, ProviderOrder, ProviderPayment, GatewayEnvironment } from "./payment-provider";
import { resolveEntitlement } from "./plan-entitlements";

before(async () => { await ensureSubscriptionBillingSchema(sql); await ensureProBillingSchema(sql); });
after(async () => { await sql.destroy(); });
const events: string[] = [];

class FakeCashfree implements PaymentProvider {
  name = "cashfree" as const;
  environment: GatewayEnvironment = "sandbox";
  orders: ProviderOrder[] = [];
  paymentList: ProviderPayment[] = [];
  async checkConnection() {}
  verifyWebhook(raw: Buffer, signature: string, timestamp: string) {
    return verifyCashfreeSignature(raw, signature, timestamp, "test-only-webhook-secret");
  }
  creates = 0;
  loseResponse = false;
  loseBeforeRequest = false;
  async createOrder(receipt: string, amount: number) {
    this.creates++;
    if (this.loseBeforeRequest) { this.loseBeforeRequest = false; throw new Error("simulated pre-request timeout"); }
    const order: ProviderOrder = { id: receipt, receipt, amount, currency: "INR",
      provider: "cashfree", environment: this.environment, paymentSessionId: "fixture_session", state: "ACTIVE" };
    this.orders.push(order);
    if (this.loseResponse) { this.loseResponse = false; throw new Error("simulated lost response"); }
    return order;
  }
  async findOrders(receipt: string) { return this.orders.filter(o => o.receipt === receipt); }
  async getOrder(id: string) { const order = this.orders.find(o => o.id === id); assert.ok(order); return order; }
  async getPayment(id: string) { const payment = this.paymentList.find(p => p.id === id); assert.ok(payment); return payment; }
  async payments(id: string) { return this.paymentList.filter(p => p.order_id === id); }
  payment(order: ProviderOrder, status: ProviderPayment["status"] = "captured") {
    const payment: ProviderPayment = {
      id: BigInt(`0x${randomUUID().replaceAll("-", "")}`).toString(), order_id: order.id, amount: order.amount,
      provider: "cashfree", environment: this.environment,
      currency: "INR", status, captured: status === "captured" || status === "refunded",
      amount_refunded: 0, created_at: Math.floor(Date.now() / 1000),
    };
    if (payment.captured) order.state = "PAID";
    this.paymentList.push(payment);
    return payment;
  }
}

function input(extra: Partial<ProCheckoutInput> = {}): ProCheckoutInput {
  return {
    requestKey: randomUUID(), cadence: "monthly", policyVersion: SUBSCRIPTION_POLICY_VERSION,
    customerPhone: "9999999999",
    buyer: { name: "Billing test buyer", address: "Domestic billing test address, Pune 412105", stateCode: "27", gstin: null },
    ...extra,
  };
}
async function fixture(run: (ids: string[], provider: FakeCashfree) => Promise<void>) {
  const ids = [randomUUID(), randomUUID()];
  try {
    await sql("bw_businesses").insert(ids.map(id => ({
      id, owner_id: `pro-test-${id}`, data: JSON.stringify({ name: "Test owner", stateCode: "27" }),
      next_invoice: 42, next_quotation: 51, created_at: new Date().toISOString(),
    })));
    await run(ids, new FakeCashfree());
  } finally {
    await sql("bw_subscription_invoices").whereIn("business_id", ids).delete();
    await sql("bw_pro_orders").whereIn("business_id", ids).delete();
    await sql("bw_pro_events").whereIn("id", events).delete();
    await sql("bw_businesses").whereIn("id", ids).delete();
  }
}
async function entitlement(id: string, now = new Date()) {
  return resolveEntitlement(JSON.parse((await sql("bw_businesses").where("id", id).first()).data), now);
}
function signedEvent(orderId: string, paymentId: string, event = "PAYMENT_SUCCESS_WEBHOOK") {
  const raw = Buffer.from(JSON.stringify({ type: event, data: {
    order: { order_id: orderId }, payment: { cf_payment_id: paymentId },
  } }));
  const secret = "test-only-webhook-secret";
  const timestamp = Date.now().toString();
  const signature = createHmac("sha256", secret).update(timestamp).update(raw).digest("base64");
  const id = `cashfree:sandbox:${createHash("sha256").update(raw).digest("hex")}`;
  events.push(id);
  return { raw, secret, signature, id, timestamp };
}

test("checkout stays locked by default; raw signatures reject tampering and missing secrets", () => {
  assert.equal(checkoutReadiness().checkoutAvailable, false);
  assert.throws(requireCashfreeCheckoutReady, /disabled|configured|confirmed|locked/);
  const raw = Buffer.from("raw bytes"), timestamp = "1796798420000";
  const sig = createHmac("sha256", "fixture").update(timestamp).update(raw).digest("base64");
  assert.equal(verifyCashfreeSignature(raw, sig, timestamp, "fixture"), true);
  assert.equal(verifyCashfreeSignature(Buffer.from("raw bytes "), sig, timestamp, "fixture"), false);
  assert.equal(verifyCashfreeSignature(raw, sig, "1796798420001", "fixture"), false);
  assert.equal(verifyCashfreeSignature(raw, "x".repeat(64), timestamp, "fixture"), false);
  assert.equal(verifyCashfreeSignature(raw, sig, timestamp, ""), false);
});

test("calendar month/year clamping and expiry-aware future/refund gaps", () => {
  assert.equal(periodEnd(new Date("2028-01-31T10:15:00Z"), "monthly").toISOString(), "2028-02-29T10:15:00.000Z");
  assert.equal(periodEnd(new Date("2028-02-29T10:15:00Z"), "yearly").toISOString(), "2029-02-28T10:15:00.000Z");
  const data = { _subscription: { plan: "pro", status: "active", periods: [
    { currentPeriodStart: "2028-01-01T00:00:00Z", currentPeriodEnd: "2028-02-01T00:00:00Z" },
    { currentPeriodStart: "2028-02-01T00:00:00Z", currentPeriodEnd: "2029-02-01T00:00:00Z" },
  ] } };
  assert.equal(resolveEntitlement(data, new Date("2028-01-31T00:00:00Z")).proExpiresAt, "2029-02-01T00:00:00.000Z");
  assert.equal(resolveEntitlement(data, new Date("2029-02-01T00:00:00Z")).plan, "free");
  data._subscription.periods.shift();
  assert.equal(resolveEntitlement(data, new Date("2028-01-31T00:00:00Z")).plan, "free");
  assert.equal(resolveEntitlement(data, new Date("2028-02-01T00:00:00Z")).plan, "pro");
});

test("tenant-bound order, immutable quote and stable request retries never grant access", async () => {
  await fixture(async ([id, other], provider) => {
    const request = input();
    const checkout = await createCheckout(id, request, provider);
    assert.equal(checkout.amountPaise, 17582);
    assert.equal(checkout.mode, "sandbox");
    assert.deepEqual(await createCheckout(id, request, provider), checkout);
    assert.equal(provider.creates, 1);
    assert.equal((await entitlement(id)).plan, "free");
    const resumed = (await billingStatus(id)).resumeInput!;
    assert.equal((await createCheckout(id, resumed, provider)).orderId, checkout.orderId);
    assert.equal((await billingStatus(other)).resumeInput, undefined);
    await assert.rejects(ownedOrder(other, checkout.purchaseId), /not found/);
    await assert.rejects(createCheckout(id, { ...request, cadence: "yearly" }, provider), /original/);
    await assert.rejects(createCheckout(id, input({ cadence: "yearly" }), provider), /existing payment/);
    const differentTenant = await createCheckout(other, request, provider);
    assert.notEqual(differentTenant.purchaseId, checkout.purchaseId);
    await assert.rejects(createCheckout(id, input({ policyVersion: "obsolete" }), provider), /current paid terms/);
    await assert.rejects(createCheckout(id, input({ buyer: { ...request.buyer, gstin: "29ABCDE1234F1Z5" } }), provider), /matching GSTIN/);
  });
});

test("uncertain order creation recovers by persisted receipt without duplicate provider POST", async () => {
  await fixture(async ([id], provider) => {
    provider.loseResponse = true;
    const request = input();
    await assert.rejects(createCheckout(id, request, provider), /lost response/);
    const recovered = await createCheckout(id, request, provider);
    assert.equal(provider.creates, 1);
    assert.equal(recovered.orderId, provider.orders[0].id);
    assert.equal((await billingStatus(id)).purchases.length, 1);
  });
});

test("duplicate concurrent captures issue exactly one invoice and period atomically", async () => {
  await fixture(async ([id, other], provider) => {
    const checkout = await createCheckout(id, input(), provider);
    const order = provider.orders[0], payment = provider.payment(order);
    await Promise.all(Array.from({ length: 6 }, () => applyProviderPayment(id, checkout.purchaseId, order, payment)));
    const row = await ownedOrder(id, checkout.purchaseId);
    assert.equal(row.status, "paid");
    const firstPeriod = row.service_end;
    await applyProviderPayment(id, checkout.purchaseId, order, payment, sql, new Date(Date.now() + 86400000));
    assert.equal((await ownedOrder(id, checkout.purchaseId)).service_end, firstPeriod);
    assert.equal((await entitlement(id)).plan, "pro");
    assert.equal((await billingStatus(id)).status, "paid");
    assert.equal((await billingStatus(id)).resumeInput, undefined);
    assert.equal(Number((await sql("bw_subscription_invoices").where("business_id", id).count({ n: "*" }).first())!.n), 1);
    assert.equal((await entitlement(other)).plan, "free");
    const business = await sql("bw_businesses").where("id", id).first();
    assert.equal(business.next_invoice, 42); assert.equal(business.next_quotation, 51);
    assert.equal(Number((await sql("bw_documents").where("business_id", id).count({ n: "*" }).first())!.n), 0);
  });
});

test("rejects tenant substitution, order/receipt swaps, amount/currency tampering and authorisation-only payments", async () => {
  await fixture(async ([id, other], provider) => {
    const checkout = await createCheckout(id, input(), provider);
    const otherCheckout = await createCheckout(other, input(), provider);
    const order = provider.orders[0], payment = provider.payment(order);
    await assert.rejects(applyProviderPayment(other, checkout.purchaseId, order, payment), /not found/);
    await assert.rejects(applyProviderPayment(other, otherCheckout.purchaseId, order, payment), /does not match/);
    await assert.rejects(applyProviderPayment(id, checkout.purchaseId, { ...order, receipt: randomUUID() }, payment), /does not match/);
    await assert.rejects(applyProviderPayment(id, checkout.purchaseId, order, { ...payment, amount: 9900 }), /does not match/);
    await assert.rejects(applyProviderPayment(id, checkout.purchaseId, order, { ...payment, currency: "USD" as "INR" }), /does not match/);
    await applyProviderPayment(id, checkout.purchaseId, order, { ...payment, status: "authorized", captured: false });
    assert.equal((await entitlement(id)).plan, "free");
    assert.equal((await billingStatus(id)).status, "pending");
    await assert.rejects(applyProviderPayment(id, checkout.purchaseId, order, { ...payment, captured: false }), /Authorisation alone/);
    assert.equal((await entitlement(id)).plan, "free");
  });
});

test("failed payment retries reuse the order; late failures never remove paid access", async () => {
  await fixture(async ([id], provider) => {
    const request = input(), checkout = await createCheckout(id, request, provider), order = provider.orders[0];
    const failure = provider.payment(order, "failed");
    await reconcileBusiness(id, provider);
    assert.equal((await billingStatus(id)).status, "failed");
    assert.equal((await entitlement(id)).plan, "free");
    assert.equal((await createCheckout(id, input(), provider)).orderId, checkout.orderId);
    const captured = provider.payment(order);
    await reconcileBusiness(id, provider);
    assert.equal((await billingStatus(id)).status, "paid");
    await applyProviderPayment(id, checkout.purchaseId, order, failure);
    assert.equal((await entitlement(id)).plan, "pro");
    const duplicate = provider.payment(order);
    await assert.rejects(applyProviderPayment(id, checkout.purchaseId, order, duplicate), /second captured/);
    assert.equal((await ownedOrder(id, checkout.purchaseId)).payment_id, captured.id);
  });
});

test("monthly/yearly transitions append periods, cancellation retains access, full refunds preserve other purchases", async () => {
  await fixture(async ([id], provider) => {
    const first = await createCheckout(id, input(), provider), firstOrder = provider.orders[0];
    const firstPayment = provider.payment(firstOrder);
    await applyProviderPayment(id, first.purchaseId, firstOrder, firstPayment);
    const firstRow = await ownedOrder(id, first.purchaseId);
    const yearly = await createCheckout(id, input({ cadence: "yearly", buyer: { name: "Annual buyer", address: "Domestic address Bengaluru 560001", stateCode: "29", gstin: null } }), provider);
    assert.equal(yearly.amountPaise, 176882);
    const annualOrder = provider.orders[1], annualPayment = provider.payment(annualOrder);
    await applyProviderPayment(id, yearly.purchaseId, annualOrder, annualPayment);
    const annualRow = await ownedOrder(id, yearly.purchaseId);
    assert.equal(annualRow.service_start, firstRow.service_end);
    assert.equal(annualRow.service_end, periodEnd(new Date(firstRow.service_end!), "yearly").toISOString());
    await cancelRenewal(id);
    assert.equal((await billingStatus(id)).status, "cancelled");
    assert.equal((await billingStatus(id)).pricingTier, "standard");
    assert.equal((await entitlement(id)).plan, "pro");
    const monthly = await createCheckout(id, input(), provider), monthOrder = provider.orders[2];
    assert.equal(monthly.amountPaise, 23482);
    await applyProviderPayment(id, monthly.purchaseId, monthOrder, provider.payment(monthOrder));
    assert.equal((await ownedOrder(id, monthly.purchaseId)).service_start, annualRow.service_end);
    assert.equal((await billingStatus(id)).cancelledAt, null);
    const invoicesBefore = await sql("bw_subscription_invoices").where("business_id", id).orderBy("id");
    await applyProviderPayment(id, first.purchaseId, firstOrder, { ...firstPayment, status: "refunded", amount_refunded: firstPayment.amount });
    // Future separately paid periods are retained, but a refund must not bridge
    // the gap from now to their start.
    assert.equal((await entitlement(id)).plan, "free");
    assert.equal((await entitlement(id, new Date(annualRow.service_start!))).plan, "pro");
    assert.equal((await entitlement(id, new Date((await ownedOrder(id, monthly.purchaseId)).service_end!))).plan, "free");
    await applyProviderPayment(id, first.purchaseId, firstOrder, firstPayment);
    assert.equal((await ownedOrder(id, first.purchaseId)).status, "refunded");
    assert.deepEqual(await sql("bw_subscription_invoices").where("business_id", id).orderBy("id"), invoicesBefore);
  });
});

test("partial refunds preserve access and retain monotonic refund amounts", async () => {
  await fixture(async ([id], provider) => {
    const checkout = await createCheckout(id, input(), provider), order = provider.orders[0], payment = provider.payment(order);
    await applyProviderPayment(id, checkout.purchaseId, order, { ...payment, amount_refunded: 100 });
    await applyProviderPayment(id, checkout.purchaseId, order, payment);
    assert.equal((await ownedOrder(id, checkout.purchaseId)).refunded_paise, 100);
    assert.equal((await entitlement(id)).plan, "pro");
  });
});

test("verified raw events are idempotent, reject bad signatures, retry failures and recover an unattached order", async () => {
  await fixture(async ([id], provider) => {
    const checkout = await createCheckout(id, input(), provider), order = provider.orders[0], payment = provider.payment(order);
    const event = signedEvent(order.id, payment.id);
    await assert.rejects(processCashfreeEvent(event.raw, "0".repeat(64), event.timestamp, provider), /Invalid Cashfree webhook/);
    assert.equal((await entitlement(id)).plan, "free");
    await sql("bw_pro_orders").where("id", checkout.purchaseId).update({ provider_order_id: null, status: "creating" });
    const payments = provider.payments.bind(provider);
    provider.payments = async () => { throw new Error("temporary provider failure"); };
    await assert.rejects(processCashfreeEvent(event.raw, event.signature, event.timestamp, provider), /temporary/);
    assert.equal(await sql("bw_pro_events").where("id", event.id).first(), undefined);
    provider.payments = payments;
    await Promise.all(Array.from({ length: 4 }, () => processCashfreeEvent(event.raw, event.signature, event.timestamp, provider)));
    assert.equal((await entitlement(id)).plan, "pro");
    const period = (await ownedOrder(id, checkout.purchaseId)).service_end;
    await processCashfreeEvent(event.raw, event.signature, event.timestamp, provider);
    assert.equal((await ownedOrder(id, checkout.purchaseId)).service_end, period);
    const changed = signedEvent(order.id, payment.id, "PAYMENT_FAILED_WEBHOOK");
    await processCashfreeEvent(changed.raw, changed.signature, changed.timestamp, provider);
    assert.equal((await ownedOrder(id, checkout.purchaseId)).service_end, period);
    assert.equal(Number((await sql("bw_subscription_invoices").where("business_id", id).count({ n: "*" }).first())!.n), 1);
    assert.equal(Number((await sql("bw_pro_events").where("id", event.id).count({ n: "*" }).first())!.n), 1);
    await reconcileOrder(await ownedOrder(id, checkout.purchaseId), provider);
    assert.equal((await ownedOrder(id, checkout.purchaseId)).service_end, period);
  });
});

test("invoice persistence failure rolls back payment and entitlement together", async () => {
  await fixture(async ([id], provider) => {
    const checkout = await createCheckout(id, input(), provider), order = provider.orders[0], payment = provider.payment(order);
    const row = await ownedOrder(id, checkout.purchaseId);
    const snapshot = JSON.parse(row.snapshot); snapshot.buyer.address = "";
    await sql("bw_pro_orders").where("id", row.id).update({ snapshot: JSON.stringify(snapshot) });
    await assert.rejects(applyProviderPayment(id, row.id, order, payment), /billing name, address/);
    assert.equal((await ownedOrder(id, row.id)).payment_id, null);
    assert.equal((await entitlement(id)).plan, "free");
  });
});

test("provider/environment mismatch cannot mutate a purchase or grant access", async () => {
  await fixture(async ([id], provider) => {
    const checkout = await createCheckout(id, input(), provider), order = provider.orders[0], payment = provider.payment(order);
    await assert.rejects(applyProviderPayment(id, checkout.purchaseId, { ...order, environment: "production" }, payment), /does not match/);
    await assert.rejects(applyProviderPayment(id, checkout.purchaseId, order, { ...payment, provider: "razorpay" }), /does not match/);
    assert.equal((await entitlement(id)).plan, "free");
    assert.equal((await ownedOrder(id, checkout.purchaseId)).payment_id, null);
    const paid = { _subscription: { plan: "pro", status: "active", environment: "production",
      currentPeriodStart: "2026-01-01T00:00:00Z", currentPeriodEnd: "2027-01-01T00:00:00Z" } };
    assert.equal(resolveEntitlement(paid, new Date("2026-12-09T00:00:00Z")).plan, "free");
  });
});

test("expired unpaid orders release checkout without granting Pro or rewriting invoice snapshots", async () => {
  await fixture(async ([id], provider) => {
    const checkout = await createCheckout(id, input(), provider), order = provider.orders[0];
    provider.payment(order, "failed");
    order.state = "EXPIRED";
    await reconcileOrder(await ownedOrder(id, checkout.purchaseId), provider);
    assert.equal((await ownedOrder(id, checkout.purchaseId)).status, "expired");
    assert.equal((await billingStatus(id)).status, "expired");
    assert.equal((await entitlement(id)).plan, "free");
    const replacement = await createCheckout(id, input(), provider);
    assert.notEqual(replacement.purchaseId, checkout.purchaseId);
    assert.equal((await sql("bw_subscription_invoices").where("business_id", id)).length, 0);
  });
});

test("a timeout before order creation retries the same durable merchant order, never a new purchase", async () => {
  await fixture(async ([id], provider) => {
    const request = input();
    provider.loseBeforeRequest = true;
    await assert.rejects(createCheckout(id, request, provider), /pre-request timeout/);
    const [before] = await sql<ProOrder>("bw_pro_orders").where("business_id", id);
    const checkout = await createCheckout(id, request, provider);
    assert.equal(checkout.purchaseId, before.id);
    assert.equal(provider.orders.length, 1);
    assert.equal(checkout.orderId, before.id);
    assert.equal((await entitlement(id)).plan, "free");
  });
});

test("a signed success delivery retries provider replication lag rather than acknowledging an unconfirmed payment", async () => {
  await fixture(async ([id], provider) => {
    const checkout = await createCheckout(id, input(), provider), order = provider.orders[0], payment = provider.payment(order);
    const event = signedEvent(order.id, payment.id);
    const payments = provider.payments.bind(provider);
    provider.payments = async () => [];
    await assert.rejects(processCashfreeEvent(event.raw, event.signature, event.timestamp, provider), /awaiting payment confirmation/);
    assert.equal(await sql("bw_pro_events").where("id", event.id).first(), undefined);
    assert.equal((await entitlement(id)).plan, "free");
    provider.payments = payments;
    await processCashfreeEvent(event.raw, event.signature, event.timestamp, provider);
    assert.equal((await entitlement(id)).plan, "pro");
    assert.ok(await sql("bw_pro_events").where("id", event.id).first());
    assert.equal((await ownedOrder(id, checkout.purchaseId)).payment_id, payment.id);
  });
});
