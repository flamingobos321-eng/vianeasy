import type {
  Business, BusinessInputGstRegistrationType, CustomerInput, CustomerInputGstTreatment,
  Document, DocumentDocumentClass, DocumentInputTaxType, LineInput,
} from "@workspace/api-client-react";

export const BUSINESS_GST_REGISTRATIONS: ReadonlyArray<{
  value: BusinessInputGstRegistrationType;
  label: string;
  hint: string;
}> = [
  { value: "regular", label: "Regular GST", hint: "Charges CGST + SGST/UTGST or IGST on taxable supplies." },
  { value: "composition", label: "Composition Scheme", hint: "Issues Bill of Supply without collecting GST (intra-state only)." },
  { value: "unregistered", label: "Unregistered", hint: "Not registered under GST. Issues commercial invoices without GST." },
];

export const CUSTOMER_GST_TREATMENTS: ReadonlyArray<{
  value: CustomerInputGstTreatment;
  label: string;
  requiresGstin: boolean;
}> = [
  { value: "registered_regular", label: "Registered Business – Regular", requiresGstin: true },
  { value: "registered_composition", label: "Registered Business – Composition", requiresGstin: true },
  { value: "unregistered", label: "Unregistered Business", requiresGstin: false },
  { value: "consumer", label: "Consumer", requiresGstin: false },
];

export function resolveBusinessGstRegistrationType(
  business?: Pick<Business, "gstRegistrationType" | "gstin"> | null,
): BusinessInputGstRegistrationType {
  if (business?.gstRegistrationType) return business.gstRegistrationType;
  return business?.gstin?.trim() ? "regular" : "unregistered";
}

export function resolveCustomerGstTreatment(
  customer?: Pick<CustomerInput, "gstTreatment" | "gstin"> | null,
): CustomerInputGstTreatment {
  if (customer?.gstTreatment) return customer.gstTreatment;
  return customer?.gstin?.trim() ? "registered_regular" : "unregistered";
}

export function isRegisteredCustomer(
  customer?: Pick<CustomerInput, "gstTreatment" | "gstin"> | null,
): boolean {
  const t = resolveCustomerGstTreatment(customer);
  return t === "registered_regular" || t === "registered_composition";
}

export function businessGstRegistrationLabel(value?: string): string {
  return BUSINESS_GST_REGISTRATIONS.find((x) => x.value === value)?.label ?? "Regular GST";
}

export function customerGstTreatmentLabel(value?: string): string {
  return CUSTOMER_GST_TREATMENTS.find((x) => x.value === value)?.label ?? "Unregistered Business";
}

export function documentClassLabel(doc: Pick<Document, "kind" | "taxType" | "documentClass">): string {
  switch (doc.documentClass) {
    case "tax_invoice": return "Tax invoice";
    case "bill_of_supply": return "Bill of supply";
    case "invoice_cum_bill_of_supply": return "Invoice-cum-bill of supply";
    case "commercial_invoice": return "Invoice";
    case "quotation": return "Quotation";
    case "credit_note": return "Credit note";
    default:
      if (doc.kind === "credit_note") return "Credit note";
      if (doc.kind === "quotation") return "Quotation";
      return doc.taxType === "no_gst" ? "Invoice" : "Tax invoice";
  }
}

export function previewDocumentClass(params: {
  kind: "invoice" | "quotation";
  taxType: DocumentInputTaxType;
  items: Pick<LineInput, "taxPreference">[];
  business?: Pick<Business, "gstRegistrationType" | "gstin"> | null;
  customer?: Pick<CustomerInput, "gstTreatment" | "gstin"> | null;
}): { documentClass: DocumentDocumentClass; label: string; warning?: string } {
  if (params.kind === "quotation") {
    return { documentClass: "quotation", label: "Quotation" };
  }
  const reg = resolveBusinessGstRegistrationType(params.business);
  if (reg === "unregistered") {
    return {
      documentClass: "commercial_invoice",
      label: "Invoice",
      warning: params.taxType !== "no_gst" ? "Unregistered businesses must select No GST." : undefined,
    };
  }
  if (reg === "composition") {
    return {
      documentClass: "bill_of_supply",
      label: "Bill of supply",
      warning: params.taxType !== "no_gst" ? "Composition businesses cannot collect GST; use No GST for a Bill of Supply." : undefined,
    };
  }

  let hasTaxable = false;
  let hasExemptOrNonGst = false;
  let hasOutOfScope = false;
  for (const item of params.items) {
    const pref = item.taxPreference ?? "taxable";
    if (pref === "taxable") hasTaxable = true;
    else if (pref === "out_of_scope") hasOutOfScope = true;
    else hasExemptOrNonGst = true;
  }

  if (params.taxType === "no_gst") {
    if (!hasTaxable && hasExemptOrNonGst && !hasOutOfScope) {
      return { documentClass: "bill_of_supply", label: "Bill of supply" };
    }
    return { documentClass: "commercial_invoice", label: "Invoice" };
  }

  const buyerReg = isRegisteredCustomer(params.customer);
  if (hasOutOfScope && (hasTaxable || hasExemptOrNonGst)) {
    return {
      documentClass: "tax_invoice",
      label: "Tax invoice",
      warning: "Keep out-of-scope items on a separate invoice from taxable or exempt GST items.",
    };
  }
  if (hasTaxable && hasExemptOrNonGst) {
    if (buyerReg) {
      return {
        documentClass: "tax_invoice",
        label: "Tax invoice",
        warning: "Registered buyers need a separate Tax Invoice for taxable items and Bill of Supply for non-taxable/non-GST items.",
      };
    }
    return { documentClass: "invoice_cum_bill_of_supply", label: "Invoice-cum-bill of supply" };
  }
  if (!hasTaxable && hasExemptOrNonGst) {
    return { documentClass: "bill_of_supply", label: "Bill of supply" };
  }
  if (!hasTaxable && hasOutOfScope) {
    return { documentClass: "commercial_invoice", label: "Invoice" };
  }
  return { documentClass: "tax_invoice", label: "Tax invoice" };
}
