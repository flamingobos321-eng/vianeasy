import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { CreateDocumentBody, GetDocumentResponse, type Business, type CustomerInput, type DocumentInput } from "@workspace/api-zod";
import { calculate, paise, today } from "./billing-math";
import {
  validateGstDocument, stateTaxLabel, validateBusinessGstRegistration, validateCustomerGstTreatment,
} from "./gst-document-validation";
import { createDocument, documentView, unpack } from "./billing-store";
import { sql } from "../db/connection";

const input: DocumentInput = {
  kind: "invoice", customerId: "test", date: today(), dueDate: today(), taxType: "same_state", inclusive: false,
  placeOfSupply: "29", hsnRequirement: "four_digit", items: [{ kind: "goods", name: "Product", hsn: "9403", unit: "NOS", quantity: 2, rate: 1000, gstRate: 18, discountPercent: 10 }],
};
const b: Business = { id: "test", name: "GST test supplier", address: "Test supplier address", gstin: "29ABCDE1234F1Z5", stateCode: "29", plan: "free", createdAt: new Date().toISOString() };
const c: CustomerInput = { name: "Registered buyer", gstin: "29ABCDE1234F1Z5", stateCode: "29", address: "Buyer billing address" };
const validate = (i = input, business = b, customer = c) => validateGstDocument(i, business, customer, calculate(i));

