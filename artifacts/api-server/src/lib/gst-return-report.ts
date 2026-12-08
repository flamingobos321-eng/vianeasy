import type {
  Business,
  CustomerInput,
  Document,
  GstHsnSummaryRow,
  GstReturnDocument,
  GstReturnRateSummary,
  GstReturnReport,
  GstReturnSummaryRow,
} from "@workspace/api-zod";
import { paise, rupees } from "./billing-math";
import { resolveBusinessGstRegistrationType, resolveCustomerGstTreatment } from "./gst-document-validation";

type Snapshot = Document & {
  _business?: Business;
  _customer?: CustomerInput;
  lineTotals?: NonNullable<Document["lineTotals"]>;
};

export interface GstReturnSource {
  id: string;
  kind: "invoice" | "quotation" | "credit_note";
  date: string;
  number: string;
  state: string;
  totalPaise: number | string;
  data: string;
}

type PaiseAmounts = { taxable: number; cgst: number; sgst: number; igst: number; total: number };
type SignedLine = {
  item: Snapshot["items"][number];
  amounts: PaiseAmounts;
  sign: 1 | -1;
  customerTreatment: ReturnType<typeof resolveCustomerGstTreatment>;
  placeOfSupply: string;
  preference: "taxable" | "non_taxable" | "out_of_scope" | "non_gst_supply";
  rate: number;
};
type Group = { label: string; count: Set<string>; amounts: PaiseAmounts };

const classificationNames: Record<GstReturnDocument["classification"], string> = {
  b2b: "B2B",
  b2cl: "B2C Large",
  b2cs: "B2CS",
  nil_exempt_non_gst: "Nil / exempt / non-GST",
  out_of_scope: "Out of scope · review",
  unclassified: "Needs review",
};

const emptyAmounts = (): PaiseAmounts => ({ taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 });

function addAmounts(target: PaiseAmounts, value: PaiseAmounts) {
  target.taxable += value.taxable;
  target.cgst += value.cgst;
  target.sgst += value.sgst;
  target.igst += value.igst;
  target.total += value.total;
}

function amountOutput(value: PaiseAmounts) {
  return {
    taxable: rupees(value.taxable),
    cgst: rupees(value.cgst),
    sgst: rupees(value.sgst),
    igst: rupees(value.igst),
    total: rupees(value.total),
  };
}

function lineAmounts(
  totals: NonNullable<Snapshot["lineTotals"]>[number],
  sign: 1 | -1,
): PaiseAmounts {
  const taxable = sign * paise(totals.taxableAmount);
  const cgst = sign * paise(totals.cgst);
  const sgst = sign * paise(totals.sgst);
  const igst = sign * paise(totals.igst);
  const total = sign * paise(totals.total);
  return { taxable, cgst, sgst, igst, total };
}

function addGroup(groups: Map<string, Group>, key: string, label: string, id: string, amounts: PaiseAmounts) {
  const group = groups.get(key) ?? { label, count: new Set<string>(), amounts: emptyAmounts() };
  group.count.add(id);
  addAmounts(group.amounts, amounts);
  groups.set(key, group);
}

function summarize(groups: Map<string, Group>): GstReturnSummaryRow[] {
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, group]) => ({ key, label: group.label, count: group.count.size, ...amountOutput(group.amounts) }));
}

function documentRow(input: {
  id: string;
  number: string;
  date: string;
  customerName: string;
  customerGstin: string;
  customerTreatment: GstReturnDocument["customerTreatment"];
  placeOfSupply: string;
  taxType: GstReturnDocument["taxType"];
  reverseCharge: boolean;
  classification: GstReturnDocument["classification"];
}, lines: SignedLine[]): GstReturnDocument {
  const amounts = emptyAmounts();
  const rates = new Map<number, PaiseAmounts>();
  for (const line of lines) {
    addAmounts(amounts, line.amounts);
    const rateAmounts = rates.get(line.rate) ?? emptyAmounts();
    addAmounts(rateAmounts, line.amounts);
    rates.set(line.rate, rateAmounts);
  }
  const rateRows: GstReturnRateSummary[] = [...rates.entries()]
    .sort(([a], [b]) => a - b)
    .map(([rate, value]) => ({ rate, ...amountOutput(value) }));
  return {
    id: input.id,
    number: input.number,
    date: input.date,
    customerName: input.customerName,
    ...(input.customerGstin ? { customerGstin: input.customerGstin } : {}),
    customerTreatment: input.customerTreatment,
    placeOfSupply: input.placeOfSupply,
    taxType: input.taxType,
    reverseCharge: input.reverseCharge,
    classification: input.classification,
    ...amountOutput(amounts),
    rates: rateRows,
  };
}

