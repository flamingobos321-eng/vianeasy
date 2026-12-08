import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { CreateProductBody, CreateProductResponse, type ProductInput } from "@workspace/api-zod";
import { sql } from "../db/connection";
import { createDocument, documentView, requireDocument, type BusinessRow } from "./billing-store";
import { createProduct, listProducts, setProductArchived, updateProduct } from "./product-catalog";
import { today } from "./billing-math";

const productInput: ProductInput = {
  name: "Desk assembly",
  kind: "service",
  hsn: "9987",
  unit: "hrs",
  rate: 500,
  gstRate: 18,
};

test("catalog entries are business-scoped, reusable, archivable, and independent from issued documents", async () => {
  const business = randomUUID();
  const otherBusiness = randomUUID();
  const customer = randomUUID();
  const businessRow = (id: string): BusinessRow => ({
    id,
    owner_id: `catalog-test-${id}`,
    data: JSON.stringify({ name: "Catalog test", address: "1 Market Road, Bengaluru", stateCode: "29", gstin: "29ABCDE1234F1Z5", plan: "free" }),
    next_invoice: 1,
    next_quotation: 1,
    created_at: new Date().toISOString(),
  });
  try {
    await sql("bw_businesses").insert([businessRow(business), businessRow(otherBusiness)]);
    await sql("bw_customers").insert({
      id: customer,
      business_id: business,
      name: "Catalog test customer",
      data: JSON.stringify({ name: "Catalog test customer", stateCode: "29" }),
    });

    assert.equal(CreateProductBody.safeParse({ ...productInput, hsn: "12345" }).success, false);
    assert.equal(CreateProductBody.safeParse({ ...productInput, rate: 100.001 }).success, false);
    assert.equal(CreateProductBody.safeParse({ ...productInput, gstRate: 101 }).success, false);
    assert.equal(CreateProductBody.safeParse({ ...productInput, name: "" }).success, false);

    const created = CreateProductResponse.parse(await createProduct(business, productInput));
    assert.equal(created.name, "Desk assembly");
    assert.equal(created.unit, "HRS");
    assert.equal(created.archived, false);
    assert.deepEqual((await listProducts(business)).map((item) => item.id), [created.id]);
    assert.deepEqual(await listProducts(otherBusiness), [], "another business cannot see this catalog entry");
    assert.equal((await listProducts(business, { search: "9987" })).length, 1);

    const snapshot = {
      kind: created.kind,
      name: created.name,
      hsn: created.hsn,
      unit: created.unit,
      quantity: 2,
      rate: created.rate,
      gstRate: created.gstRate,
    };
    const document = await createDocument(business, {
      kind: "invoice",
      customerId: customer,
      date: today(),
      dueDate: today(),
      taxType: "same_state",
      inclusive: false,
      items: [snapshot],
    });

    await assert.rejects(() => updateProduct(otherBusiness, created.id, productInput), /not found/);
    const edited = await updateProduct(business, created.id, { ...productInput, name: "Updated assembly", rate: 750 });
    assert.equal(edited.name, "Updated assembly");
    assert.equal(edited.rate, 750);

    const savedDocument = await requireDocument(sql, business, document.id);
    assert.deepEqual(documentView(savedDocument).items, [snapshot], "catalog edits must not reprice or rename an issued document");

    const archived = await setProductArchived(business, created.id, true);
    assert.equal(archived.archived, true);
    assert.deepEqual(await listProducts(business), []);
    assert.equal((await listProducts(business, { includeArchived: true, search: "updated assembly" }))[0]?.id, created.id);
    const restored = await setProductArchived(business, created.id, false);
    assert.equal(restored.archived, false);
    assert.deepEqual((await listProducts(business)).map((item) => item.id), [created.id]);
  } finally {
    await sql("bw_products").whereIn("business_id", [business, otherBusiness]).delete();
    await sql("bw_activity").whereIn("business_id", [business, otherBusiness]).delete();
    await sql("bw_payments").whereIn("business_id", [business, otherBusiness]).delete();
    await sql("bw_documents").whereIn("business_id", [business, otherBusiness]).delete();
    await sql("bw_customers").whereIn("business_id", [business, otherBusiness]).delete();
    await sql("bw_businesses").whereIn("id", [business, otherBusiness]).delete();
    await sql.destroy();
  }
});
