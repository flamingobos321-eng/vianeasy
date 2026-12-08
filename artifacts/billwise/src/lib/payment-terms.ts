import type { Customer } from "@workspace/api-client-react";

export type PaymentTermPresetId = "due_on_receipt" | "net_7" | "net_15" | "net_30";
export type PaymentTermChoice = PaymentTermPresetId | "custom";

export const PAYMENT_TERM_PRESETS: readonly { id: PaymentTermPresetId; label: string; days: number }[] = [
  { id: "due_on_receipt", label: "Due on receipt", days: 0 },
  { id: "net_7", label: "Net 7", days: 7 },
  { id: "net_15", label: "Net 15", days: 15 },
  { id: "net_30", label: "Net 30", days: 30 },
];

export function isPaymentTermPreset(value?: string | null): value is PaymentTermPresetId {
  return PAYMENT_TERM_PRESETS.some((p) => p.id === value);
}

export function paymentTermLabel(value?: string | null): string {
  return PAYMENT_TERM_PRESETS.find((p) => p.id === value)?.label ?? "";
}

export function paymentTermDays(preset: PaymentTermPresetId): number {
  return PAYMENT_TERM_PRESETS.find((p) => p.id === preset)?.days ?? 0;
}

/** Pure calendar-date addition on YYYY-MM-DD strings without local timezone drift. */
export function addDaysToIsoDate(isoDate: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return isoDate;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days));
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function matchPaymentTermPreset(date: string, dueDate: string): PaymentTermChoice {
  for (const preset of PAYMENT_TERM_PRESETS) {
    if (addDaysToIsoDate(date, preset.days) === dueDate) return preset.id;
  }
  return "custom";
}

export function hasCustomerShippingDefault(customer?: Pick<Customer, "shippingName" | "shippingAddress" | "shippingStateCode"> | null): boolean {
  if (!customer) return false;
  return Boolean(customer.shippingName?.trim() || customer.shippingAddress?.trim() || customer.shippingStateCode?.trim());
}
