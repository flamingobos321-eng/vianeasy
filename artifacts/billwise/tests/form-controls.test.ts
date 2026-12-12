import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
const lineItems = readFileSync(
  new URL("../src/components/editor/line-items.tsx", import.meta.url),
  "utf8",
);
const gstPresets = readFileSync(
  new URL("../src/lib/gst-presets.ts", import.meta.url),
  "utf8",
);
const documentItems = readFileSync(
  new URL("../src/components/document-items.tsx", import.meta.url),
  "utf8",
);
const productDialog = readFileSync(
  new URL("../src/components/product-dialog.tsx", import.meta.url),
  "utf8",
);

describe("numeric form controls", () => {
  it("hides native number steppers while keeping numeric inputs", () => {
    assert.match(lineItems, /type="number"/);
    assert.match(css, /input\[type=['"]number['"]\]\s*\{[^}]*appearance:\s*textfield/s);
    assert.match(css, /input\[type=['"]number['"]\]\s*\{[^}]*-moz-appearance:\s*textfield/s);
    assert.match(css, /input\[type=['"]number['"]\]::-webkit-inner-spin-button/);
    assert.match(css, /input\[type=['"]number['"]\]::-webkit-outer-spin-button/);
    assert.match(css, /-webkit-appearance:\s*none/);
  });

  it("shows explicit GST preset choices beside the editable rate", () => {
    assert.match(lineItems, /data-testid=\{`input-item-gst-\$\{i\}`\}/);
    assert.match(lineItems, /inputMode="decimal"/);
    assert.match(lineItems, /data-testid=\{`select-standard-gst-rate-\$\{i\}`\}/);
    assert.match(gstPresets, /GST_PRESETS\s*=\s*\["0", "0\.25", "3", "5", "12", "18", "28", "40"\]/);
    assert.match(lineItems, /GST_PRESETS\.map/);
    assert.match(productDialog, /@\/lib\/gst-presets/);
    assert.doesNotMatch(productDialog, /@\/components\/editor\/line-items/);
    assert.doesNotMatch(lineItems, /list="gst-rate-list"/);
    assert.doesNotMatch(lineItems, /datalist id="gst-rate-list"/);
  });

  it("exposes Pro product descriptions and specifications in document lines", () => {
    assert.match(productDialog, /data-testid="input-product-description"/);
    assert.match(productDialog, /data-testid="button-add-product-specification"/);
    assert.match(productDialog, /role="group" aria-labelledby="product-specifications-label"/);
    assert.doesNotMatch(productDialog, /<FormLabel>Specifications<\/FormLabel>/);
    assert.match(lineItems, /data-testid=\{`input-item-description-\$\{i\}`\}/);
    assert.match(lineItems, /data-testid=\{`input-item-specification-name-/);
    assert.match(documentItems, /it\.description/);
    assert.match(documentItems, /it\.specifications/);
  });
});
