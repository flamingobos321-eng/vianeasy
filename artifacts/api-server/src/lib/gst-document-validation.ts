import type {
  Business, BusinessInput, CustomerInput, Document, DocumentInput,
} from "@workspace/api-zod";
import { BillingError, type calculate } from "./billing-math";

const STATES = new Set("01 02 03 04 05 06 07 08 09 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 26 27 29 30 31 32 33 34 35 36 37 38 97".split(" "));
const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/;

export type BusinessGstRegistrationType = NonNullable<BusinessInput["gstRegistrationType"]>;
export type CustomerGstTreatment = NonNullable<CustomerInput["gstTreatment"]>;
export type GstDocumentClass = NonNullable<Document["documentClass"]>;

export const stateTaxLabel = (code?: string): "SGST" | "UTGST" =>
  ["04", "26", "31", "35", "38", "97"].includes(code ?? "") ? "UTGST" : "SGST";

export function resolveBusinessGstRegistrationType(
  business: Pick<Business, "gstRegistrationType" | "gstin">,
): BusinessGstRegistrationType {
  if (business.gstRegistrationType) return business.gstRegistrationType;
  return business.gstin?.trim() ? "regular" : "unregistered";
}

export function resolveCustomerGstTreatment(
  customer: Pick<CustomerInput, "gstTreatment" | "gstin">,
): CustomerGstTreatment {
  if (customer.gstTreatment) return customer.gstTreatment;
  return customer.gstin?.trim() ? "registered_regular" : "unregistered";
}

export function isRegisteredCustomer(
  customer: Pick<CustomerInput, "gstTreatment" | "gstin">,
): boolean {
  const treatment = resolveCustomerGstTreatment(customer);
  return treatment === "registered_regular" || treatment === "registered_composition";
}

export function validateBusinessGstRegistration(
  input: Pick<BusinessInput, "gstRegistrationType" | "gstin" | "stateCode">,
) {
  const reg = resolveBusinessGstRegistrationType(input);
  const gstin = input.gstin?.trim().toUpperCase() ?? "";
  if (reg === "unregistered") {
    if (gstin) throw new BillingError("Remove the GSTIN for an unregistered business, or choose Regular or Composition GST registration.");
    return;
  }
  if (!gstin || !GSTIN.test(gstin)) {
    throw new BillingError(`Enter a valid 15-character GSTIN for ${reg === "composition" ? "a Composition" : "a Regular"} GST business.`);
  }
  if (input.stateCode && gstin.slice(0, 2) !== input.stateCode) {
    throw new BillingError("GSTIN state code must match your registered state.");
  }
}

export function validateCustomerGstTreatment(
  input: Pick<CustomerInput, "gstTreatment" | "gstin" | "stateCode">,
) {
  const treatment = resolveCustomerGstTreatment(input);
  const gstin = input.gstin?.trim().toUpperCase() ?? "";
  if (treatment === "registered_regular" || treatment === "registered_composition") {
    if (!gstin || !GSTIN.test(gstin)) {
      throw new BillingError("Enter a valid 15-character GSTIN for a GST-registered customer.");
    }
    if (input.stateCode && gstin.slice(0, 2) !== input.stateCode) {
      throw new BillingError("Customer GSTIN state code must match the selected state.");
    }
    return;
  }
  if (gstin) {
    throw new BillingError("Remove the GSTIN for an unregistered customer or consumer, or choose a registered GST treatment.");
  }
}

function supplyMix(items: DocumentInput["items"]) {
  let hasTaxable = false;
  let hasExemptOrNonGst = false;
  let hasOutOfScope = false;
  for (const item of items) {
    const pref = item.taxPreference ?? "taxable";
    if (pref === "taxable") hasTaxable = true;
    else if (pref === "out_of_scope") hasOutOfScope = true;
    else hasExemptOrNonGst = true;
  }
  return { hasTaxable, hasExemptOrNonGst, hasOutOfScope };
}

export function classifyGstDocument(
  input: Pick<DocumentInput, "kind" | "taxType" | "items">,
  business: Pick<Business, "gstRegistrationType" | "gstin">,
  customer: Pick<CustomerInput, "gstTreatment" | "gstin">,
): GstDocumentClass {
  if (input.kind === "quotation") return "quotation";
  if (input.kind === "credit_note") return "credit_note";

  const reg = resolveBusinessGstRegistrationType(business);
  if (reg === "unregistered") return "commercial_invoice";
  if (reg === "composition") return "bill_of_supply";

  const mix = supplyMix(input.items);
  if (input.taxType === "no_gst") {
    if (!mix.hasTaxable && mix.hasExemptOrNonGst && !mix.hasOutOfScope) return "bill_of_supply";
    return "commercial_invoice";
  }

  if (mix.hasTaxable && !mix.hasExemptOrNonGst && !mix.hasOutOfScope) return "tax_invoice";
  if (!mix.hasTaxable && mix.hasExemptOrNonGst && !mix.hasOutOfScope) return "bill_of_supply";
  if (!mix.hasTaxable && !mix.hasExemptOrNonGst && mix.hasOutOfScope) return "commercial_invoice";
  if (mix.hasTaxable && mix.hasExemptOrNonGst && !mix.hasOutOfScope && !isRegisteredCustomer(customer)) {
    return "invoice_cum_bill_of_supply";
  }
  return "tax_invoice";
}

