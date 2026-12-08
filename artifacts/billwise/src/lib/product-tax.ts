export const PRODUCT_TAX_PREFERENCES = [
  { value: "taxable", label: "Taxable" },
  { value: "non_taxable", label: "Non-taxable" },
  { value: "out_of_scope", label: "Out of scope" },
  { value: "non_gst_supply", label: "Non-GST supply" },
] as const;

export type ProductTaxPreference = (typeof PRODUCT_TAX_PREFERENCES)[number]["value"];

export function productTaxPreferenceLabel(value?: string) {
  return PRODUCT_TAX_PREFERENCES.find((option) => option.value === value)?.label ?? "Taxable";
}
