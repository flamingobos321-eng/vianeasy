import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { CreateWorkspaceBody, UpdateWorkspaceBody, type BusinessInput } from "@workspace/api-zod";
import { sql } from "../db/connection";
import { businessView, createDocument, unpack, type BusinessRow } from "./billing-store";
import { today } from "./billing-math";

const bank = {
  bankAccountHolder: "Example Company", bankName: "Example Bank",
  bankAccountNumber: "000012345678", bankIfsc: "TEST0123456", bankBranch: "Example Branch",
};
after(async () => { await sql.destroy(); });

test("workspace validation accepts optional bank details, clearing and leading zeroes", () => {
  const input = { name: "Example Company", stateCode: "29", ...bank };
  assert.equal(CreateWorkspaceBody.parse(input).bankAccountNumber, "000012345678");
  assert.equal(UpdateWorkspaceBody.parse({ ...input, bankIfsc: "", bankAccountNumber: "" }).bankIfsc, "");
  assert.equal(UpdateWorkspaceBody.parse({ name: "Example Company", stateCode: "29" }).bankName, undefined);
  assert.equal(UpdateWorkspaceBody.safeParse({ ...input, bankIfsc: "INVALID" }).success, false);
  assert.equal(UpdateWorkspaceBody.safeParse({ ...input, bankAccountNumber: "<script>" }).success, false);
});

test("bank details persist in invoice and quotation snapshots without rewriting issued documents", async () => {
  const id = randomUUID(), customerId = randomUUID();
  const data = { name: "Bank snapshot test", stateCode: "29", plan: "free", ...bank };
  const row: BusinessRow = {
    id, owner_id: `bank-test-${id}`, data: JSON.stringify(data),
    next_invoice: 1, next_quotation: 1, created_at: new Date().toISOString(),
  };
  try {
    await sql("bw_businesses").insert(row);
    await sql("bw_customers").insert({ id: customerId, business_id: id, name: "Bank test customer", data: JSON.stringify({ name: "Bank test customer" }) });
    const ids: string[] = [];
    for (const kind of ["invoice", "quotation"] as const) {
      const doc = await createDocument(id, {
        kind, customerId, date: today(), dueDate: today(), taxType: "no_gst", inclusive: false,
        items: [{ name: "Example item", quantity: 1, rate: 100, gstRate: 0 }],
      });
      ids.push(doc.id);
    }
    await sql("bw_businesses").where({ id }).update({ data: JSON.stringify({ ...data, bankName: "Replacement Bank", bankAccountNumber: "" }) });
    for (const documentId of ids) {
      const saved = await sql("bw_documents").where({ id: documentId }).first();
      const snapshot = unpack<{ _business: BusinessInput }>(saved.data)._business;
      for (const key of Object.keys(bank) as (keyof typeof bank)[]) assert.equal(snapshot[key], bank[key]);
    }
    assert.equal(businessView({ ...row, data: JSON.stringify({ name: "Legacy business", stateCode: "29", plan: "free" }) }).bankName, undefined);
  } finally {
    await sql("bw_payments").where("business_id", id).delete();
    await sql("bw_documents").where("business_id", id).delete();
    await sql("bw_activity").where("business_id", id).delete();
    await sql("bw_customers").where("business_id", id).delete();
    await sql("bw_businesses").where({ id }).delete();
  }
});

test("the actual printable bank component renders supplied fields and hides empty legacy details", async () => {
  const frontend = fileURLToPath(new URL("../../../billwise/", import.meta.url));
  const result = await build({
    stdin: {
      contents: `import { createElement } from "react";
        import { renderToStaticMarkup } from "react-dom/server";
        import { CompanyBankDetails } from "./src/components/company-bank-details";
        export const renderBank = (business) => renderToStaticMarkup(createElement(CompanyBankDetails, { business }));`,
      resolveDir: frontend, loader: "tsx",
    },
    bundle: true, platform: "node", format: "cjs", write: false, jsx: "automatic",
  });
  const module = { exports: {} as { renderBank: (business: object) => string } };
  new Function("require", "module", "exports", result.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
  const render = module.exports.renderBank;
  const html = render(bank);
  for (const value of Object.values(bank)) assert.ok(html.includes(value));
  assert.ok(html.includes("break-inside-avoid"));
  assert.equal(render({}), "");
  assert.equal(render({ bankName: "   " }), "");
  assert.ok(render({ bankName: "<b>Example</b>" }).includes("&lt;b&gt;Example&lt;/b&gt;"));
});
