import type { Customer, Document, MonthlyPoint } from "@workspace/api-zod";
import { paise, rupees, today } from "./billing-math";

export const sumMoney = <T>(items: T[], pick: (item: T) => number) =>
  rupees(items.reduce((sum, item) => sum + paise(pick(item)), 0));
export const activeInvoices = (docs: Document[]) =>
  docs.filter((d) => d.kind === "invoice" && d.status !== "cancelled");
export function monthlySeries(docs: Document[]): MonthlyPoint[] {
  const now = new Date(`${today()}T12:00:00Z`);
  return Array.from({ length: 6 }, (_, i) => {
    const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + i, 1)).toISOString().slice(0, 7);
    const invoices = activeInvoices(docs);
    return {
      month,
      invoiced: sumMoney(invoices.filter((d) => d.date.startsWith(month)), (d) => d.total),
      collected: sumMoney(invoices.flatMap((d) => d.payments).filter((p) => p.date.startsWith(month)), (p) => p.amount),
    };
  });
}
export function dashboardSummary(docs: Document[], customers: Customer[]) {
  const invoices = activeInvoices(docs);
  return {
    totalInvoiced: sumMoney(invoices, (d) => d.total),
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
