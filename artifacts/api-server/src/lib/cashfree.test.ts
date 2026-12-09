import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { cashfreePaise, cashfreeProvider, CASHFREE_API_VERSION, checkoutReadiness } from "./cashfree";
import type { CashfreeConfig } from "./cashfree";

const config: CashfreeConfig = { clientId: "fixture-app-id", clientSecret: "fixture-only-not-a-real-key", environment: "sandbox" };
const receipt = randomUUID();
const order = { order_id: receipt, order_amount: 175.82, order_currency: "INR", order_status: "ACTIVE", payment_session_id: "fixture-session" };
const payment = {
  cf_payment_id: "1453995084705707520", order_id: receipt, payment_amount: 175.82, payment_currency: "INR",
  payment_status: "SUCCESS", is_captured: true, payment_time: "2026-12-09T12:00:00+05:30",
};
const refund = {
  cf_refund_id: "1553338", cf_payment_id: payment.cf_payment_id, order_id: receipt,
  refund_amount: 10, refund_currency: "INR", refund_status: "SUCCESS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
function mock(run: (url: string, init: RequestInit) => Response | Promise<Response>) {
  return ((url: string | URL | Request, init?: RequestInit) => run(String(url), init!)) as typeof fetch;
}

test("Cashfree creates the exact GST-inclusive amount with stable UUID idempotency, required mobile and sandbox host", async () => {
  const provider = cashfreeProvider(config, mock((url, init) => {
    assert.equal(url, "https://sandbox.cashfree.com/pg/orders");
    assert.equal(init.method, "POST");
    const headers = new Headers(init.headers);
    assert.equal(headers.get("x-api-version"), CASHFREE_API_VERSION);
    assert.equal(headers.get("x-idempotency-key"), receipt);
    assert.equal(headers.get("x-client-id"), config.clientId);
    assert.equal(headers.get("x-client-secret"), config.clientSecret);
    const body = JSON.parse(init.body as string);
    assert.equal(body.order_id, receipt);
    assert.equal(body.order_amount, 175.82);
    assert.equal(body.customer_details.customer_phone, "9999999999");
    assert.equal(body.customer_details.customer_id, "fixture-business");
    return json(order);
  }));
  const result = await provider.createOrder(receipt, 17582, { businessId: "fixture-business", name: "Fixture", phone: "9999999999" });
  assert.equal(result.amount, 17582);
  assert.equal(result.paymentSessionId, "fixture-session");
  assert.equal(result.receipt, receipt);
  assert.equal(result.environment, "sandbox");
  assert.throws(() => cashfreePaise(175.821), /invalid currency/);
  assert.equal(cashfreePaise(1768.82), 176882);
});

test("production order creation stays blocked unless the explicit live flag is enabled", async () => {
  let requests = 0;
  const provider = cashfreeProvider({ ...config, environment: "production" }, mock(() => { requests++; return json(order); }));
  await assert.rejects(provider.createOrder(receipt, 17582, { businessId: "fixture", name: "Fixture", phone: "9999999999" }), /live order creation is disabled/);
  assert.equal(requests, 0);
});

test("explicitly enabled production orders use only the production Cashfree host", async () => {
  let requests = 0;
  const provider = cashfreeProvider({
    ...config, environment: "production", liveOrderCreationEnabled: true,
  }, mock((url, init) => {
    requests++;
    assert.equal(url, "https://api.cashfree.com/pg/orders");
    assert.equal(init.method, "POST");
    return json({ ...order, order_currency: "INR" });
  }));
  const result = await provider.createOrder(receipt, 17582, { businessId: "fixture", name: "Fixture", phone: "9999999999" });
  assert.equal(result.environment, "production");
  assert.equal(requests, 1);
});

test("production checkout readiness requires live credentials, seller readiness and the explicit flag", () => {
  const names = [
    "CASHFREE_ENVIRONMENT",
    "CASHFREE_LIVE_APP_ID",
    "CASHFREE_LIVE_SECRET_KEY",
    "CASHFREE_LIVE_CHECKOUT_ENABLED",
    "CASHFREE_SANDBOX_CHECKOUT_ENABLED",
    "SUBSCRIPTION_SELLER_READY",
  ];
  const previous = new Map(names.map((name) => [name, process.env[name]]));
  try {
    for (const name of names) delete process.env[name];
    process.env.CASHFREE_ENVIRONMENT = "production";
    process.env.CASHFREE_LIVE_APP_ID = "fixture-live-app-id";
    process.env.CASHFREE_LIVE_SECRET_KEY = "fixture-live-secret";
    process.env.SUBSCRIPTION_SELLER_READY = "true";

    assert.equal(checkoutReadiness().checkoutAvailable, false);

    process.env.CASHFREE_LIVE_CHECKOUT_ENABLED = "true";
    assert.equal(checkoutReadiness().checkoutAvailable, true);

    process.env.SUBSCRIPTION_SELLER_READY = "false";
    assert.equal(checkoutReadiness().checkoutAvailable, false);
  } finally {
    for (const [name, value] of previous) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test("read-only connection checks require authenticated order_not_found, never generic errors", async () => {
  const provider = cashfreeProvider(config, mock((url, init) => {
    assert.match(url, /^https:\/\/sandbox.cashfree.com\/pg\/orders\/ve_check_/);
    assert.equal(init.method, "GET");
    return json({ code: "order_not_found", type: "invalid_request_error" }, 404);
  }));
  await provider.checkConnection();
  await assert.rejects(cashfreeProvider(config, mock(() => json({ code: "route_not_found" }, 404))).checkConnection(), /HTTP 404/);
  await assert.rejects(cashfreeProvider(config, mock(() => json({ message: "PRIVATE RESPONSE MUST NOT LEAK" }, 401))).checkConnection(),
    (error: unknown) => error instanceof Error && /authentication or access/.test(error.message) && !error.message.includes("PRIVATE"));
});

test("payment reads preserve 64-bit reference strings and count only completed, deduplicated refunds", async () => {
  const provider = cashfreeProvider(config, mock((url) => url.endsWith("/payments") ? json([payment]) :
    json([refund, refund, { ...refund, cf_refund_id: "1553339", refund_status: "PENDING", refund_amount: 5 }])));
  const [result] = await provider.payments(receipt);
  assert.equal(result.id, payment.cf_payment_id);
  assert.equal(result.amount, 17582);
  assert.equal(result.amount_refunded, 1000);
  assert.equal(result.captured, true);
  assert.equal(result.created_at, Date.parse(payment.payment_time) / 1000);
});

test("Cashfree requires captured success, rejects cross-order replies, failed refund reads and unsafe numeric IDs", async () => {
  const authorized = cashfreeProvider(config, mock((url) => json(url.endsWith("/payments") ? [{ ...payment, is_captured: false }] : [])));
  assert.equal((await authorized.payments(receipt))[0].status, "authorized");
  const crossOrder = cashfreeProvider(config, mock((url) => json(url.endsWith("/payments") ? [{ ...payment, order_id: randomUUID() }] : [])));
  await assert.rejects(crossOrder.payments(receipt), /another order/);
  const failedRefunds = cashfreeProvider(config, mock((url) => url.endsWith("/payments") ? json([payment]) : json({ code: "server_error" }, 500)));
  await assert.rejects(failedRefunds.payments(receipt), /HTTP 500/);
  const unsafeId = cashfreeProvider(config, mock((url) => json(url.endsWith("/payments") ? [{ ...payment, cf_payment_id: 1453995084705707520 }] : [])));
  await assert.rejects(unsafeId.payments(receipt));
  const conflictingRefund = cashfreeProvider(config, mock((url) => json(url.endsWith("/payments") ? [payment] : [refund, { ...refund, refund_amount: 11 }])));
  await assert.rejects(conflictingRefund.payments(receipt), /conflicting refund records/);
});
