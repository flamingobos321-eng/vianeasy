import Decimal from "decimal.js";
import type { DocumentInput, LineCalculation } from "@workspace/api-zod";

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
  if (input.reverseCharge && input.taxType === "no_gst") throw new BillingError("Reverse charge requires a GST tax type.");
  if (input.reverseCharge && input.inclusive) throw new BillingError("Use GST-exclusive prices for reverse-charge supplies.");
  let subtotal = 0;
  let cgst = 0;
  let sgst = 0;
  let igst = 0;
  let discountTotal = 0;
  const lineTotals: LineCalculation[] = [];
  for (const item of input.items) {
    if (!item.name.trim()) throw new BillingError("Every item needs a name.");
    if (![item.quantity, item.rate, item.gstRate, item.discountPercent ?? 0].every(Number.isFinite) ||
      item.quantity <= 0 || item.rate < 0 || item.gstRate < 0 || item.gstRate > 100 ||
      (item.discountPercent ?? 0) < 0 || (item.discountPercent ?? 0) > 100) {
      throw new BillingError("Enter valid quantities, prices, GST rates and discounts.");
    }
    const grossP = new Decimal(item.quantity).mul(item.rate).mul(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
    const discountP = new Decimal(grossP).mul(item.discountPercent ?? 0).div(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
    const gross = new Decimal(grossP - discountP).div(100);
    const gstApplies = !item.taxPreference || item.taxPreference === "taxable";
    const gst = input.taxType === "no_gst" || !gstApplies
      ? new Decimal(0)
      : new Decimal(item.gstRate).div(100);
    const base = input.inclusive ? gross.div(gst.plus(1)) : gross;
    const baseP = base.mul(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
    const taxP = input.inclusive
      ? gross.mul(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber() - baseP
      : base.mul(gst).mul(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
    subtotal += baseP;
    discountTotal += discountP;
    const lineCgst = input.taxType === "same_state" ? Math.floor(taxP / 2) : 0;
    const lineSgst = input.taxType === "same_state" ? taxP - lineCgst : 0;
    const lineIgst = input.taxType === "interstate" ? taxP : 0;
    cgst += lineCgst; sgst += lineSgst; igst += lineIgst;
    lineTotals.push({
      grossAmount: rupees(grossP), discountAmount: rupees(discountP), taxableAmount: rupees(baseP),
      cgst: rupees(lineCgst), sgst: rupees(lineSgst), igst: rupees(lineIgst),
      total: rupees(baseP + (input.reverseCharge ? 0 : taxP)),
    });
  }
  const total = subtotal + (input.reverseCharge ? 0 : cgst + sgst + igst);
  if (!Number.isSafeInteger(total) || total <= 0 || total > 100_000_000_000) {
    throw new BillingError("Document total must be positive and no more than ₹1,000,000,000.");
  }
  return {
    subtotal: rupees(subtotal), cgst: rupees(cgst), sgst: rupees(sgst), igst: rupees(igst), total: rupees(total),
    discountTotal: rupees(discountTotal), lineTotals, calculationVersion: 2,
  };
}
