import { test } from "node:test";
import assert from "node:assert/strict";
import type { Product } from "@workspace/api-client-react";
import { productLineDefaults } from "../src/lib/product-line";

test("selecting a saved product fills the matching invoice-line defaults", () => {
  const product: Product = {
    id: "saved-product",
    name: "Office chair",
    kind: "goods",
    hsn: "940130",
    unit: "NOS",
    rate: 7499.5,
    gstRate: 18,
    archived: false,
    createdAt: "2026-12-08T00:00:00.000Z",
    updatedAt: "2026-12-08T00:00:00.000Z",
  };
  assert.deepEqual(productLineDefaults(product), {
    kind: "goods",
    name: "Office chair",
    hsn: "940130",
    unit: "NOS",
    rate: "7499.5",
    gstRate: "18",
  });
});
