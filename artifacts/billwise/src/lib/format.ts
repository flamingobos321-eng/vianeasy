import type { Document, LineInput } from "@workspace/api-client-react";
import Decimal from "decimal.js";

export const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

const inrFmt = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const inrShort = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

export const inr = (n: number | undefined | null) => inrFmt.format(Number(n ?? 0));
export const inr0 = (n: number | undefined | null) => inrShort.format(Number(n ?? 0));

export function today(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function thisMonth(): string {
  return today().slice(0, 7);
}

export function fmtDate(s?: string | null): string {
  if (!s) return "—";
  const d = new Date(s.length === 10 ? s + "T00:00:00" : s);
  if (isNaN(d.getTime())) return s;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function fmtMonth(s: string): string {
  const d = new Date(s + "-01T00:00:00");
  if (isNaN(d.getTime())) return s;
  return d.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
}

export const STATUS_LABEL: Record<string, string> = {
  unpaid: "Unpaid",
  part_paid: "Part paid",
  paid: "Paid",
  overdue: "Overdue",
  open: "Open",
  invoiced: "Invoiced",
  issued: "Issued",
  credited: "Credited",
  cancelled: "Cancelled",
};

export const TAX_LABEL: Record<string, string> = {
  same_state: "CGST + SGST",
  interstate: "IGST",
  no_gst: "No GST",
};

export const MODE_LABEL: Record<string, string> = { cash: "Cash", upi: "UPI", bank: "Bank transfer", other: "Other" };

export const STATES: [string, string][] = [
  ["01", "Jammu & Kashmir"], ["02", "Himachal Pradesh"], ["03", "Punjab"], ["04", "Chandigarh"], ["05", "Uttarakhand"],
  ["06", "Haryana"], ["07", "Delhi"], ["08", "Rajasthan"], ["09", "Uttar Pradesh"], ["10", "Bihar"], ["11", "Sikkim"],
  ["12", "Arunachal Pradesh"], ["13", "Nagaland"], ["14", "Manipur"], ["15", "Mizoram"], ["16", "Tripura"], ["17", "Meghalaya"],
  ["18", "Assam"], ["19", "West Bengal"], ["20", "Jharkhand"], ["21", "Odisha"], ["22", "Chhattisgarh"], ["23", "Madhya Pradesh"],
  ["24", "Gujarat"], ["26", "Dadra & Nagar Haveli and Daman & Diu"], ["27", "Maharashtra"], ["29", "Karnataka"], ["30", "Goa"],
  ["31", "Lakshadweep"], ["32", "Kerala"], ["33", "Tamil Nadu"], ["34", "Puducherry"], ["35", "Andaman & Nicobar"],
  ["36", "Telangana"], ["37", "Andhra Pradesh"], ["38", "Ladakh"], ["97", "Other Territory"],
];
export const stateName = (code?: string) => STATES.find(([c]) => c === code)?.[1] ?? (code || "—");

/** Client-side preview only. The server computes the authoritative figures. */
export function previewTotals(items: LineInput[], taxType: string, inclusive: boolean, reverseCharge = false) {
  let subtotal = 0, cgst = 0, sgst = 0, igst = 0, discountTotal = 0;
  const paise = (n: Decimal) => n.mul(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
  for (const it of items) {
    const finite = (n: number) => Number.isFinite(n) && n >= 0 ? n : 0;
    const gross = paise(new Decimal(finite(it.quantity)).mul(finite(it.rate)));
    const discount = new Decimal(gross).mul(Math.min(100, finite(it.discountPercent ?? 0))).div(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
    discountTotal += discount;
    const amt = new Decimal(gross - discount).div(100);
    const taxApplies = !it.taxPreference || it.taxPreference === "taxable";
    const rate = new Decimal(taxType === "no_gst" || !taxApplies ? 0 : finite(it.gstRate)).div(100);
    const taxable = inclusive ? amt.div(rate.add(1)) : amt;
    const basePaise = paise(taxable);
    const taxPaise = inclusive ? paise(amt) - basePaise : paise(taxable.mul(rate));
    subtotal += basePaise;
    if (taxType === "same_state") {
      cgst += Math.floor(taxPaise / 2);
      sgst += taxPaise - Math.floor(taxPaise / 2);
    } else if (taxType === "interstate") igst += taxPaise;
  }
  return {
    subtotal: subtotal / 100, cgst: cgst / 100, sgst: sgst / 100, igst: igst / 100,
    total: (subtotal + (reverseCharge ? 0 : cgst + sgst + igst)) / 100, discountTotal: discountTotal / 100,
  };
}
export const getStateTaxLabel = (code?: string): "SGST" | "UTGST" =>
  ["04", "26", "31", "35", "38", "97"].includes(code ?? "") ? "UTGST" : "SGST";

export function errMsg(e: unknown): string {
  if (!e) return "Something went wrong";
  const anyE = e as { data?: unknown; message?: string };
  const d = anyE.data as Record<string, unknown> | null | undefined;
  if (d && typeof d === "object") {
    for (const k of ["error", "message", "detail"]) {
      const v = d[k];
      if (typeof v === "string" && v) return v;
    }
  }
  return anyE.message || "Something went wrong";
}

export function publicUrl(token: string) {
  return `${window.location.origin}${basePath}/view/${token}`;
}

export function whatsappLink(doc: Pick<Document, "token" | "number" | "total" | "balance" | "kind">, phone?: string, businessName?: string) {
  let digits = (phone || "").replace(/\D/g, "");
  if (digits.length === 10) digits = "91" + digits;
  const label = doc.kind === "quotation" ? "Quotation" : doc.kind === "credit_note" ? "Credit note" : "Invoice";
  const text = `${label} ${doc.number}${businessName ? " from " + businessName : ""} for ${inr(doc.total)}${doc.kind === "invoice" && doc.balance > 0 ? ` (balance ${inr(doc.balance)})` : ""}. View: ${publicUrl(doc.token)}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function whatsappTemplateLink(
  template: string,
  doc: Pick<Document, "token" | "number" | "total" | "balance" | "kind" | "dueDate">,
  customerName: string,
  amount: number,
  phone?: string,
  businessName?: string,
) {
  let digits = (phone || "").replace(/\D/g, "");
  if (digits.length === 10) digits = "91" + digits;
  const replacements: Record<string, string> = {
    customer: customerName,
    invoice: doc.number,
    amount: inr(amount),
    due_date: doc.dueDate ? fmtDate(doc.dueDate) : "",
    link: publicUrl(doc.token),
    business: businessName ?? "",
  };
  const text = template.replace(/\{(customer|invoice|amount|due_date|link|business)\}/gi, (placeholder, key: string) =>
    replacements[key.toLowerCase()] ?? placeholder);
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const csv = rows.map((r) => r.map((c) => {
    // A customer-supplied name must not become a spreadsheet formula.
    const raw = String(c ?? "");
    const s = typeof c === "string" && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(",")).join("\n");
  const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
