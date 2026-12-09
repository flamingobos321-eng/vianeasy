import assert from "node:assert/strict";
import { test } from "node:test";
import { runCashfreeCheckout } from "../src/lib/cashfree-checkout";

const order = { paymentSessionId: "fixture-session", purchaseId: "server-purchase-id" };
test("Cashfree modal completion checks only the saved server purchase, not SDK success fields", async () => {
  const verified: string[] = [];
  await runCashfreeCheckout(async (options) => {
    assert.deepEqual(options, { paymentSessionId: order.paymentSessionId, redirectTarget: "_modal" });
    return { error: undefined, paymentDetails: { success: true, purchaseId: "untrusted-purchase" } };
  }, order, async (id) => { verified.push(id); });
  assert.deepEqual(verified, [order.purchaseId]);
});
test("Cashfree modal dismissal, reported errors and rejected promises all trigger server verification", async () => {
  let checks = 0;
  const verify = async () => { checks++; };
  await runCashfreeCheckout(async () => undefined, order, verify);
  await runCashfreeCheckout(async () => ({ error: { message: "Declined" } }), order, verify);
  await assert.rejects(runCashfreeCheckout(async () => { throw new Error("SDK disconnected"); }, order, verify), /SDK disconnected/);
  assert.equal(checks, 3);
});
test("a successful-looking SDK outcome cannot bypass a failed server verification", async () => {
  await assert.rejects(runCashfreeCheckout(async () => ({}), order, async () => {
    throw new Error("Server has not confirmed the payment");
  }), /Server has not confirmed/);
});
