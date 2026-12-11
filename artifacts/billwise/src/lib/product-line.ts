import type { Product } from "@workspace/api-client-react";

export function productLineDefaults(product: Product, taxType: "same_state" | "interstate" | "no_gst" = "same_state") {
  const intraGstRate = product.intraGstRate ?? product.gstRate;
  const interGstRate = product.interGstRate ?? product.gstRate;
  return {
    productId: product.id,
    kind: product.kind,
    name: product.name,
    description: product.description ?? "",
    specifications: product.specifications ?? [],
    hsn: product.hsn ?? "",
    unit: product.unit ?? "",
    rate: String(product.rate),
    gstRate: String(taxType === "interstate" ? interGstRate : intraGstRate),
    taxPreference: product.taxPreference ?? "taxable",
    intraGstRate: String(intraGstRate),
    interGstRate: String(interGstRate),
    gstRateOverridden: false,
  };
}
