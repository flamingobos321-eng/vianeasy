import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SUBSCRIPTION_LAUNCH, SUBSCRIPTION_SELLER } from "@workspace/api-zod/subscription-billing";
import { calculateSubscriptionQuote, requireSubscriptionLaunchReady } from "./subscription-tax";

// Explicit test fixture, NOT the approved production tax classification/rate.
const fixture = {
  rateBasisPoints: 1800,
  sac: "998319",
  approvalReference: "test fixture only",
  placeOfSupplyRuleReference: "test domestic ordinary supply only",
};

describe("isolated subscription tax preparation", () => {
  it("keeps checkout blocked and has no default tax rule", () => {
    assert.equal(SUBSCRIPTION_LAUNCH.checkoutEnabled, false);
    assert.throws(requireSubscriptionLaunchReady, /Paid checkout is unavailable/);
    assert.throws(() => calculateSubscriptionQuote("monthly", "27"), /requires approval/);
    assert.throws(() => calculateSubscriptionQuote("monthly", "27", { ...fixture, approvalReference: "" }), /requires approval/);
    assert.throws(() => calculateSubscriptionQuote("monthly", "27", { ...fixture, placeOfSupplyRuleReference: "" }), /requires approval/);
  });

  it("retains only public seller particulars from the certificate", () => {
    assert.equal(SUBSCRIPTION_SELLER.gstin, "27ABDFV3473G1ZZ");
    assert.equal(SUBSCRIPTION_SELLER.stateCode, "27");
    assert.match(SUBSCRIPTION_SELLER.registeredAddress, /412105$/);
    assert.ok(Object.isFrozen(SUBSCRIPTION_SELLER));
  });

  it("calculates monthly and annual CGST/SGST or IGST entirely in paise", () => {
    for (const [tier, cadence, base, tax, total] of [
      ["founding", "monthly", 14900, 2682, 17582],
      ["founding", "yearly", 149900, 26982, 176882],
      ["standard", "monthly", 19900, 3582, 23482],
      ["standard", "yearly", 199900, 35982, 235882],
    ] as const) {
      const local = calculateSubscriptionQuote(cadence, "27", fixture, tier);
      const interstate = calculateSubscriptionQuote(cadence, "29", fixture, tier);
      assert.equal(local.basePaise, base);
      assert.equal(local.cgstPaise, tax / 2);
      assert.equal(local.sgstPaise, tax / 2);
      assert.equal(local.igstPaise, 0);
      assert.equal(interstate.igstPaise, tax);
      assert.equal(interstate.cgstPaise + interstate.sgstPaise, 0);
      for (const quote of [local, interstate]) {
        assert.equal(quote.totalPaise, total);
        assert.equal(quote.totalPaise, quote.basePaise + quote.taxPaise);
        assert.equal(quote.taxPaise, quote.cgstPaise + quote.sgstPaise + quote.igstPaise);
      }
    }
  });

  it("does not hardcode the proposed rate or silently accept unsupported cases", () => {
    assert.equal(calculateSubscriptionQuote("monthly", "29", { ...fixture, rateBasisPoints: 1200 }).taxPaise, 1788);
    for (const state of ["", "00", "97", "99", "US", "28", " 27"]) {
      assert.throws(() => calculateSubscriptionQuote("monthly", state, fixture), /supported Indian/);
    }
    for (const rate of [NaN, Infinity, -1, 0, 1800.1, 10001]) {
      assert.throws(() => calculateSubscriptionQuote("monthly", "27", { ...fixture, rateBasisPoints: rate }), /reviewed taxable/);
    }
    assert.throws(() => calculateSubscriptionQuote("monthly", "27", { ...fixture, sac: "" }), /SAC/);
  });

  it("rounds each tax head independently, then adds the actual heads", () => {
    const local = calculateSubscriptionQuote("monthly", "27", { ...fixture, rateBasisPoints: 1 });
    assert.equal(local.cgstPaise, 1);
    assert.equal(local.sgstPaise, 1);
    assert.equal(local.totalPaise, 14902);
    assert.equal(calculateSubscriptionQuote("monthly", "29", { ...fixture, rateBasisPoints: 1 }).igstPaise, 1);
  });
});
