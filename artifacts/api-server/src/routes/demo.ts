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
  const customerSeeds = [
    {
      name: "Lotus Design Studio",
      email: "accounts@lotus.example",
      stateCode: "29",
      gstTreatment: "registered_regular" as const,
      gstin: "29AABCL1234A1Z5",
      paymentTermsDays: 15,
      address: "24 Example Studio Road\nBengaluru, Karnataka — 560001",
    },
    {
      name: "Greenfield Traders",
      email: "accounts@greenfield.example",
      stateCode: "29",
      gstTreatment: "registered_composition" as const,
      gstin: "29AABCG5678B1Z2",
      paymentTermsDays: 15,
      address: "48 Example Market Road\nBengaluru, Karnataka — 560001",
    },
    {
      name: "Coastal Coffee Co.",
      email: "accounts@coastal.example",
      stateCode: "29",
      gstTreatment: "unregistered" as const,
      gstin: "",
      paymentTermsDays: 10,
      address: "72 Example Cafe Street\nBengaluru, Karnataka — 560001",
    },
    {
      name: "Maple Creative",
      email: "accounts@maple.example",
      stateCode: "27",
      gstTreatment: "registered_regular" as const,
      gstin: "27AABCM9012C1Z8",
      paymentTermsDays: 30,
      address: "96 Example Creative Park\nMumbai, Maharashtra — 400001",
    },
  ];

  const seeds = [
    { name: "Brand identity design", hsn: "9983", unit: "SET", rate: 18000, paid: 21240, credited: 0, c: 0, age: -2, due: 12 },
    { name: "Office supplies", hsn: "4820", unit: "NOS", rate: 12500, paid: 5000, credited: 2360, c: 1, age: -8, due: -2 },
    { name: "Monthly consulting", hsn: "9983", unit: "HRS", rate: 8000, paid: 0, credited: 0, c: 2, age: -5, due: 10 },
    { name: "Website development", hsn: "9983", unit: "SET", rate: 25000, paid: 29500, credited: 0, c: 3, age: -12, due: 3 },
    { name: "Print materials", hsn: "4911", unit: "NOS", rate: 4500, paid: 2000, credited: 0, c: 0, age: -1, due: 14 },
    { name: "Social media package", hsn: "9983", unit: "SET", rate: 12000, paid: 0, credited: 0, c: 2, age: 0, due: 15 },
  ];

  const docs: Document[] = seeds.map((s, i) => {
    const customer = customerSeeds[s.c]!;
    const quotation = i === 5;
    const input = {
      kind: quotation ? "quotation" as const : "invoice" as const,
      customerId: `demo-c${s.c}`,
      date: day(s.age),
      dueDate: day(s.due),
      taxType: customer.stateCode === "27" ? "interstate" as const : "same_state" as const,
      placeOfSupplyState: customer.stateCode,
      inclusive: false,
      items: [{ name: s.name, hsn: s.hsn, unit: s.unit, quantity: 1, rate: s.rate, gstRate: 18, taxPreference: "taxable" as const }],
      notes: "Fictional example. Read-only demo. The company and bank details are sample data, not valid for payments.",
    };
    const totals = calculate(input);
    const balance = quotation ? 0 : round(totals.total - s.paid - s.credited);
    return {
      ...input,
      ...totals,
      documentClass: quotation ? "quotation" as const : "tax_invoice" as const,
      id: `demo-${i}`,
      number: `${quotation ? "QT" : "INV"}-${String(i + 1).padStart(4, "0")}`,
      customerName: customer.name,
      status: quotation ? "open" : balance <= 0 ? "paid" : s.due < 0 ? "overdue" : s.paid > 0 || s.credited > 0 ? "part_paid" : "unpaid",
      paid: s.paid,
      credited: s.credited,
      balance,
      token: "",
      initialPayment: 0,
      payments: s.paid > 0 ? [{ id: `demo-p${i}`, amount: s.paid, mode: "bank", date: day(s.age + 1), note: "Example receipt" }] : [],
      sentAt: null,
      convertedId: null,
    };
  });

  // Fictional GST credit note linked to INV-0002 (Greenfield Traders)
  const cnInput = {
    kind: "credit_note" as const,
    customerId: "demo-c1",
    date: day(-3),
    dueDate: day(-3),
    taxType: "same_state" as const,
    placeOfSupplyState: "29",
    inclusive: false,
    items: [{ name: "Office supplies — damaged pack return", hsn: "4820", unit: "NOS", quantity: 1, rate: 2000, gstRate: 18, taxPreference: "taxable" as const }],
    notes: "Fictional example credit note linked to INV-0002. Read-only demo. Sample data, not valid for payments.",
  };
  const cnTotals = calculate(cnInput);
  docs.push({
    ...cnInput,
    ...cnTotals,
    documentClass: "credit_note",
    id: "demo-cn-1",
    number: "CN-0001",
    customerName: customerSeeds[1]!.name,
    status: "issued",
    paid: 0,
    credited: 0,
    balance: 0,
    sourceDocumentId: "demo-1",
    sourceDocumentNumber: "INV-0002",
    creditReason: "Damaged items returned",
    token: "",
    initialPayment: 0,
    payments: [],
    sentAt: null,
    convertedId: null,
  });

  const customers: Customer[] = customerSeeds.map((seed, i) => {
    const invoices = docs.filter((d) => d.kind === "invoice" && d.customerId === `demo-c${i}`);
    const creditNotes = docs.filter((d) => d.kind === "credit_note" && d.customerId === `demo-c${i}`);
    const netInvoiced = round(
      invoices.reduce((s, d) => s + d.total, 0) - creditNotes.reduce((s, d) => s + d.total, 0),
    );
    return {
      id: `demo-c${i}`,
      name: seed.name,
      email: seed.email,
      phone: "",
      gstin: seed.gstin || undefined,
      gstTreatment: seed.gstTreatment,
      paymentTermsDays: seed.paymentTermsDays,
      stateCode: seed.stateCode,
      address: seed.address,
      balance: round(invoices.reduce((s, d) => s + d.balance, 0)),
      invoiced: netInvoiced,
      paid: round(invoices.reduce((s, d) => s + d.paid, 0)),
      documentCount: invoices.length + creditNotes.length,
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
