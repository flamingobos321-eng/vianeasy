import { Router } from "express";
import type { Document, Customer } from "@workspace/api-zod";
import { GetDemoDashboardResponse, ListDemoDocumentsResponse, ListDemoCustomersResponse } from "@workspace/api-zod";
import { calculate, today, round } from "../lib/billing-math";
import { dashboardSummary } from "../lib/billing-summary";

const router = Router();
export function demoData() {
  const now = today();
  const day = (offset: number) => {
    const d = new Date(`${now}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + offset);
    return d.toISOString().slice(0, 10);
  };
  const names = ["Lotus Design Studio", "Greenfield Traders", "Coastal Coffee Co.", "Maple Creative"];
  const seeds = [
    { name: "Brand identity design", rate: 18000, paid: 21240, c: 0, age: -2, due: 12 },
    { name: "Office supplies", rate: 12500, paid: 5000, c: 1, age: -8, due: -2 },
    { name: "Monthly consulting", rate: 8000, paid: 0, c: 2, age: -5, due: 10 },
    { name: "Website development", rate: 25000, paid: 29500, c: 3, age: -12, due: 3 },
    { name: "Print materials", rate: 4500, paid: 2000, c: 0, age: -1, due: 14 },
    { name: "Social media package", rate: 12000, paid: 0, c: 2, age: 0, due: 15 },
  ];
  const docs: Document[] = seeds.map((s, i) => {
    const input = {
      kind: i === 5 ? "quotation" as const : "invoice" as const, customerId: `demo-c${s.c}`,
      date: day(s.age), dueDate: day(s.due), taxType: i === 3 ? "interstate" as const : "same_state" as const, inclusive: false,
      items: [{ name: s.name, hsn: i === 1 ? "4820" : "9983", quantity: 1, rate: s.rate, gstRate: 18 }],
      notes: "Fictional example. Read-only demo. The company and bank details are sample data, not valid for payments.",
    };
    const totals = calculate(input);
    const quotation = input.kind === "quotation";
    const balance = quotation ? 0 : round(totals.total - s.paid);
    return {
      ...input, ...totals, id: `demo-${i}`, number: `${quotation ? "QT" : "INV"}-${String(i + 1).padStart(4, "0")}`,
      customerName: names[s.c]!, status: quotation ? "open" : balance === 0 ? "paid" : s.due < 0 ? "overdue" : s.paid > 0 ? "part_paid" : "unpaid",
      paid: s.paid, balance, token: "", initialPayment: 0,
      payments: s.paid > 0 ? [{ id: `demo-p${i}`, amount: s.paid, mode: "bank", date: day(s.age + 1), note: "Example receipt" }] : [],
      sentAt: null, convertedId: null,
    };
  });
  const customers: Customer[] = names.map((name, i) => {
    const invoices = docs.filter((d) => d.kind === "invoice" && d.customerId === `demo-c${i}`);
    return {
      id: `demo-c${i}`, name, email: `accounts@${["lotus", "greenfield", "coastal", "maple"][i]}.example`,
      phone: "", stateCode: i === 3 ? "27" : "29",
      address: `${[24, 48, 72, 96][i]} Example ${["Studio Road", "Market Road", "Cafe Street", "Creative Park"][i]}\n${i === 3 ? "Mumbai, Maharashtra — 400001" : "Bengaluru, Karnataka — 560001"}`,
      balance: round(invoices.reduce((s, d) => s + d.balance, 0)),
      invoiced: round(invoices.reduce((s, d) => s + d.total, 0)),
      paid: round(invoices.reduce((s, d) => s + d.paid, 0)), documentCount: invoices.length,
    };
  });
  return { docs, customers };
}
router.get("/demo/dashboard", (_req, res) => {
  const { docs, customers } = demoData();
  res.json(GetDemoDashboardResponse.parse(dashboardSummary(docs, customers)));
});
router.get("/demo/documents", (_req, res) => res.json(ListDemoDocumentsResponse.parse(demoData().docs)));
router.get("/demo/customers", (_req, res) => res.json(ListDemoCustomersResponse.parse(demoData().customers)));
export default router;
