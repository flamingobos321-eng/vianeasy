import { test } from "node:test";
import assert from "node:assert/strict";
import type { Product } from "@workspace/api-client-react";
import { productLineDefaults } from "../src/lib/product-line";

test("selecting a saved product fills the matching invoice-line defaults", () => {
  const product: Product = {
    id: "saved-product",
    name: "Office chair",
    description: "Ergonomic chair with adjustable height",
    specifications: [{ name: "Colour", value: "Charcoal" }, { name: "Material", value: "Mesh" }],
    kind: "goods",
    hsn: "940130",
    unit: "NOS",
    rate: 7499.5,
    gstRate: 5,
    taxPreference: "taxable",
    intraGstRate: 5,
    interGstRate: 18,
    archived: false,
    createdAt: "2026-12-08T00:00:00.000Z",
    updatedAt: "2026-12-08T00:00:00.000Z",
  };
  assert.deepEqual(productLineDefaults(product, "same_state"), {
    productId: "saved-product",
    kind: "goods",
    name: "Office chair",
    description: "Ergonomic chair with adjustable height",
    specifications: [{ name: "Colour", value: "Charcoal" }, { name: "Material", value: "Mesh" }],
    hsn: "940130",
    unit: "NOS",
    rate: "7499.5",
    gstRate: "5",
    taxPreference: "taxable",
    intraGstRate: "5",
    interGstRate: "18",
    gstRateOverridden: false,
  });
  assert.equal(productLineDefaults(product, "interstate").gstRate, "18");
});

test("saved non-taxable preference is copied to the invoice line with zero GST", () => {
  const product: Product = {
    id: "saved-exempt-item",
    name: "Exempt item",
    description: "",
    specifications: [],
    kind: "goods",
    hsn: "4901",
    unit: "NOS",
    rate: 100,
    gstRate: 5,
    taxPreference: "non_taxable",
    intraGstRate: 5,
    interGstRate: 5,
    archived: false,
    createdAt: "2026-12-08T00:00:00.000Z",
    updatedAt: "2026-12-08T00:00:00.000Z",
  };
  const defaults = productLineDefaults(product, "interstate");
  assert.equal(defaults.taxPreference, "non_taxable");
  assert.equal(defaults.gstRate, "5", "the user's editable taxable rate remains available if the preference is changed");
});

test("legacy products use their original GST rate for both state directions", () => {
  const product: Product = {
    id: "legacy-product",
    name: "Legacy product",
    description: "",
    specifications: [],
    kind: "goods",
    hsn: "940130",
    unit: "NOS",
    rate: 100,
    gstRate: 12,
    archived: false,
    createdAt: "2026-12-08T00:00:00.000Z",
    updatedAt: "2026-12-08T00:00:00.000Z",
  };
  assert.equal(productLineDefaults(product, "same_state").gstRate, "12");
  assert.equal(productLineDefaults(product, "interstate").gstRate, "12");
});
