import Decimal from "decimal.js";
import type { DocumentInput } from "@workspace/api-zod";

export class BillingError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
export const paise = (n: number) => new Decimal(n).mul(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
export const rupees = (n: number | string) => Number(n) / 100;
export const round = (n: number) => rupees(paise(n));

export function validDate(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    !Number.isNaN(Date.parse(s)) &&
    new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
}

export function calculate(input: DocumentInput) {
  if (!validDate(input.date) || !validDate(input.dueDate)) throw new BillingError("Enter valid document and due dates.");
  if (input.dueDate < input.date) throw new BillingError("Due date cannot be before the document date.");
  let subtotal = 0;
  let cgst = 0;
  let sgst = 0;
  let igst = 0;
  for (const item of input.items) {
    if (!item.name.trim()) throw new BillingError("Every item needs a name.");
    const gross = new Decimal(item.quantity).mul(item.rate);
    const gst = input.taxType === "no_gst" ? new Decimal(0) : new Decimal(item.gstRate).div(100);
    const base = input.inclusive ? gross.div(gst.plus(1)) : gross;
    const baseP = base.mul(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
    const taxP = input.inclusive
      ? gross.mul(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber() - baseP
      : base.mul(gst).mul(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
    subtotal += baseP;
    if (input.taxType === "interstate") igst += taxP;
    if (input.taxType === "same_state") {
      // Keep the full tax even when the split has an odd paise.
      cgst += Math.floor(taxP / 2);
      sgst += taxP - Math.floor(taxP / 2);
    }
  }
  const total = subtotal + cgst + sgst + igst;
  if (!Number.isSafeInteger(total) || total <= 0 || total > 100_000_000_000) {
    throw new BillingError("Document total must be positive and no more than ₹1,000,000,000.");
  }
  return { subtotal: rupees(subtotal), cgst: rupees(cgst), sgst: rupees(sgst), igst: rupees(igst), total: rupees(total) };
}
