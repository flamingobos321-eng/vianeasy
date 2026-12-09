/** Public product definitions only. Prices are INR, exclusive of applicable GST. */
export const BILLING_PLANS = {
  free: { name: "Free", monthlyLimit: 10, templates: ["standard"] },
  pro: { name: "Pro", monthlyLimit: 200, templates: ["standard", "classic", "compact"] },
} as const;
export const PRO_PRICING = {
  monthly: 149,
  yearly: 1499,
  annualSaving: 289,
  standardMonthly: 199,
  standardYearly: 1999,
  standardAnnualSaving: 389,
  taxLabel: "+ applicable GST",
} as const;
export type ProPricingTier = "founding" | "standard";
export const PRO_TRIAL_DAYS = 7;
export const DOCUMENT_TEMPLATES = [
  { id: "standard", name: "Standard", description: "The familiar balanced invoice layout." },
  { id: "classic", name: "Classic", description: "A restrained monochrome business document." },
  { id: "compact", name: "Compact", description: "Tighter spacing for longer item lists." },
] as const;
export type DocumentTemplate = typeof DOCUMENT_TEMPLATES[number]["id"];
export const DOCUMENT_ATTRIBUTION = "Created with VianEasy · GST Billing Made Simple";
