import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { ListDemoDocumentsResponse, ListDemoCustomersResponse } from "@workspace/api-zod";
import { demoData } from "../routes/demo";

test("public demo has fictional billing addresses and consistent invoice and quotation totals", () => {
  const { docs, customers } = demoData();
  assert.doesNotThrow(() => ListDemoDocumentsResponse.parse(docs));
  assert.doesNotThrow(() => ListDemoCustomersResponse.parse(customers));
  assert.ok(docs.some((d) => d.kind === "quotation"));
  assert.ok(docs.some((d) => d.kind === "credit_note"));
  assert.ok(docs.some((d) => d.taxType === "interstate" && d.igst > 0 && d.cgst === 0));
  for (const doc of docs) {
    const customer = customers.find((c) => c.id === doc.customerId);
    assert.ok(customer);
    assert.ok(customer?.address?.includes("Example"));
    assert.ok(doc.notes?.includes("not valid for payments"));
    assert.equal(doc.token, "");
    assert.equal(Math.round(doc.payments.reduce((sum, p) => sum + p.amount, 0) * 100), Math.round(doc.paid * 100));
    assert.equal(
      doc.balance,
      doc.kind === "invoice" ? Math.round((doc.total - doc.paid - (doc.credited ?? 0)) * 100) / 100 : 0,
    );
    assert.equal(doc.taxType === "same_state", customer.stateCode === "29");
  }
});

test("actual demo invoice and quotation sheets include logo, both addresses and fictional bank details", async () => {
  const frontend = fileURLToPath(new URL("../../../billwise/", import.meta.url));
  const result = await build({
    stdin: {
      contents: `import { createElement } from "react";
        import { renderToStaticMarkup } from "react-dom/server";
        import { DocumentPaper } from "./src/components/document-paper";
        import { demoBusiness } from "./src/lib/demo-business";
        export const renderDemo = (doc, customer) => renderToStaticMarkup(createElement(DocumentPaper, { doc, customer, business: demoBusiness }));`,
      resolveDir: frontend, loader: "tsx",
    },
    bundle: true, platform: "node", format: "cjs", write: false, jsx: "automatic",
    outdir: "/tmp/demo-render-tests",
    tsconfig: `${frontend}tsconfig.json`,
    define: { "import.meta.env.BASE_URL": JSON.stringify("/") },
  });
  const module = { exports: {} as { renderDemo: (doc: object, customer: object) => string } };
  new Function("require", "module", "exports", result.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
  const { docs, customers } = demoData();
  for (const kind of ["invoice", "quotation"]) {
    const doc = docs.find((d) => d.kind === kind)!;
    const customer = customers.find((c) => c.id === doc.customerId)!;
    const html = module.exports.renderDemo(doc, customer);
    for (const text of ["/wordmark.png", "Example Traders", "12 Example Business Park", customer.name, customer.address!.split("\n")[0], "Company bank details", "DEMO-NOT-A-REAL-ACCOUNT", "DEMO0000000"]) {
      assert.ok(html.includes(text), `${kind}: missing ${text}`);
    }
    assert.ok(!html.includes("upi://"), "fictional demo must never offer real payment links");
  }
});
