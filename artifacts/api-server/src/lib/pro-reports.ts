import type { Document } from "@workspace/api-zod";
import { paise, rupees, today } from "./billing-math";

function overdueDays(dueDate: string, now: string): number {
  const parse = (value: string) => {
    const [year, month, day] = value.split("-").map(Number);
    return Date.UTC(year, month - 1, day);
  };
  return Math.floor((parse(now) - parse(dueDate)) / 86_400_000);
}

export function buildProReports(documents: Document[], month: string, currentDate = today()) {
  const activeInvoices = documents.filter((d) => d.kind === "invoice" && d.status !== "cancelled");
  const overdueBuckets = new Map<string, { invoiceCount: number; outstandingPaise: number }>(
    [["1-30", { invoiceCount: 0, outstandingPaise: 0 }],
      ["31-60", { invoiceCount: 0, outstandingPaise: 0 }],
      ["61-90", { invoiceCount: 0, outstandingPaise: 0 }],
      ["90+", { invoiceCount: 0, outstandingPaise: 0 }]],
  );
  for (const invoice of activeInvoices) {
    if (invoice.balance <= 0 || invoice.dueDate >= currentDate) continue;
    const days = overdueDays(invoice.dueDate, currentDate);
    const bucket = days <= 30 ? "1-30" : days <= 60 ? "31-60" : days <= 90 ? "61-90" : "90+";
    const row = overdueBuckets.get(bucket)!;
    row.invoiceCount += 1;
    row.outstandingPaise += paise(invoice.balance);
  }

  const monthInvoices = activeInvoices.filter((d) => d.date.startsWith(month));
  const invoicesById = new Map(activeInvoices.map((d) => [d.id, d]));
  const customerSales = new Map<string, { customerId: string; customerName: string; invoiceCount: number; totalPaise: number }>();
  for (const invoice of monthInvoices) {
    const row = customerSales.get(invoice.customerId) ?? {
      customerId: invoice.customerId, customerName: invoice.customerName, invoiceCount: 0, totalPaise: 0,
    };
    row.invoiceCount += 1;
    row.totalPaise += paise(invoice.subtotal);
    customerSales.set(invoice.customerId, row);
  }
  for (const credit of documents.filter((d) => d.kind === "credit_note" && d.status !== "cancelled" && d.date.startsWith(month))) {
    const source = credit.sourceDocumentId ? invoicesById.get(credit.sourceDocumentId) : undefined;
    if (!source) continue;
    const row = customerSales.get(source.customerId) ?? {
      customerId: source.customerId, customerName: source.customerName, invoiceCount: 0, totalPaise: 0,
    };
    row.totalPaise -= paise(credit.subtotal);
    customerSales.set(source.customerId, row);
  }

  const itemSales = new Map<string, { itemName: string; quantity: number; totalPaise: number }>();
  const periodSales = [
    ...monthInvoices.map((d) => ({ document: d, sign: 1 })),
    ...documents.filter((d) => d.kind === "credit_note" && d.status !== "cancelled" && d.date.startsWith(month)
      && !!d.sourceDocumentId && invoicesById.has(d.sourceDocumentId)).map((d) => ({ document: d, sign: -1 })),
  ];
  for (const { document, sign } of periodSales) {
    document.items.forEach((item, index) => {
      const key = item.name.trim() || "Unnamed item";
      const row = itemSales.get(key) ?? { itemName: key, quantity: 0, totalPaise: 0 };
      const amount = document.lineTotals?.[index]?.taxableAmount ?? item.quantity * item.rate;
      row.quantity += sign * item.quantity;
      row.totalPaise += sign * paise(amount);
      itemSales.set(key, row);
    });
  }

  return {
    overdueAging: [...overdueBuckets].map(([bucket, row]) => ({
      bucket: bucket as "1-30" | "31-60" | "61-90" | "90+",
      invoiceCount: row.invoiceCount,
      outstanding: rupees(row.outstandingPaise),
    })),
    salesByCustomer: [...customerSales.values()]
      .map((row) => ({
        customerId: row.customerId,
        customerName: row.customerName,
        invoiceCount: row.invoiceCount,
        total: rupees(row.totalPaise),
      }))
      .sort((a, b) => b.total - a.total || a.customerName.localeCompare(b.customerName)),
    salesByItem: [...itemSales.values()]
      .map((row) => ({ itemName: row.itemName, quantity: Number(row.quantity.toFixed(3)), total: rupees(row.totalPaise) }))
      .sort((a, b) => b.total - a.total || a.itemName.localeCompare(b.itemName)),
  };
}
