import Decimal from "decimal.js";
import { PRO_PRICING, type ProPricingTier } from "@workspace/api-zod/plans";
import { SUBSCRIPTION_LAUNCH, SUBSCRIPTION_SELLER } from "@workspace/api-zod/subscription-billing";
import { BillingError } from "./billing-math";

// Domestic ordinary taxable supplies only. SEZ/export/RCM/exemption cases
// require a separately reviewed rule, not a guessed zero rate.
const domesticStates = new Set([
  "01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12",
  "13", "14", "15", "16", "17", "18", "19", "20", "21", "22", "23", "24",
  "26", "27", "29", "30", "31", "32", "33", "34", "35", "36", "37", "38",
]);

export type ApprovedSubscriptionTaxRule = {
  rateBasisPoints: number;
  sac: string;
  approvalReference: string;
  placeOfSupplyRuleReference: string;
};

/**
 * Trusted-server calculation primitive, not a checkout or invoice endpoint.
 * The caller must resolve place of supply from validated billing evidence and
 * an approved rule, not IP location or a browser's "same state" tax selection.
 * No rate is configured by default; the certificate alone cannot supply one.
 */
export function calculateSubscriptionQuote(
  cadence: "monthly" | "yearly",
  placeOfSupplyStateCode: string,
  rule?: ApprovedSubscriptionTaxRule,
  tier: ProPricingTier = "founding",
) {
  if (!rule || !rule.approvalReference?.trim() || !rule.placeOfSupplyRuleReference?.trim()) {
    throw new BillingError("Subscription tax treatment requires approval before a total can be offered.", 503);
  }
  if (!Number.isInteger(rule.rateBasisPoints) || rule.rateBasisPoints <= 0 ||
      rule.rateBasisPoints > 10000 || !/^\d{6}$/.test(rule.sac)) {
    throw new BillingError("Configure a reviewed taxable subscription rate and six-digit SAC.", 503);
  }
  if (cadence !== "monthly" && cadence !== "yearly") {
    throw new BillingError("Choose monthly or yearly subscription billing.");
  }
  if (tier !== "founding" && tier !== "standard") {
    throw new BillingError("Invalid subscription pricing tier.");
  }
  if (!domesticStates.has(placeOfSupplyStateCode)) {
    throw new BillingError("A supported Indian place-of-supply state is required.");
  }
  const baseInr = tier === "standard"
    ? (cadence === "monthly" ? PRO_PRICING.standardMonthly : PRO_PRICING.standardYearly)
    : PRO_PRICING[cadence];
  const basePaise = baseInr * 100;
  const intraState = placeOfSupplyStateCode === SUBSCRIPTION_SELLER.stateCode;
  const tax = new Decimal(basePaise).mul(rule.rateBasisPoints).div(10000);
  // Independently round each applicable tax head to paise; total is their sum.
  const half = tax.div(2).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
  const cgstPaise = intraState ? half : 0;
  const sgstPaise = intraState ? half : 0;
  const igstPaise = intraState ? 0 : tax.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
  return {
    currency: "INR" as const,
    cadence,
    basePaise,
    rateBasisPoints: rule.rateBasisPoints,
    cgstPaise,
    sgstPaise,
    igstPaise,
    taxPaise: cgstPaise + sgstPaise + igstPaise,
    totalPaise: basePaise + cgstPaise + sgstPaise + igstPaise,
    placeOfSupplyStateCode,
    sac: rule.sac,
    taxApprovalReference: rule.approvalReference,
    placeOfSupplyRuleReference: rule.placeOfSupplyRuleReference,
    calculationVersion: 1,
  };
}

/** Future payment code must check this before creating a provider payment. */
export function requireSubscriptionLaunchReady() {
  if (Object.values(SUBSCRIPTION_LAUNCH).some((ready) => !ready)) {
    throw new BillingError("Paid checkout is unavailable until tax, policies, subscription documents and the payment provider are ready.", 503);
  }
}
