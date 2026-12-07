import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { calculate, today } from "./billing-math";
import type { DocumentInput } from "@workspace/api-zod";

test("browser preview and authoritative server figures agree for every pricing mode", async () => {
  // Bundle the real frontend helper without its Vite-only environment constant.
  // This avoids a second test implementation concealing drift between the two calculators.
  const result = await build({
    entryPoints: [fileURLToPath(new URL("../../../billwise/src/lib/format.ts", import.meta.url))],
    bundle: true, platform: "node", format: "esm", write: false,
    define: { "import.meta.env.BASE_URL": JSON.stringify("/") },
  });
  const module = await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`) as {
    previewTotals: (items: DocumentInput["items"], tax: string, inclusive: boolean, reverse: boolean) => Record<string, number>;
  };
  for (const taxType of ["same_state", "interstate", "no_gst"] as const) {
    for (const inclusive of [false, true]) {
      for (const reverseCharge of [false, true]) {
        if (reverseCharge && (inclusive || taxType === "no_gst")) continue;
        for (let n = 1; n <= 30; n++) {
          const input: DocumentInput = {
            kind: "invoice", customerId: "test", date: today(), dueDate: today(), taxType, inclusive, reverseCharge,
            items: [
              { name: "Fractional goods", quantity: n / 7, rate: n / 13, gstRate: n % 2 ? 0.25 : 40, discountPercent: n / 3 },
              { name: "Freight", kind: "charge", quantity: 1, rate: 111.11, gstRate: 18, discountPercent: 10 },
            ],
          };
          const server = calculate(input);
          const preview = module.previewTotals(input.items, taxType, inclusive, reverseCharge);
          for (const k of ["subtotal", "cgst", "sgst", "igst", "total", "discountTotal"] as const) {
            assert.equal(preview[k], server[k], `${taxType}/${inclusive}/${reverseCharge} ${k}`);
          }
        }
      }
    }
  }
});
