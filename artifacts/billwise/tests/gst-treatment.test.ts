import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  documentClassLabel, isRegisteredCustomer, previewDocumentClass,
  resolveBusinessGstRegistrationType, resolveCustomerGstTreatment,
} from "../src/lib/gst-treatment";

describe("GST treatments and document classification", () => {
  it("resolves legacy business and customer GST types safely", () => {
    assert.equal(resolveBusinessGstRegistrationType({ gstin: "29ABCDE1234F1Z5" }), "regular");
    assert.equal(resolveBusinessGstRegistrationType({ gstin: "" }), "unregistered");
    assert.equal(resolveBusinessGstRegistrationType({ gstRegistrationType: "composition", gstin: "29ABCDE1234F1Z5" }), "composition");

    assert.equal(resolveCustomerGstTreatment({ gstin: "29ABCDE1234F1Z5" }), "registered_regular");
    assert.equal(resolveCustomerGstTreatment({ gstin: "" }), "unregistered");
    assert.equal(isRegisteredCustomer({ gstTreatment: "registered_composition", gstin: "29ABCDE1234F1Z5" }), true);
    assert.equal(isRegisteredCustomer({ gstTreatment: "consumer", gstin: "" }), false);
  });

  it("previews document class and flags invalid combinations", () => {
    const regularBiz = { gstRegistrationType: "regular" as const, gstin: "29ABCDE1234F1Z5" };
    const compBiz = { gstRegistrationType: "composition" as const, gstin: "29ABCDE1234F1Z5" };
    const regCust = { gstTreatment: "registered_regular" as const, gstin: "29ABCDE1234F1Z5" };
    const consumer = { gstTreatment: "consumer" as const, gstin: "" };

    assert.equal(previewDocumentClass({ kind: "invoice", taxType: "same_state", items: [{ taxPreference: "taxable" }], business: regularBiz, customer: regCust }).documentClass, "tax_invoice");
    assert.equal(previewDocumentClass({ kind: "invoice", taxType: "same_state", items: [{ taxPreference: "non_taxable" }], business: regularBiz, customer: regCust }).documentClass, "bill_of_supply");
    assert.equal(previewDocumentClass({ kind: "invoice", taxType: "same_state", items: [{ taxPreference: "taxable" }, { taxPreference: "non_taxable" }], business: regularBiz, customer: consumer }).documentClass, "invoice_cum_bill_of_supply");

    const mixedB2B = previewDocumentClass({ kind: "invoice", taxType: "same_state", items: [{ taxPreference: "taxable" }, { taxPreference: "non_taxable" }], business: regularBiz, customer: regCust });
    assert.match(mixedB2B.warning ?? "", /separate Tax Invoice/);

    const compDoc = previewDocumentClass({ kind: "invoice", taxType: "no_gst", items: [{ taxPreference: "taxable" }], business: compBiz, customer: consumer });
    assert.equal(compDoc.documentClass, "bill_of_supply");
    assert.equal(compDoc.warning, undefined);
  });

  it("maps documentClass to display headings and preserves legacy fallback", () => {
    assert.equal(documentClassLabel({ kind: "invoice", taxType: "same_state", documentClass: "tax_invoice" }), "Tax invoice");
    assert.equal(documentClassLabel({ kind: "invoice", taxType: "no_gst", documentClass: "bill_of_supply" }), "Bill of supply");
    assert.equal(documentClassLabel({ kind: "invoice", taxType: "same_state", documentClass: "invoice_cum_bill_of_supply" }), "Invoice-cum-bill of supply");
    assert.equal(documentClassLabel({ kind: "invoice", taxType: "no_gst", documentClass: "commercial_invoice" }), "Invoice");
    assert.equal(documentClassLabel({ kind: "invoice", taxType: "same_state" }), "Tax invoice");
  });
});
