import type { Customer, Document, MonthlyPoint } from "@workspace/api-zod";
import { paise, rupees, today } from "./billing-math";

export const sumMoney = <T>(items: T[], pick: (item: T) => number) =>
  rupees(items.reduce((sum, item) => sum + paise(pick(item)), 0));
export const netMoney = <T>(invoices: T[], creditNotes: T[], pick: (item: T) => number) =>
  rupees(
    invoices.reduce((sum, item) => sum + paise(pick(item)), 0)
    - creditNotes.reduce((sum, item) => sum + paise(pick(item)), 0),
  );
export const activeInvoices = (docs: Document[]) =>
  docs.filter((d) => d.kind === "invoice" && d.status !== "cancelled");
export const activeCreditNotes = (docs: Document[]) =>
  docs.filter((d) => d.kind === "credit_note" && d.status !== "cancelled");
export function monthlySeries(docs: Document[]): MonthlyPoint[] {
  const now = new Date(`${today()}T12:00:00Z`);
  const invoices = activeInvoices(docs);
  const creditNotes = activeCreditNotes(docs);
  return Array.from({ length: 6 }, (_, i) => {
    const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + i, 1)).toISOString().slice(0, 7);
    return {
      month,
      invoiced: netMoney(
        invoices.filter((d) => d.date.startsWith(month)),
        creditNotes.filter((d) => d.date.startsWith(month)),
        (d) => d.total,
      ),
      collected: sumMoney(invoices.flatMap((d) => d.payments).filter((p) => p.date.startsWith(month)), (p) => p.amount),
    };
  });
}
export function dashboardSummary(docs: Document[], customers: Customer[]) {
  const invoices = activeInvoices(docs);
  const creditNotes = activeCreditNotes(docs);
  return {
    totalInvoiced: netMoney(invoices, creditNotes, (d) => d.total),
    collected: sumMoney(invoices, (d) => d.paid),
    outstanding: sumMoney(invoices, (d) => d.balance),
    overdue: sumMoney(invoices.filter((d) => d.status === "overdue"), (d) => d.balance),
    customerCount: customers.length,
    invoiceCount: invoices.length,
    quotationCount: docs.filter((d) => d.kind === "quotation" && d.status !== "cancelled").length,
    recentDocuments: docs.slice(0, 6),
    topDebtors: customers.filter((c) => c.balance > 0).sort((a, b) => b.balance - a.balance).slice(0, 5),
    monthly: monthlySeries(docs),
  };
}
