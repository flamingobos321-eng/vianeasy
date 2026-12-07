/**
 * Public seller particulars transcribed from the supplied GST REG-06 certificate.
 * This is document evidence, not a live GST-portal status check or tax advice.
 * Do not add certificate annexures, personal identifiers or signatures here.
 */
export const SUBSCRIPTION_SELLER = Object.freeze({
  legalName: "VIAN TECHNOVATIONS LLP",
  gstin: "27ABDFV3473G1ZZ",
  registrationType: "Regular",
  state: "Maharashtra",
  stateCode: "27",
  registeredAddress: "Gat No. 161, Flat No. A-1103, Vikrant Vasant Adams Haveli, Moshi Alandi Road, Dudul Gaon, Pimpri Chinchwad, Pune, Maharashtra 412105",
  certificateIssuedOn: "2026-12-02",
});

export const SUBSCRIPTION_POLICY_VERSION = "2026-12-07";
export const SUBSCRIPTION_TAX = Object.freeze({
  rateBasisPoints: 1800,
  // Hosted applications: GST Council explanatory notes, 998315(ii).
  sac: "998315",
  approvalReference: "Owner confirmed 18% GST on 7 December 2026",
  placeOfSupplyRuleReference: "Domestic recipient billing location; IGST Act section 12",
});
export const SUBSCRIPTION_PROVIDER = "razorpay";

/** Commercial terms approved; actual provider integration remains a launch gate. */
export const SUBSCRIPTION_LAUNCH = Object.freeze({
  checkoutEnabled: false,
  taxTreatmentConfirmed: true,
  paidPoliciesApproved: true,
  paymentProviderReady: false,
  subscriptionDocumentsReady: true,
});
