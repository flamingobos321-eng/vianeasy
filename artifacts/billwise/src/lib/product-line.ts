import type { Product } from "@workspace/api-client-react";

export function productLineDefaults(product: Product) {
  return {
    kind: product.kind,
    name: product.name,
    hsn: product.hsn ?? "",
    unit: product.unit ?? "",
    rate: String(product.rate),
    gstRate: String(product.gstRate),
  };
}
