import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Business, CustomerInput } from "@workspace/api-zod";
import { buildGstReturnReport, type GstReturnSource } from "./gst-return-report";

const business: Business = {
  id: "business-1",
  name: "Small Business",
  stateCode: "29",
  gstin: "29ABCDE1234F1Z5",
  gstRegistrationType: "regular",
  plan: "free",
  createdAt: "2026-01-01T00:00:00.000Z",
};

const registered: CustomerInput = {
  name: "Registered Buyer",
  gstTreatment: "registered_regular",
  gstin: "27ABCDE1234F1Z5",
  stateCode: "27",
};

const consumer: CustomerInput = {
  name: "Walk-in Buyer",
  gstTreatment: "consumer",
  stateCode: "29",
};

function source({
  id,
  number,
  date = "2026-12-08",
  customer = consumer,
  kind = "invoice",
  state = "active",
  itemPreference = "taxable",
  rate = 18,
  amount = 1000,
  taxType = "same_state",
}: {
  id: string;
  number: string;
  date?: string;
  customer?: CustomerInput;
  kind?: "invoice" | "credit_note" | "quotation";
  state?: string;
  itemPreference?: "taxable" | "non_taxable" | "non_gst_supply" | "out_of_scope";
  rate?: number;
  amount?: number;
  taxType?: "same_state" | "interstate" | "no_gst";
}): GstReturnSource {
  const tax = itemPreference === "taxable" && taxType !== "no_gst" ? amount * rate / 100 : 0;
  const sameState = taxType === "same_state";
  const item = {
    kind: "goods",
    name: `Item ${number}`,
    hsn: "9403",
    unit: "NOS",
    quantity: 1,
    rate: amount,
    gstRate: rate,
    taxPreference: itemPreference,
  };
  const data = {
    kind,
    customerId: customer.name,
    date,
    dueDate: date,
    taxType,
    inclusive: false,
    items: [item],
    subtotal: amount,
    cgst: sameState ? tax / 2 : 0,
    sgst: sameState ? tax / 2 : 0,
    igst: !sameState ? tax : 0,
    total: amount + tax,
    lineTotals: [{
      grossAmount: amount,
      discountAmount: 0,
      taxableAmount: amount,
      cgst: sameState ? tax / 2 : 0,
      sgst: sameState ? tax / 2 : 0,
      igst: !sameState ? tax : 0,
      total: amount + tax,
    }],
    _business: business,
    _customer: customer,
  };
  return {
    id,
    kind,
    date,
    number,
    state,
    totalPaise: Math.round((amount + tax) * 100),
    data: JSON.stringify(data),
  };
}

describe("Zoho-style GSTR-1 review report", () => {
  it("builds Transaction Summary, HSN, Nil, B2CS, and Documents Issued sections", () => {
    const rows = [
      source({ id: "b2b", number: "INV-0001", customer: registered }),
      source({ id: "b2cs", number: "INV-0002", taxType: "interstate" }),
      source({ id: "b2cl", number: "INV-0003", taxType: "interstate", amount: 100001 }),
      source({ id: "nil", number: "INV-0004", itemPreference: "non_taxable", rate: 0 }),
      source({ id: "nongst", number: "INV-0005", itemPreference: "non_gst_supply", rate: 0 }),
      source({ id: "cancelled", number: "INV-0006", state: "cancelled" }),
      source({ id: "quote", number: "QT-0001", kind: "quotation" }),
      source({ id: "other-month", number: "INV-0007", date: "2026-11-30" }),
    ];
    const report = buildGstReturnReport("2026-12", business, rows);

    assert.equal(report.applicable, true);
    assert.deepEqual(report.gstr1.transactionSummary.map((row) => row.key), ["b2b", "b2cl", "b2cs", "nil_exempt_non_gst"]);
    assert.equal(report.gstr1.documentsIssued.length, 5);
    assert.equal(report.gstr1.b2cs.length, 1);
    assert.equal(report.gstr1.b2cs[0].label, "29 · 18%");
    assert.equal(report.gstr1.nilSummary.length, 2);
    assert.equal(report.gstr1.hsnSummary.length, 3);
    assert.ok(report.scopeWarnings.some((warning) => warning.includes("Quotations and cancelled documents are not included")));
  });

  it("keeps issued credit notes visible as negative rows and excludes unsupported out-of-scope classifications", () => {
    const mixedOutOfScope = source({ id: "mixed-oos", number: "INV-0003", itemPreference: "out_of_scope", rate: 0 });
    const mixedSnapshot = JSON.parse(mixedOutOfScope.data) as {
      items: Record<string, unknown>[];
      lineTotals: Record<string, number>[];
      subtotal: number;
      cgst: number;
      sgst: number;
      total: number;
    };
    mixedSnapshot.items.push({
      ...mixedSnapshot.items[0],
      name: "Taxable line",
      taxPreference: "taxable",
      gstRate: 18,
      rate: 1000,
    });
    mixedSnapshot.lineTotals.push({
      grossAmount: 1000,
      discountAmount: 0,
      taxableAmount: 1000,
      cgst: 90,
      sgst: 90,
      igst: 0,
      total: 1180,
    });
    mixedSnapshot.subtotal = 2000;
    mixedSnapshot.cgst = 90;
    mixedSnapshot.sgst = 90;
    mixedSnapshot.total = 2180;
    mixedOutOfScope.totalPaise = 218000;
    mixedOutOfScope.data = JSON.stringify(mixedSnapshot);

    const rows = [
      source({ id: "invoice", number: "INV-0001", customer: registered }),
      source({ id: "credit", number: "CN-0001", customer: registered, kind: "credit_note", amount: 200 }),
      source({ id: "oos", number: "INV-0002", itemPreference: "out_of_scope", rate: 0 }),
      mixedOutOfScope,
    ];
    const report = buildGstReturnReport("2026-12", business, rows);
    const credit = report.gstr1.documentsIssued.find((row) => row.number === "CN-0001");

    assert.ok(credit);
    assert.equal(credit.total, -236);
    assert.equal(credit.classification, "b2b");
    assert.equal(report.gstr1.documentsIssued.find((row) => row.id === "oos")?.classification, "out_of_scope");
    assert.equal(report.gstr1.documentsIssued.find((row) => row.id === "mixed-oos")?.classification, "unclassified");
    assert.equal(report.gstr1.documentsIssued.length, 4);
  });

  it("does not prepare regular GSTR-1 data for composition or unregistered businesses", () => {
    const composition = { ...business, gstRegistrationType: "composition" as const };
    const unregistered = { ...business, gstRegistrationType: "unregistered" as const, gstin: "" };
    for (const nonRegular of [composition, unregistered]) {
      const report = buildGstReturnReport("2026-12", nonRegular, [
        source({ id: "invoice", number: "INV-0001", customer: registered }),
      ]);
      assert.equal(report.applicable, false);
      assert.equal(report.gstr1.transactionSummary.length, 0);
      assert.equal(report.gstr1.documentsIssued.length, 0);
      assert.ok(report.scopeWarnings.length > 0);
    }
  });
});
