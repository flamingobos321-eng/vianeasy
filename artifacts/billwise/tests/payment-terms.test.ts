import assert from "node:assert/strict";
import test from "node:test";
import {
  addDaysToIsoDate,
  hasCustomerShippingDefault,
  isPaymentTermPreset,
  matchPaymentTermPreset,
  paymentTermDays,
  paymentTermLabel,
} from "../src/lib/payment-terms";

test("payment term date calculation handles standard presets and calendar boundaries without timezone drift", () => {
  assert.equal(addDaysToIsoDate("2026-12-08", 0), "2026-12-08");
  assert.equal(addDaysToIsoDate("2026-12-08", 7), "2026-12-15");
  assert.equal(addDaysToIsoDate("2026-12-08", 15), "2026-12-23");
  assert.equal(addDaysToIsoDate("2026-12-08", 30), "2027-01-07");
  assert.equal(addDaysToIsoDate("2028-02-25", 7), "2028-03-03");
});

test("matchPaymentTermPreset identifies standard presets and falls back to custom for manual dates", () => {
  assert.equal(matchPaymentTermPreset("2026-12-08", "2026-12-08"), "due_on_receipt");
  assert.equal(matchPaymentTermPreset("2026-12-08", "2026-12-15"), "net_7");
  assert.equal(matchPaymentTermPreset("2026-12-08", "2026-12-23"), "net_15");
  assert.equal(matchPaymentTermPreset("2026-12-08", "2027-01-07"), "net_30");
  assert.equal(matchPaymentTermPreset("2026-12-08", "2026-12-20"), "custom");
});

test("payment term metadata and shipping default detection work cleanly", () => {
  assert.equal(isPaymentTermPreset("net_15"), true);
  assert.equal(isPaymentTermPreset("custom"), false);
  assert.equal(paymentTermLabel("due_on_receipt"), "Due on receipt");
  assert.equal(paymentTermDays("net_30"), 30);
  assert.equal(hasCustomerShippingDefault({ shippingName: "", shippingAddress: "", shippingStateCode: "" }), false);
  assert.equal(hasCustomerShippingDefault({ shippingName: "Warehouse", shippingAddress: "", shippingStateCode: "" }), true);
  assert.equal(hasCustomerShippingDefault({ shippingName: "", shippingAddress: "Plot 12, MIDC", shippingStateCode: "27" }), true);
});
