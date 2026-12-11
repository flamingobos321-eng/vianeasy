import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { CreateProductBody, CreateProductResponse, type ProductInput } from "@workspace/api-zod";
import { sql } from "../db/connection";
import { createDocument, documentView, requireDocument, type BusinessRow } from "./billing-store";
import { createProTrial } from "./plan-entitlements";
import { assertProductDetailsPlan, createProduct, listProducts, setProductArchived, updateProduct } from "./product-catalog";
import { today } from "./billing-math";

const productInput: ProductInput = {
  name: "Desk assembly",
  kind: "service",
  hsn: "9987",
  unit: "hrs",
  rate: 500,
  gstRate: 18,
  taxPreference: "taxable",
  intraGstRate: 18,
  interGstRate: 12,
};

test("catalog entries are business-scoped, reusable, archivable, and independent from issued documents", async () => {
  const business = randomUUID();
  const otherBusiness = randomUUID();
  const proBusiness = randomUUID();
  const customer = randomUUID();
  const proCustomer = randomUUID();
  const businessRow = (id: string): BusinessRow => ({
    id,
    owner_id: `catalog-test-${id}`,
    data: JSON.stringify({ name: "Catalog test", address: "1 Market Road, Bengaluru", stateCode: "29", gstin: "29ABCDE1234F1Z5", plan: "free" }),
    next_invoice: 1,
    next_quotation: 1,
    created_at: new Date().toISOString(),
  });
  const proBusinessBase = businessRow(proBusiness);
  const proBusinessRow: BusinessRow = {
    ...proBusinessBase,
    data: JSON.stringify({ ...JSON.parse(proBusinessBase.data), _trial: createProTrial() }),
  };
  try {
    await sql("bw_businesses").insert([businessRow(business), businessRow(otherBusiness), proBusinessRow]);
    await sql("bw_customers").insert([
      {
        id: customer,
        business_id: business,
        name: "Catalog test customer",
        data: JSON.stringify({ name: "Catalog test customer", stateCode: "29" }),
      },
      {
        id: proCustomer,
        business_id: proBusiness,
        name: "Pro catalog test customer",
        data: JSON.stringify({ name: "Pro catalog test customer", stateCode: "29" }),
      },
    ]);

    assert.equal(CreateProductBody.safeParse({ ...productInput, hsn: "12345" }).success, false);
    assert.equal(CreateProductBody.safeParse({ ...productInput, rate: 100.001 }).success, false);
    assert.equal(CreateProductBody.safeParse({ ...productInput, gstRate: 101 }).success, false);
    assert.equal(CreateProductBody.safeParse({ ...productInput, name: "" }).success, false);
    const proDetails = {
      description: "Polished stainless steel office chair",
      specifications: [{ name: "Material", value: "Stainless steel" }, { name: "Colour", value: "Charcoal" }],
    };
    assert.equal(CreateProductBody.safeParse({ ...productInput, ...proDetails }).success, true);
    assert.equal(CreateProductBody.safeParse({ ...productInput, specifications: Array.from({ length: 9 }, (_, index) => ({ name: `Spec ${index}`, value: "Value" })) }).success, false);
    assert.throws(() => assertProductDetailsPlan(proDetails, "free"), /active Pro plan/);
    assert.doesNotThrow(() => assertProductDetailsPlan(proDetails, "pro"));

    const created = CreateProductResponse.parse(await createProduct(business, productInput));
    assert.equal(created.name, "Desk assembly");
    assert.equal(created.unit, "HRS");
    assert.equal(created.intraGstRate, 18);
    assert.equal(created.interGstRate, 12);
    assert.equal(created.taxPreference, "taxable");
    assert.equal(created.archived, false);
    assert.deepEqual((await listProducts(business)).map((item) => item.id), [created.id]);
    assert.deepEqual(await listProducts(otherBusiness), [], "another business cannot see this catalog entry");
    assert.equal((await listProducts(business, { search: "9987" })).length, 1);
    const proProduct = CreateProductResponse.parse(await createProduct(proBusiness, { ...productInput, ...proDetails }));
    assert.equal(proProduct.description, proDetails.description);
    assert.deepEqual(proProduct.specifications, proDetails.specifications);
    assert.equal((await listProducts(proBusiness, { search: "stainless steel" })).length, 1);

    const proDocument = await createDocument(proBusiness, {
      kind: "invoice",
      customerId: proCustomer,
      date: today(),
      dueDate: today(),
      taxType: "same_state",
      inclusive: false,
      items: [{
        kind: proProduct.kind,
        name: proProduct.name,
        description: proProduct.description,
        specifications: proProduct.specifications,
        hsn: proProduct.hsn,
        unit: proProduct.unit,
        quantity: 1,
        rate: proProduct.rate,
        gstRate: proProduct.gstRate,
      }],
    });
    assert.deepEqual(documentView(proDocument).items[0].specifications, proDetails.specifications);
    assert.equal(documentView(proDocument).items[0].description, proDetails.description);
    await assert.rejects(() => createDocument(business, {
      kind: "invoice",
      customerId: customer,
      date: today(),
      dueDate: today(),
      taxType: "same_state",
      inclusive: false,
      items: [{ name: "Unentitled details", description: "Pro-only text", quantity: 1, rate: 100, gstRate: 0 }],
    }), /active Pro plan/);

    const retained = await updateProduct(proBusiness, proProduct.id, productInput, { preserveProDetails: true });
    assert.equal(retained.description, proDetails.description);
    assert.deepEqual(retained.specifications, proDetails.specifications);

    const snapshot = {
      kind: created.kind,
      name: created.name,
      hsn: created.hsn,
      unit: created.unit,
      taxPreference: created.taxPreference,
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
    const edited = await updateProduct(business, created.id, {
      ...productInput, name: "Updated assembly", rate: 750,
      taxPreference: "non_taxable", intraGstRate: 7, interGstRate: 0,
    });
    assert.equal(edited.name, "Updated assembly");
    assert.equal(edited.rate, 750);
    assert.equal(edited.taxPreference, "non_taxable");
    assert.equal(edited.intraGstRate, 7);
    assert.equal(edited.interGstRate, 0);

    const savedDocument = await requireDocument(sql, business, document.id);
    assert.deepEqual(documentView(savedDocument).items, [snapshot], "catalog edits must not reprice or rename an issued document");

    const archived = await setProductArchived(business, created.id, true);
    assert.equal(archived.archived, true);
    assert.deepEqual(await listProducts(business), []);
    assert.equal((await listProducts(business, { includeArchived: true, search: "updated assembly" }))[0]?.id, created.id);
    const restored = await setProductArchived(business, created.id, false);
    assert.equal(restored.archived, false);
    assert.deepEqual((await listProducts(business)).map((item) => item.id), [created.id]);

    const legacyId = randomUUID();
    const now = new Date().toISOString();
    await sql("bw_products").insert({
      id: legacyId,
      business_id: business,
      name: "Legacy catalog item",
      data: JSON.stringify({ kind: "goods", hsn: "9403", unit: "nos", rate: 100, gstRate: 12 }),
      archived_at: null,
      created_at: now,
      updated_at: now,
    });
    const legacy = (await listProducts(business)).find((item) => item.id === legacyId);
    assert.equal(legacy?.taxPreference, "taxable", "old catalog rows default to taxable");
    assert.equal(legacy?.intraGstRate, 12, "old GST rate remains the intra-state default");
    assert.equal(legacy?.interGstRate, 12, "old GST rate remains the interstate default");
  } finally {
    await sql("bw_products").whereIn("business_id", [business, otherBusiness, proBusiness]).delete();
    await sql("bw_activity").whereIn("business_id", [business, otherBusiness, proBusiness]).delete();
    await sql("bw_payments").whereIn("business_id", [business, otherBusiness, proBusiness]).delete();
    await sql("bw_documents").whereIn("business_id", [business, otherBusiness, proBusiness]).delete();
    await sql("bw_customers").whereIn("business_id", [business, otherBusiness, proBusiness]).delete();
    await sql("bw_businesses").whereIn("id", [business, otherBusiness, proBusiness]).delete();
    await sql.destroy();
  }
});