function addHsn(
  groups: Map<string, {
    hsn: string;
    description: string;
    unit: string;
    rate: number;
    recipientGroup: "b2b" | "b2c";
    quantity: number;
    amounts: PaiseAmounts;
  }>,
  line: SignedLine,
) {
  if (line.preference === "out_of_scope") return;
  const hsn = line.item.hsn?.trim() || "MISSING";
  const unit = line.item.unit?.trim().toUpperCase() || "UNSPECIFIED";
  const recipientGroup = line.customerTreatment === "registered_regular" || line.customerTreatment === "registered_composition" ? "b2b" : "b2c";
  const rate = line.preference === "taxable" ? line.rate : 0;
  const key = [recipientGroup, hsn, unit, rate].join("|");
  const current = groups.get(key) ?? {
    hsn,
    description: line.item.name,
    unit,
    rate,
    recipientGroup,
    quantity: 0,
    amounts: emptyAmounts(),
  };
  current.quantity += line.item.quantity * line.sign;
  addAmounts(current.amounts, line.amounts);
  groups.set(key, current);
}

/**
 * Builds Zoho-style GST report sections from immutable
 * issued-document snapshots.
 */
export function buildGstReturnReport(month: string, business: Business, source: GstReturnSource[]): GstReturnReport {
  const registrationType = resolveBusinessGstRegistrationType(business);
  const applicable = registrationType === "regular" && !!business.gstin;
  const scopeWarnings = [
    "Review these figures and classifications before using them for GST return preparation.",
    "Only issued invoices and credit notes from this month are included. Quotations and cancelled documents are not included.",
    "Non-Taxable items do not distinguish nil-rated from exempt supplies. Check this combined Nil summary before using the figures.",
    "Items marked out of scope remain visible for review and are not added to a GSTR-1 category.",
    "GSTIN and HSN/SAC checks verify format only; they do not confirm registration or official classification.",
  ];
  if (!applicable) {
    scopeWarnings.unshift(registrationType === "composition"
      ? "This GST report does not apply to a Composition Scheme business."
      : "A regular GST registration with a GSTIN is needed for this report.");
  }

  const transactionGroups = new Map<string, Group>();
  const b2csGroups = new Map<string, Group>();
  const nilGroups = new Map<string, Group>();
  const hsnGroups = new Map<string, {
    hsn: string;
    description: string;
    unit: string;
    rate: number;
    recipientGroup: "b2b" | "b2c";
    quantity: number;
    amounts: PaiseAmounts;
  }>();
  const documentsIssued: GstReturnDocument[] = [];
  let missingLineSnapshots = false;
  let missingRecipients = false;

  for (const row of source) {
    if (row.state === "cancelled" || row.date.slice(0, 7) !== month || (row.kind !== "invoice" && row.kind !== "credit_note")) continue;
    let snap: Snapshot;
    try {
      snap = JSON.parse(row.data) as Snapshot;
    } catch {
      scopeWarnings.push(`${row.number}: saved details could not be read and were excluded.`);
      continue;
    }
    if (snap.kind === "quotation") continue;
    const customer = snap._customer;
    if (!customer) {
      missingRecipients = true;
      scopeWarnings.push(`${row.number}: saved recipient details are missing, so its GST treatment could not be determined.`);
      continue;
    }
    const treatment = resolveCustomerGstTreatment(customer);
    const customerGstin = customer.gstin?.trim().toUpperCase() ?? "";
    const placeOfSupply = snap.placeOfSupply || customer.stateCode || customerGstin.slice(0, 2) || "";
    const sign: 1 | -1 = row.kind === "credit_note" ? -1 : 1;
    const items = Array.isArray(snap.items) ? snap.items : [];
    const savedLineTotals = Array.isArray(snap.lineTotals) ? snap.lineTotals : [];
    const lines: SignedLine[] = [];
    let missingLine = items.length > 0 && savedLineTotals.length !== items.length;
    for (const [index, item] of items.entries()) {
      const totals = savedLineTotals[index];
      const preference = item.taxPreference ?? (snap.taxType === "no_gst" ? undefined : "taxable");
      if (!totals || !preference) {
        missingLine = true;
        continue;
      }
      lines.push({
        item,
        amounts: lineAmounts(totals, sign),
        sign,
        customerTreatment: treatment,
        placeOfSupply,
        preference,
        rate: Number(item.gstRate) || 0,
      });
    }
    if (missingLine) {
      missingLineSnapshots = true;
      scopeWarnings.push(`${row.number}: saved line calculations or tax preferences are incomplete; review this record separately.`);
    }
    if (!applicable || snap._business?.gstRegistrationType === "composition") continue;

    const isRegistered = treatment === "registered_regular" || treatment === "registered_composition";
    const taxableLines = lines.filter((line) => line.preference === "taxable");
    const nilAndExemptLines = lines.filter((line) => line.preference === "non_taxable");
    const nonGstLines = lines.filter((line) => line.preference === "non_gst_supply");
    const outOfScopeLines = lines.filter((line) => line.preference === "out_of_scope");
    const regularAtIssue = snap._business?.gstRegistrationType === "regular" ||
      (snap._business?.gstRegistrationType == null && !!snap._business?.gstin);
    if (!regularAtIssue) continue;

    if (!lines.length && !missingLine) continue;
    if (missingLine) {
      const sign: 1 | -1 = row.kind === "credit_note" ? -1 : 1;
      const amount: PaiseAmounts = {
        taxable: sign * paise(snap.subtotal ?? 0),
        cgst: sign * paise(snap.cgst ?? 0),
        sgst: sign * paise(snap.sgst ?? 0),
        igst: sign * paise(snap.igst ?? 0),
        total: sign * Number(row.totalPaise),
      };
      const unknown = documentRow({
        id: row.id,
        number: row.number,
        date: row.date,
        customerName: customer.name,
        customerGstin,
        customerTreatment: treatment,
        placeOfSupply,
        taxType: snap.taxType,
        reverseCharge: !!snap.reverseCharge,
        classification: "unclassified",
      }, []);
      documentsIssued.push({ ...unknown, ...amountOutput(amount) });
      addGroup(transactionGroups, "unclassified", "Needs review", row.id, amount);
      continue;
    }

    let classification: GstReturnDocument["classification"] = "unclassified";
    const hasOtherLines = taxableLines.length + nilAndExemptLines.length + nonGstLines.length > 0;
    if (missingLine || (snap.taxType === "no_gst" && taxableLines.length > 0) ||
      (outOfScopeLines.length > 0 && hasOtherLines)) {
      classification = "unclassified";
    } else if (outOfScopeLines.length > 0) {
      classification = "out_of_scope";
    } else if (row.kind === "credit_note") {
      classification = isRegistered ? "b2b" : "b2cs";
    } else if (nilAndExemptLines.length + nonGstLines.length === lines.length) {
      classification = "nil_exempt_non_gst";
    } else if (isRegistered) {
      classification = "b2b";
    } else if (snap.taxType === "interstate" && Math.abs(Number(row.totalPaise)) > 1_000_000) {
      classification = "b2cl";
    } else {
      classification = "b2cs";
    }

    const issued = documentRow({
      id: row.id,
      number: row.number,
      date: row.date,
      customerName: customer.name,
      customerGstin,
      customerTreatment: treatment,
      placeOfSupply,
      taxType: snap.taxType,
      reverseCharge: !!snap.reverseCharge,
      classification,
    }, lines);
    documentsIssued.push(issued);
    addGroup(transactionGroups, classification, classificationNames[classification], row.id, {
      taxable: paise(issued.taxable),
      cgst: paise(issued.cgst),
      sgst: paise(issued.sgst),
      igst: paise(issued.igst),
      total: paise(issued.total),
    });

    for (const line of lines) {
      addHsn(hsnGroups, line);
      if (line.preference === "non_taxable" || line.preference === "non_gst_supply") {
        const supplyLabel = line.preference === "non_gst_supply" ? "Non-GST supply" : "Nil-rated / exempt combined";
        const key = `${placeOfSupply}|${treatment}|${line.preference}`;
        addGroup(nilGroups, key, `${supplyLabel} · ${placeOfSupply || "Unknown place of supply"} · ${treatment}`, row.id, line.amounts);
      } else if (classification === "b2cs" && row.kind === "invoice") {
        const key = `${placeOfSupply}|${line.rate}`;
        addGroup(b2csGroups, key, `${placeOfSupply || "Unknown place of supply"} · ${line.rate}%`, row.id, line.amounts);
      }
    }
  }

  if (missingLineSnapshots) {
    scopeWarnings.push("Some older documents do not include complete saved tax details. They appear as Needs review and have not been recalculated.");
  }
  if (missingRecipients) {
    scopeWarnings.push("Documents missing saved customer details are excluded from the GST report.");
  }
  if ([...hsnGroups.values()].some((row) => row.hsn === "MISSING")) {
    scopeWarnings.push("Some items have no HSN/SAC and appear as MISSING in the HSN summary.");
  }
  if ([...hsnGroups.values()].some((row) => row.unit === "UNSPECIFIED")) {
    scopeWarnings.push("Some items have no saved unit and appear as UNSPECIFIED in the HSN summary.");
  }

  const hsnSummary: GstHsnSummaryRow[] = [...hsnGroups.values()]
    .sort((a, b) => a.recipientGroup.localeCompare(b.recipientGroup) || a.hsn.localeCompare(b.hsn) || a.rate - b.rate || a.unit.localeCompare(b.unit))
    .map((row) => ({
      hsn: row.hsn,
      description: row.description,
      unit: row.unit,
      quantity: Math.round(row.quantity * 1000) / 1000,
      recipientGroup: row.recipientGroup,
      rate: row.rate,
      ...amountOutput(row.amounts),
    }));

  return {
    month,
    registrationType,
    applicable,
    scopeWarnings: [...new Set(scopeWarnings)],
    gstr1: {
      transactionSummary: summarize(transactionGroups),
      hsnSummary,
      nilSummary: summarize(nilGroups),
      b2cs: summarize(b2csGroups),
      documentsIssued: documentsIssued.sort((a, b) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number)),
    },
  };
}
