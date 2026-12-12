import { useState } from "react";
import { useLocation } from "wouter";
import { useGetReports } from "@workspace/api-client-react";
import { PageHeader, Panel, LoadingRows, ErrorState, Stat, EmptyState } from "@/components/bits";
import { DocTable } from "@/components/doc-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { downloadCsv, errMsg, fmtMonth, inr, thisMonth } from "@/lib/format";
import { documentClassLabel } from "@/lib/gst-treatment";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { GstReportSection } from "@/pages/gst-filing";
import { Download } from "lucide-react";
import { Link } from "wouter";

export default function ReportsPage() {
  const [location] = useLocation();
  const [month, setMonth] = useState(thisMonth());
  const [reportView, setReportView] = useState<"overview" | "gst">(location === "/gst-filing" ? "gst" : "overview");
  const rep = useGetReports({ month });
  const r = rep.data;

  function exportCsv() {
    if (!r) return;
    downloadCsv(`vianeasy-register-${r.month}.csv`, [
      ["Number", "Kind", "Document class", "Source invoice", "Date", "Due", "Customer", "Tax type", "Taxable", "CGST", "SGST/UTGST", "IGST", "Total", "Paid", "Balance", "Status", "Reverse charge", "State tax label", "Discount (already applied)", "Reason"],
      ...r.documents.map((d) => {
        const sign = d.kind === "credit_note" ? -1 : 1;
        return [
          d.number, d.kind, documentClassLabel(d), d.sourceDocumentNumber ?? "", d.date, d.kind === "credit_note" ? "" : d.dueDate,
          d.customerName, d.taxType, sign * d.subtotal, sign * d.cgst, sign * d.sgst, sign * d.igst, sign * d.total,
          d.paid, d.balance, d.status, d.reverseCharge ? "Yes - GST payable by recipient" : "No",
          d.stateTaxLabel ?? "SGST", d.discountTotal ?? 0, d.creditReason ?? "",
        ];
      }),
    ]);
  }
  const hasProReports = !!r?.overdueAging;
  function exportCustomerSalesCsv() {
    if (!r?.salesByCustomer) return;
    downloadCsv(`vianeasy-sales-by-customer-${r.month}.csv`, [
      ["Customer", "Invoices", "Net taxable sales"],
      ...r.salesByCustomer.map((row) => [row.customerName, row.invoiceCount, row.total]),
    ]);
  }
  function exportItemSalesCsv() {
    if (!r?.salesByItem) return;
    downloadCsv(`vianeasy-sales-by-item-${r.month}.csv`, [
      ["Item", "Quantity", "Net taxable sales"],
      ...r.salesByItem.map((row) => [row.itemName, row.quantity, row.total]),
    ]);
  }

  return (
    <>
      <PageHeader eyebrow="Reports" title={fmtMonth(month)}>
        <Input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className="w-44" data-testid="input-report-month" />
        {reportView === "overview" && <Button variant="outline" onClick={exportCsv} disabled={!r || r.documents.length === 0} data-testid="button-export-csv"><Download className="h-4 w-4" />Export CSV</Button>}
      </PageHeader>
      <Tabs value={reportView} onValueChange={(value) => setReportView(value as typeof reportView)} className="space-y-4">
        <TabsList aria-label="Report sections" data-testid="tabs-reports-sections">
          <TabsTrigger value="overview" data-testid="tab-monthly-overview">Monthly overview</TabsTrigger>
          <TabsTrigger value="gst" data-testid="tab-gst-report">GST report</TabsTrigger>
        </TabsList>
        <TabsContent value="overview">
          {rep.isLoading ? <Panel><LoadingRows rows={6} /></Panel> : rep.isError || !r ? <Panel><ErrorState message={errMsg(rep.error)} onRetry={() => rep.refetch()} /></Panel> : (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6">
                <Stat label="Invoiced" value={inr(r.invoiced)} />
                <Stat label="Taxable" value={inr(r.taxable)} />
                <Stat label="GST charged" value={inr(r.tax)} />
                <Stat label="Collected" value={inr(r.collected)} tone="good" />
                <Stat label="Outstanding" value={inr(r.outstanding)} tone="accent" />
                <Stat label="Overdue" value={inr(r.overdue)} tone="warn" />
              </div>
              <p className="text-xs text-muted-foreground">Invoiced, taxable value, and GST charged are net of active credit notes dated in this month. GST charged excludes reverse-charge tax payable directly by recipients.</p>
              <Panel title="Monthly summary">
                {r.monthly.length === 0 ? <p className="p-5 text-sm text-muted-foreground">No history yet.</p> : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[420px] text-sm">
                      <thead><tr className="border-b text-left text-[11px] uppercase tracking-[0.12em] text-muted-foreground"><th className="px-3.5 py-2 sm:px-5">Month</th><th className="px-2 py-2 text-right sm:px-0">Invoiced</th><th className="px-2 py-2 text-right sm:px-0">Collected</th><th className="px-3.5 py-2 text-right sm:px-5">Rate</th></tr></thead>
                      <tbody>
                        {r.monthly.map((m) => (
                          <tr key={m.month} className={`border-b border-dashed last:border-0 ${m.month === month ? "bg-secondary/60" : ""}`}>
                            <td className="px-3.5 py-2.5 sm:px-5"><button className="hover:text-accent" onClick={() => setMonth(m.month)} data-testid={`button-select-month-${m.month}`}>{fmtMonth(m.month)}</button></td>
                            <td className="num px-2 py-2.5 text-right sm:px-0">{inr(m.invoiced)}</td>
                            <td className="num px-2 py-2.5 text-right sm:px-0">{inr(m.collected)}</td>
                            <td className="num px-3.5 py-2.5 text-right sm:px-5">{m.invoiced > 0 ? `${((m.collected / m.invoiced) * 100).toFixed(1)}%` : "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Panel>
              {hasProReports ? (
                <div className="grid gap-4 xl:grid-cols-2">
                  <Panel title="Overdue aging">
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead><tr className="border-b text-left text-[11px] uppercase tracking-wider text-muted-foreground"><th className="px-4 py-2">Days overdue</th><th className="px-2 py-2 text-right">Invoices</th><th className="px-4 py-2 text-right">Outstanding</th></tr></thead>
                        <tbody>{r.overdueAging?.map((row) => <tr key={row.bucket} className="border-b border-dashed last:border-0">
                          <td className="px-4 py-2.5">{row.bucket}</td><td className="num px-2 py-2.5 text-right">{row.invoiceCount}</td><td className="num px-4 py-2.5 text-right">{inr(row.outstanding)}</td>
                        </tr>)}</tbody>
                      </table>
                    </div>
                  </Panel>
                  <Panel title="Sales by customer" action={<Button size="sm" variant="outline" onClick={exportCustomerSalesCsv} disabled={!r.salesByCustomer?.length} data-testid="button-export-customer-sales"><Download className="h-4 w-4" />CSV</Button>}>
                    {!r.salesByCustomer?.length ? <p className="px-5 py-4 text-sm text-muted-foreground">No sales for this month.</p> : <div className="max-h-72 overflow-auto">
                      <table className="w-full text-sm"><thead><tr className="border-b text-left text-[11px] uppercase tracking-wider text-muted-foreground"><th className="px-4 py-2">Customer</th><th className="px-2 py-2 text-right">Invoices</th><th className="px-4 py-2 text-right">Net taxable sales</th></tr></thead>
                        <tbody>{r.salesByCustomer.map((row) => <tr key={row.customerId} className="border-b border-dashed last:border-0"><td className="px-4 py-2.5">{row.customerName}</td><td className="num px-2 py-2.5 text-right">{row.invoiceCount}</td><td className="num px-4 py-2.5 text-right">{inr(row.total)}</td></tr>)}</tbody>
                      </table>
                    </div>}
                  </Panel>
                  <Panel title="Sales by item" action={<Button size="sm" variant="outline" onClick={exportItemSalesCsv} disabled={!r.salesByItem?.length} data-testid="button-export-item-sales"><Download className="h-4 w-4" />CSV</Button>}>
                    {!r.salesByItem?.length ? <p className="px-5 py-4 text-sm text-muted-foreground">No item sales for this month.</p> : <div className="max-h-72 overflow-auto">
                      <table className="w-full text-sm"><thead><tr className="border-b text-left text-[11px] uppercase tracking-wider text-muted-foreground"><th className="px-4 py-2">Item</th><th className="px-2 py-2 text-right">Quantity</th><th className="px-4 py-2 text-right">Net taxable sales</th></tr></thead>
                        <tbody>{r.salesByItem.map((row) => <tr key={row.itemName} className="border-b border-dashed last:border-0"><td className="px-4 py-2.5">{row.itemName}</td><td className="num px-2 py-2.5 text-right">{row.quantity}</td><td className="num px-4 py-2.5 text-right">{inr(row.total)}</td></tr>)}</tbody>
                      </table>
                    </div>}
                  </Panel>
                </div>
              ) : <Panel title="Pro reports"><div className="flex flex-wrap items-center justify-between gap-3 p-5 text-sm">
                <p className="text-muted-foreground">Overdue aging, sales by customer, sales by item, and CSV exports are available on Pro and during the seven-day Pro trial.</p>
                <Button asChild variant="outline"><Link href="/plans">See Pro plans</Link></Button>
              </div></Panel>}
              <Panel title={`Documents in ${fmtMonth(month)}`}>
                {r.documents.length === 0 ? <EmptyState title="Quiet month" body="No documents dated in this month." /> : <DocTable docs={r.documents} showKind />}
              </Panel>
            </div>
          )}
        </TabsContent>
        <TabsContent value="gst">
          <GstReportSection month={month} />
        </TabsContent>
      </Tabs>
    </>
  );
}
