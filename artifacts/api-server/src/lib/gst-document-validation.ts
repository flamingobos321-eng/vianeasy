import type { Business, CustomerInput, DocumentInput } from "@workspace/api-zod";
import { BillingError, type calculate } from "./billing-math";

const STATES = new Set("01 02 03 04 05 06 07 08 09 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 26 27 29 30 31 32 33 34 35 36 37 38 97".split(" "));
const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/;
export const stateTaxLabel = (code?: string): "SGST" | "UTGST" =>
  ["04", "26", "31", "35", "38", "97"].includes(code ?? "") ? "UTGST" : "SGST";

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
  if (input.taxType === "no_gst") return { ...input, placeOfSupply: pos, stateTaxLabel: stateTaxLabel(pos) };
  if (!business.gstin || !GSTIN.test(business.gstin) || business.gstin.slice(0, 2) !== business.stateCode) {
    throw new BillingError("Add a correctly formatted business GSTIN matching your registered state in Business settings.");
  }
  if (!STATES.has(pos)) throw new BillingError("Choose a place of supply before saving a GST document.");
  if ((input.taxType === "same_state") !== (pos === business.stateCode)) {
    throw new BillingError("GST type does not match the business and place-of-supply states.");
  }
  if (input.kind === "invoice") {
    if (!business.address?.trim()) throw new BillingError("Add your supplier address in Business settings before issuing a GST tax invoice.");
    if (customer.gstin && !GSTIN.test(customer.gstin)) throw new BillingError("Correct the customer's GSTIN before issuing a tax invoice.");
    if ((customer.gstin || totals.subtotal >= 50_000) && !customer.address?.trim()) {
      throw new BillingError("Add the customer's billing address: it is needed for registered buyers and unregistered taxable supplies of ₹50,000 or more.");
    }
    if (input.hsnRequirement === "b2c_exempt" && customer.gstin) {
      throw new BillingError("The B2C HSN exemption cannot be used for a GST-registered buyer.");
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
  return { ...input, placeOfSupply: pos, stateTaxLabel: stateTaxLabel(pos) };
}