test("discounts, taxable freight and inclusive discounts have exact component totals", () => {
  const result = calculate({ ...input, items: [...input.items, { kind: "charge", name: "Freight", hsn: "996511", quantity: 1, rate: 100, gstRate: 18 }] });
  assert.equal(result.subtotal, 1900); assert.equal(result.cgst, 171); assert.equal(result.sgst, 171);
  assert.equal(result.total, 2242); assert.equal(result.discountTotal, 200);
  assert.deepEqual(result.lineTotals[0], { grossAmount: 2000, discountAmount: 200, taxableAmount: 1800, cgst: 162, sgst: 162, igst: 0, total: 2124 });
  const inc = calculate({ ...input, inclusive: true, items: [{ name: "Inclusive service", quantity: 1, rate: 1180, gstRate: 18, discountPercent: 10 }] });
  assert.equal(inc.subtotal, 900); assert.equal(inc.total, 1062); assert.equal(inc.cgst, 81); assert.equal(inc.sgst, 81);
  const reverse = calculate({ ...input, reverseCharge: true });
  assert.equal(reverse.total, 1800); assert.equal(reverse.cgst + reverse.sgst, 324);
  assert.equal(reverse.lineTotals[0].total, 1800);
  assert.throws(() => calculate({ ...input, reverseCharge: true, inclusive: true }), /exclusive/);
  assert.throws(() => calculate({ ...input, reverseCharge: true, taxType: "no_gst" }), /GST tax type/);
  assert.equal(CreateDocumentBody.safeParse({ ...input, items: [{ ...input.items[0], discountPercent: 101 }] }).success, false);
});
test("mixed-rate rounding always reconciles lines, taxes and payable totals", () => {
  for (let n = 1; n <= 120; n++) {
    const d: DocumentInput = { ...input, taxType: n % 3 === 0 ? "interstate" : "same_state", inclusive: n % 2 === 0, reverseCharge: n % 5 === 0 && n % 2 !== 0, items: [
      { ...input.items[0], quantity: n / 7, rate: n / 13, gstRate: 5, discountPercent: n % 101 },
      { ...input.items[0], quantity: 1, rate: 11.11, gstRate: 18, discountPercent: 0 },
    ] };
    const t = calculate(d);
    assert.equal(t.lineTotals.reduce((s, l) => s + paise(l.total), 0), paise(t.total));
    assert.equal(paise(t.subtotal) + (d.reverseCharge ? 0 : paise(t.cgst) + paise(t.sgst) + paise(t.igst)), paise(t.total));
  }
});
test("applicable GST party, address, HSN, unit and place-of-supply validation", () => {
  assert.equal(validate().placeOfSupply, "29");
  assert.throws(() => validate(input, { ...b, address: "" }), /supplier address/);
  assert.throws(() => validate(input, b, { ...c, address: "" }), /billing address/);
  assert.throws(() => validate({ ...input, hsnRequirement: "b2c_exempt" }), /B2C/);
  assert.throws(() => validate({ ...input, hsnRequirement: "six_digit" }), /6 HSN/);
  assert.throws(() => validate({ ...input, items: [{ ...input.items[0], unit: "" }] }), /unit/);
  assert.throws(() => validate({ ...input, deliveryDifferent: true }), /delivery recipient/);
  const unregistered: CustomerInput = { name: "Unregistered buyer", stateCode: "29" };
  assert.doesNotThrow(() => validate({ ...input, hsnRequirement: "b2c_exempt", items: [{ ...input.items[0], hsn: "" }] }, b, unregistered));
  assert.throws(() => validate({ ...input, items: [{ ...input.items[0], quantity: 100, discountPercent: 0 }] }, b, unregistered), /billing address/);
  assert.equal(validate({ ...input, placeOfSupply: "27", taxType: "interstate" }).placeOfSupply, "27");
  assert.throws(() => validate({ ...input, placeOfSupply: "27" }), /states/);
  assert.doesNotThrow(() => validate({ ...input, kind: "quotation", items: [{ ...input.items[0], hsn: "", unit: "" }] }, { ...b, address: "" }, unregistered));
  assert.doesNotThrow(() => validate({ ...input, taxType: "no_gst" }, { ...b, gstin: "", address: "" }, unregistered));
  assert.equal(stateTaxLabel("04"), "UTGST"); assert.equal(stateTaxLabel("29"), "SGST");
});
test("business GST registration, customer GST treatment, and document classification rules", () => {
  // Business registration validation
  assert.throws(() => validateBusinessGstRegistration({ gstRegistrationType: "regular", gstin: "", stateCode: "29" }), /15-character GSTIN/);
  assert.throws(() => validateBusinessGstRegistration({ gstRegistrationType: "composition", gstin: "27ABCDE1234F1Z5", stateCode: "29" }), /registered state/);
  assert.throws(() => validateBusinessGstRegistration({ gstRegistrationType: "unregistered", gstin: "29ABCDE1234F1Z5", stateCode: "29" }), /Remove the GSTIN/);
  assert.doesNotThrow(() => validateBusinessGstRegistration({ gstRegistrationType: "unregistered", gstin: "", stateCode: "29" }));

  // Customer GST treatment validation
  assert.throws(() => validateCustomerGstTreatment({ gstTreatment: "registered_regular", gstin: "", stateCode: "29" }), /15-character GSTIN/);
  assert.throws(() => validateCustomerGstTreatment({ gstTreatment: "registered_composition", gstin: "", stateCode: "29" }), /15-character GSTIN/);
  assert.throws(() => validateCustomerGstTreatment({ gstTreatment: "consumer", gstin: "29ABCDE1234F1Z5", stateCode: "29" }), /Remove the GSTIN/);
  assert.doesNotThrow(() => validateCustomerGstTreatment({ gstTreatment: "registered_composition", gstin: "29ABCDE1234F1Z5", stateCode: "29" }));

  const compBuyer: CustomerInput = { name: "Composition buyer", gstTreatment: "registered_composition", gstin: "29ABCDE1234F1Z5", stateCode: "29", address: "Bengaluru" };
  const consumer: CustomerInput = { name: "Walk-in consumer", gstTreatment: "consumer", stateCode: "29" };
  const exemptLine = { ...input.items[0], taxPreference: "non_taxable" as const, gstRate: 0 };
  const nonGstLine = { ...input.items[0], taxPreference: "non_gst_supply" as const, gstRate: 0 };
  const outOfScopeLine = { ...input.items[0], taxPreference: "out_of_scope" as const, gstRate: 0 };

  // Regular supplier: taxable -> Tax Invoice (including to registered composition buyer)
  assert.equal(validate(input, b, compBuyer).documentClass, "tax_invoice");
  assert.throws(() => validate({ ...input, hsnRequirement: "b2c_exempt" }, b, compBuyer), /B2C/);

  // Regular supplier: exempt/non-GST only -> Bill of Supply
  assert.equal(validate({ ...input, items: [exemptLine] }, b, c).documentClass, "bill_of_supply");
  assert.equal(validate({ ...input, items: [nonGstLine] }, b, consumer).documentClass, "bill_of_supply");

  // Regular supplier: mixed taxable + exempt -> Invoice-cum-Bill of Supply for unregistered/consumer, rejected for registered
  assert.equal(validate({ ...input, items: [input.items[0], exemptLine] }, b, consumer).documentClass, "invoice_cum_bill_of_supply");
  assert.throws(() => validate({ ...input, items: [input.items[0], exemptLine] }, b, c), /separate Tax Invoice/);
  assert.throws(() => validate({ ...input, items: [input.items[0], exemptLine] }, b, compBuyer), /separate Tax Invoice/);

  // Regular supplier: out-of-scope only -> commercial_invoice; mixed with taxable/exempt -> rejected
  assert.equal(validate({ ...input, items: [outOfScopeLine] }, b, consumer).documentClass, "commercial_invoice");
  assert.throws(() => validate({ ...input, items: [input.items[0], outOfScopeLine] }, b, consumer), /out-of-scope/);

  // Composition supplier: Bill of Supply with no_gst, intra-state only
  const compBiz: Business = { ...b, gstRegistrationType: "composition" };
  assert.equal(validate({ ...input, taxType: "no_gst", placeOfSupply: "29" }, compBiz, consumer).documentClass, "bill_of_supply");
  assert.throws(() => validate({ ...input, taxType: "same_state", placeOfSupply: "29" }, compBiz, consumer), /Composition scheme/);
  assert.throws(() => validate({ ...input, taxType: "no_gst", placeOfSupply: "27" }, compBiz, consumer), /inter-state/);

  // Unregistered supplier: commercial_invoice with no_gst only
  const unregBiz: Business = { ...b, gstRegistrationType: "unregistered", gstin: "" };
  assert.equal(validate({ ...input, taxType: "no_gst" }, unregBiz, consumer).documentClass, "commercial_invoice");
  assert.throws(() => validate({ ...input, taxType: "same_state" }, unregBiz, consumer), /Unregistered businesses/);
});
test("new GST details persist, snapshots stay independent and legacy totals are not recalculated", async () => {
  const id = randomUUID(), customerId = randomUUID();
  try {
    await sql("bw_businesses").insert({ id, owner_id: `gst-test-${id}`, data: JSON.stringify({ ...b, plan: "free" }), next_invoice: 1, next_quotation: 1, created_at: b.createdAt });
    await sql("bw_customers").insert({ id: customerId, business_id: id, name: c.name, data: JSON.stringify(c) });
    const details: DocumentInput = { ...input, customerId, paymentTerms: "Advance 20%", deliveryTerms: "Delivery in 5 days", authorisedSignatory: "Test Signatory", signatoryDesignation: "Manager",
      deliveryDifferent: true, deliveryName: "Warehouse", deliveryAddress: "Separate delivery site", deliveryStateCode: "29",
    };
    const row = await createDocument(id, details);
    const saved = GetDocumentResponse.parse(documentView(row));
    assert.equal(saved.paymentTerms, details.paymentTerms); assert.equal(saved.deliveryAddress, details.deliveryAddress);
    assert.equal(saved.authorisedSignatory, "Test Signatory"); assert.equal(saved.items[0].discountPercent, 10);
    assert.equal(saved.lineTotals![0].taxableAmount, 1800); assert.equal(saved.stateTaxLabel, "SGST");
    const quote = await createDocument(id, { ...details, kind: "quotation", reverseCharge: true });
    assert.equal(documentView(quote).total, 1800);
    // Copy/conversion uses this same request parser; computed fields cannot be injected.
    const copied = CreateDocumentBody.parse({ ...unpack<object>(quote.data), kind: "invoice" });
    assert.equal(copied.reverseCharge, true); assert.equal(copied.deliveryTerms, details.deliveryTerms);
    assert.equal("lineTotals" in copied, false);
    const invoice = await createDocument(id, copied);
    assert.equal(documentView(invoice).total, 1800);
    await sql("bw_customers").where("id", customerId).update({ data: JSON.stringify({ ...c, address: "Changed later" }) });
    const unchanged = await sql("bw_documents").where("id", row.id).first();
    assert.equal(unpack<{ _customer: CustomerInput }>(unchanged.data)._customer.address, c.address);
    const legacyData = { ...unpack<Record<string, unknown>>(row.data), subtotal: 100.01, cgst: 9, sgst: 9, igst: 0 };
    delete (legacyData as Record<string, unknown>).calculationVersion;
    delete (legacyData as Record<string, unknown>).lineTotals;
    const legacy = GetDocumentResponse.parse(documentView({ ...row, data: JSON.stringify(legacyData), total_paise: 11801 }));
    assert.equal(legacy.total, 118.01); assert.equal(legacy.subtotal, 100.01); assert.equal(legacy.lineTotals, undefined);
  } finally {
    await sql("bw_activity").where("business_id", id).delete();
    await sql("bw_documents").where("business_id", id).delete();
    await sql("bw_customers").where("business_id", id).delete();
    await sql("bw_businesses").where("id", id).delete();
    await sql.destroy();
  }
});
