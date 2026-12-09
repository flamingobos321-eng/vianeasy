import assert from "node:assert/strict";
import { test } from "node:test";
import { cashfreeCheckoutStatusCopy } from "../src/lib/cashfree-status-copy";

test("production status labels reflect whether live checkout is enabled", () => {
  assert.deepEqual(cashfreeCheckoutStatusCopy("production", true), {
    title: "PRODUCTION CHECKOUT ENABLED",
    message: "Continuing may collect a real payment. Renewal is manual; there is no automatic debit.",
  });
  assert.deepEqual(cashfreeCheckoutStatusCopy("production", false), {
    title: "LIVE CHECKOUT LOCKED",
    message: "No live payment can be started. Renewal is manual; there is no automatic debit.",
  });
});

test("sandbox status distinguishes enabled test checkout from a locked gate", () => {
  assert.deepEqual(cashfreeCheckoutStatusCopy("sandbox", true), {
    title: "SANDBOX · NO REAL CHARGES",
    message: "Test checkout is enabled; sandbox payments do not collect real money. Renewal is manual.",
  });
  assert.deepEqual(cashfreeCheckoutStatusCopy("sandbox", false), {
    title: "SANDBOX CHECKOUT LOCKED",
    message: "Test checkout is disabled. No sandbox payment can be started.",
  });
});
