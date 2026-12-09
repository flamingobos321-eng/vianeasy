import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "esbuild";
import { createRequire } from "node:module";

test("subscription invoice print view uses saved values, escapes buyer data and shows the correct tax heads", async () => {
  const output = await build({
    stdin: { contents: 'export { SubscriptionInvoicePaper } from "./src/components/subscription-invoice-paper";', resolveDir: new URL("..", import.meta.url).pathname, loader: "tsx" },
    bundle: true, write: false, platform: "node", format: "cjs", jsx: "automatic",
    define: { "import.meta.env.BASE_URL": '"/"' },
    alias: { "@": new URL("../src", import.meta.url).pathname },
  });
  const module = { exports: {} as { SubscriptionInvoicePaper: (props: { invoice: unknown }) => ReturnType<typeof createElement> } };
  new Function("require", "module", "exports", output.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
  const { SubscriptionInvoicePaper } = module.exports;
  const invoice = {
    id: "snapshot", number: "VE2627-000001", issuedOn: "2026-12-07", cadence: "monthly",
    seller: { name: "Saved seller", address: "Saved address", stateCode: "27", gstin: "27ABDFV3473G1ZZ" },
    buyer: { name: "<script>buyer</script>", address: "Saved buyer address", stateCode: "27", gstin: null },
    basePaise: 9900, cgstPaise: 891, sgstPaise: 891, igstPaise: 0, totalPaise: 11682,
    sac: "998315", rateBasisPoints: 1800, placeOfSupplyStateCode: "27", currency: "INR",
    serviceStart: "2026-12-07T11:00:00Z", serviceEnd: "2027-01-07T11:00:00Z", paymentId: "pay_snapshot",
    paymentCapturedAt: "2026-12-07T11:00:00Z", policyVersion: "2026-12-07", reverseCharge: false,
  };
  const local = renderToStaticMarkup(createElement(SubscriptionInvoicePaper, { invoice }));
  assert.match(local, /Tax invoice &amp; payment receipt/);
  assert.match(local, /CGST 9%/);
  assert.match(local, /SGST 9%/);
  assert.doesNotMatch(local, /IGST 18%|<script>/);
  assert.match(local, /&lt;script&gt;buyer&lt;\/script&gt;/);
  assert.match(local, /116\.82/);
  assert.match(local, /Razorpay payment: pay_snapshot/);
  const cashfree = renderToStaticMarkup(createElement(SubscriptionInvoicePaper, { invoice: {
    ...invoice, paymentProvider: "cashfree", paymentId: "1453995084705707520",
  } }));
  assert.match(cashfree, /Cashfree payment: 1453995084705707520/);
  assert.doesNotMatch(cashfree, /Razorpay payment/);
  const interstate = renderToStaticMarkup(createElement(SubscriptionInvoicePaper, { invoice: {
    ...invoice, placeOfSupplyStateCode: "29", buyer: { ...invoice.buyer, stateCode: "29" },
    cgstPaise: 0, sgstPaise: 0, igstPaise: 1782,
  } }));
  assert.match(interstate, /IGST 18%/);
  assert.doesNotMatch(interstate, /CGST 9%|SGST 9%/);
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.match(app, /subscriptionInvoice: protectedPage\(SubscriptionInvoicePage\)/);
  assert.match(app, /path="\/plans\/invoices\/:id"/);
});
