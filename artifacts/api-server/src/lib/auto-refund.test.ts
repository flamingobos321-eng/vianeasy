import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { sql } from "../db/connection";
import { cashfreeProvider } from "./cashfree";
import { cancelRenewal, findAutoRefundEligiblePurchase, type ProOrder } from "./pro-billing";
import { createProTrial, resolveEntitlement } from "./plan-entitlements";
import type { PaymentProvider, ProviderRefund } from "./payment-provider";

const DAY_MS = 24 * 60 * 60 * 1000;

function makeOrder(overrides: Partial<ProOrder> = {}): ProOrder {
  return {
    id: randomUUID(),
    business_id: "biz-1",
    request_key: randomUUID(),
    provider_order_id: "order_cf_123",
    provider_name: "cashfree",
    gateway_environment: "production",
    payment_id: "cf_pay_123",
    cadence: "monthly",
    status: "paid",
    total_paise: 17582,
    refunded_paise: 0,
    snapshot: JSON.stringify({ pricingTier: "founding" }),
    service_start: "2026-12-01T00:00:00.000Z",
    service_end: "2027-01-01T00:00:00.000Z",
    captured_at: "2026-12-01T00:00:00.000Z",
    created_at: "2026-12-01T00:00:00.000Z",
    checked_at: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

test("findAutoRefundEligiblePurchase allows only first paid Cashfree order within 7 days", () => {
  const first = makeOrder({ captured_at: "2026-12-01T00:00:00.000Z" });
  const day3 = new Date("2026-12-04T00:00:00.000Z");
  const day8 = new Date("2026-12-09T00:00:00.000Z");

  // Within 7 days, first purchase -> eligible
  assert.equal(findAutoRefundEligiblePurchase([first], "production", day3)?.id, first.id);

  // After 7 days -> not eligible
  assert.equal(findAutoRefundEligiblePurchase([first], "production", day8), null);

  // Renewal (2nd purchase) -> never restarts 7-day window
  const renewal = makeOrder({
    captured_at: "2026-12-03T00:00:00.000Z",
    created_at: "2026-12-03T00:00:00.000Z",
  });
  assert.equal(findAutoRefundEligiblePurchase([first, renewal], "production", day3), null);

  // Already refunded -> not eligible
  assert.equal(
    findAutoRefundEligiblePurchase([makeOrder({ refunded_paise: 17582, status: "refunded" })], "production", day3),
    null,
  );
});

test("cashfreeProvider.createRefund sends idempotent POST and avoids duplicates if refund exists", async () => {
  const calls: Array<{ url: string; method: string; body?: string }> = [];
  let existingRefunds: unknown[] = [];
  const fakeFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    calls.push({ url, method, body: typeof init?.body === "string" ? init.body : undefined });
    if (method === "GET" && url.endsWith("/refunds")) {
      return new Response(JSON.stringify(existingRefunds), { status: 200 });
    }
    if (method === "POST" && url.endsWith("/refunds")) {
      const created = {
        cf_refund_id: "99001122",
        cf_payment_id: "88001122",
        order_id: "order_cf_123",
        refund_id: "ve_ref_abc123",
        refund_amount: 175.82,
        refund_currency: "INR",
        refund_status: "PENDING",
      };
      existingRefunds = [created];
      return new Response(JSON.stringify(created), { status: 200 });
    }
    return new Response("not found", { status: 404 });
  };

  const provider = cashfreeProvider(
    { clientId: "id", clientSecret: "secret", environment: "sandbox" },
    fakeFetch,
  );

  const first = await provider.createRefund!("order_cf_123", "ve_ref_abc123", 17582, "7-day cancel refund");
  assert.equal(first.status, "PENDING");
  assert.equal(first.amount, 17582);
  assert.equal(calls.filter((c) => c.method === "POST").length, 1);

  // Second call finds existing refund and does NOT POST a duplicate refund
  const second = await provider.createRefund!("order_cf_123", "ve_ref_abc123", 17582, "7-day cancel refund");
  assert.equal(second.id, "99001122");
  assert.equal(calls.filter((c) => c.method === "POST").length, 1);
});

test("cancelRenewal automatically triggers Cashfree refund and revokes Pro entitlement within 7 days", async () => {
  const bizId = randomUUID();
  const orderId = randomUUID();
  const start = new Date("2026-12-01T00:00:00.000Z");
  const day2 = new Date(start.getTime() + 2 * DAY_MS);

  await sql("bw_businesses").insert({
    id: bizId,
    owner_id: `owner-${bizId}`,
    data: JSON.stringify({
      name: "Refund Test Biz",
      _foundingMember: { active: true, earlyAccessEnabled: true, publicRecognitionOptIn: false },
      _trial: createProTrial(start),
      _subscription: {
        plan: "pro",
        status: "active",
        environment: "sandbox",
        periods: [{ currentPeriodStart: start.toISOString(), currentPeriodEnd: "2027-01-01T00:00:00.000Z" }],
      },
    }),
    next_invoice: 1,
    next_quotation: 1,
    created_at: start.toISOString(),
  });

  await sql("bw_pro_orders").insert(
    makeOrder({
      id: orderId,
      business_id: bizId,
      gateway_environment: "sandbox",
      captured_at: start.toISOString(),
      created_at: start.toISOString(),
    }),
  );

  try {
    let refundCalls = 0;
    const mockProvider: PaymentProvider = {
      name: "cashfree",
      environment: "sandbox",
      checkConnection: async () => {},
      verifyWebhook: () => true,
      createOrder: async () => { throw new Error("unused"); },
      findOrders: async () => [],
      getOrder: async () => { throw new Error("unused"); },
      payments: async () => [],
      createRefund: async (oid, rid, amt): Promise<ProviderRefund> => {
        refundCalls++;
        return {
          id: "cf_ref_1",
          refundId: rid,
          orderId: oid,
          paymentId: "cf_pay_123",
          amount: amt,
          currency: "INR",
          status: "SUCCESS",
        };
      },
    };

    const result = await cancelRenewal(bizId, mockProvider, sql, day2);
    assert.equal(refundCalls, 1);
    assert.equal(result.refunded, true);
    assert.equal(result.refundStatus, "SUCCESS");

    const updatedOrder = await sql("bw_pro_orders").where({ id: orderId }).first();
    assert.equal(updatedOrder.status, "refunded");
    assert.equal(updatedOrder.refunded_paise, 17582);

    const updatedBiz = await sql("bw_businesses").where({ id: bizId }).first();
    const bizData = JSON.parse(updatedBiz.data);
    assert.ok(bizData._billing?.cancelledAt);
    assert.equal(bizData._subscription.periods.length, 0);
    assert.equal(bizData._foundingMember.active, false);
    assert.equal(resolveEntitlement(bizData, day2).plan, "free");
  } finally {
    await sql("bw_pro_orders").where({ business_id: bizId }).del();
    await sql("bw_businesses").where({ id: bizId }).del();
  }
});