/** Product validation, not GST-registration verification or an IRP registration service. */
export function validateGstDocument(
  input: DocumentInput, business: Business, customer: CustomerInput, totals: ReturnType<typeof calculate>,
) {
  const pos = input.placeOfSupply || customer.stateCode || customer.gstin?.slice(0, 2) || "";
  if (pos && !STATES.has(pos)) throw new BillingError("Choose a valid place-of-supply state.");
  if (input.deliveryDifferent && (!input.deliveryName?.trim() || !input.deliveryAddress?.trim() ||
    !STATES.has(input.deliveryStateCode ?? ""))) {
    throw new BillingError("Add the delivery recipient, address and state, or use the billing address.");
  }
  for (const [i, item] of input.items.entries()) {
    if (item.hsn && !/^\d{4}(?:\d{2}){0,2}$/.test(item.hsn.trim())) {
      throw new BillingError(`Line ${i + 1}: HSN/SAC must contain 4, 6 or 8 digits.`);
    }
  }

  const reg = resolveBusinessGstRegistrationType(business);
  const buyerRegistered = isRegisteredCustomer(customer);

  if (reg === "unregistered") {
    if (input.taxType !== "no_gst") {
      throw new BillingError("Unregistered businesses cannot charge GST. Select No GST or update your GST registration in Business settings.");
    }
    return {
      ...input,
      placeOfSupply: pos,
      stateTaxLabel: stateTaxLabel(pos),
      documentClass: classifyGstDocument(input, business, customer),
    };
  }

  if (reg === "composition") {
    if (!business.gstin || !GSTIN.test(business.gstin) || business.gstin.slice(0, 2) !== business.stateCode) {
      throw new BillingError("Add a correctly formatted business GSTIN matching your registered state in Business settings.");
    }
    if (input.taxType !== "no_gst") {
      throw new BillingError("Composition scheme businesses cannot collect GST on documents. Select No GST to issue a Bill of Supply.");
    }
    if (pos && pos !== business.stateCode) {
      throw new BillingError("Composition scheme businesses cannot make inter-state outward supplies.");
    }
    if (input.kind === "invoice" && !business.address?.trim()) {
      throw new BillingError("Add your supplier address in Business settings before issuing a Bill of Supply.");
    }
    return {
      ...input,
      placeOfSupply: pos || business.stateCode,
      stateTaxLabel: stateTaxLabel(pos || business.stateCode),
      documentClass: classifyGstDocument(input, business, customer),
    };
  }

  if (input.taxType === "no_gst") {
    return {
      ...input,
      placeOfSupply: pos,
      stateTaxLabel: stateTaxLabel(pos),
      documentClass: classifyGstDocument(input, business, customer),
    };
  }

  if (!business.gstin || !GSTIN.test(business.gstin) || business.gstin.slice(0, 2) !== business.stateCode) {
    throw new BillingError("Add a correctly formatted business GSTIN matching your registered state in Business settings.");
  }
  if (!STATES.has(pos)) throw new BillingError("Choose a place of supply before saving a GST document.");
  if ((input.taxType === "same_state") !== (pos === business.stateCode)) {
    throw new BillingError("GST type does not match the business and place-of-supply states.");
  }

  if (input.kind === "invoice") {
    if (!business.address?.trim()) throw new BillingError("Add your supplier address in Business settings before issuing a GST tax invoice.");
    if (buyerRegistered) {
      if (!customer.gstin || !GSTIN.test(customer.gstin)) {
        throw new BillingError("Add a valid 15-character GSTIN for this GST-registered customer before issuing a tax invoice.");
      }
    } else if (customer.gstin) {
      throw new BillingError("Remove the GSTIN for this unregistered customer or update their GST treatment to Registered.");
    }
    if ((buyerRegistered || totals.subtotal >= 50_000) && !customer.address?.trim()) {
      throw new BillingError("Add the customer's billing address: it is needed for registered buyers and unregistered taxable supplies of ₹50,000 or more.");
    }
    if (input.hsnRequirement === "b2c_exempt" && buyerRegistered) {
      throw new BillingError("The B2C HSN exemption cannot be used for a GST-registered buyer.");
    }

    const mix = supplyMix(input.items);
    if (mix.hasOutOfScope && (mix.hasTaxable || mix.hasExemptOrNonGst)) {
      throw new BillingError("Keep out-of-scope items on a separate invoice from taxable or exempt GST items.");
    }
    if (mix.hasTaxable && mix.hasExemptOrNonGst && buyerRegistered) {
      throw new BillingError("Registered buyers require a separate Tax Invoice for taxable items and Bill of Supply for non-taxable or non-GST items.");
    }

    const digits = input.hsnRequirement === "six_digit" ? 6 : 4;
    for (const [i, item] of input.items.entries()) {
      if (input.hsnRequirement !== "b2c_exempt" && (item.hsn?.trim().length ?? 0) < digits) {
        throw new BillingError(`Line ${i + 1}: enter at least ${digits} HSN/SAC digits, or select the eligible B2C exemption when it actually applies.`);
      }
      if ((!item.kind || item.kind === "goods") && !item.unit?.trim()) {
        throw new BillingError(`Line ${i + 1}: choose the goods quantity unit/UQC.`);
      }
    }
  }

  return {
    ...input,
    placeOfSupply: pos,
    stateTaxLabel: stateTaxLabel(pos),
    documentClass: classifyGstDocument(input, business, customer),
  };
}
