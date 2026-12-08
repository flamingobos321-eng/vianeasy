import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
const lineItems = readFileSync(
  new URL("../src/components/editor/line-items.tsx", import.meta.url),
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
});
