import { useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useGetCustomerStatement, useDeleteCustomer, useGetWorkspace } from "@workspace/api-client-react";
import { CompanyBankDetails } from "@/components/company-bank-details";
import { DocumentAttribution } from "@/components/document-attribution";
import { PageHeader, Panel, LoadingRows, ErrorState, Stat, EmptyState } from "@/components/bits";
import { CustomerDialog } from "@/components/dialogs";
import { DocTable } from "@/components/doc-table";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { downloadCsv, errMsg, fmtDate, inr, stateName } from "@/lib/format";
import { customerGstTreatmentLabel, resolveCustomerGstTreatment } from "@/lib/gst-treatment";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Download, Pencil, Plus, Printer, Trash2 } from "lucide-react";

export default function CustomerStatementPage() {
  const { id } = useParams<{ id: string }>();
  const [, nav] = useLocation();
  const qc = useQueryClient();
  const { toast } = useToast();
  const st = useGetCustomerStatement(id, { query: { refetchOnMount: "always", refetchOnWindowFocus: "always", refetchInterval: 60_000 } });
  const ws = useGetWorkspace();
  const del = useDeleteCustomer();
  const [edit, setEdit] = useState(false);
  const [confirm, setConfirm] = useState(false);

  if (st.isLoading || ws.isLoading) return <Panel><LoadingRows rows={6} /></Panel>;
  if (st.isError || ws.isError || !st.data) return <Panel><ErrorState message={errMsg(st.error || ws.error)} onRetry={() => { st.refetch(); ws.refetch(); }} /></Panel>;
  const { customer: c, documents, total, paid, balance } = st.data;

  function exportCsv() {
    downloadCsv(`statement-${c.name.replace(/\W+/g, "-")}.csv`, [
      ["Number", "Kind", "Source invoice", "Date", "Due", "Status", "Total", "Paid", "Balance"],
      ...documents.map((d) => [
        d.number, d.kind, d.sourceDocumentNumber ?? "", d.date, d.kind === "credit_note" ? "" : d.dueDate,
        d.status, d.kind === "credit_note" ? -d.total : d.total, d.paid, d.balance,
      ]),
      [], ["", "", "", "", "", "Totals", total, paid, balance],
    ]);
  }

  return (
    <>
      <Link href="/customers" className="no-print mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />Customers</Link>
      <PageHeader eyebrow="Statement of account" title={c.name}>
        <div className="no-print flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => window.print()} data-testid="button-print-statement"><Printer className="h-4 w-4" />Print</Button>
          <Button variant="outline" size="sm" onClick={exportCsv} data-testid="button-export-statement"><Download className="h-4 w-4" />CSV</Button>
          <Button variant="outline" size="sm" onClick={() => setEdit(true)} data-testid="button-edit-customer"><Pencil className="h-4 w-4" />Edit</Button>
          <Button variant="outline" size="sm" className="text-destructive" onClick={() => setConfirm(true)} data-testid="button-delete-customer"><Trash2 className="h-4 w-4" />Delete</Button>
          <Link href={`/documents/new?kind=invoice&customerId=${c.id}`} className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground" data-testid="link-invoice-customer"><Plus className="h-4 w-4" />Invoice</Link>
        </div>
      </PageHeader>
      <div className="mb-6"><CompanyBankDetails business={ws.data?.business} /></div>

      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <Panel className="h-fit p-5 text-sm">
          <dl className="space-y-3">
            {[["GST treatment", customerGstTreatmentLabel(resolveCustomerGstTreatment(c))], ["GSTIN", c.gstin], ["Phone", c.phone], ["Email", c.email], ["State", c.stateCode ? `${c.stateCode} · ${stateName(c.stateCode)}` : ""], ["Address", c.address]].map(([k, v]) => (
              <div key={k}><dt className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">{k}</dt><dd className="whitespace-pre-line">{v || "—"}</dd></div>
            ))}
          </dl>
        </Panel>
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Invoiced" value={inr(total)} />
            <Stat label="Received" value={inr(paid)} tone="good" />
            <Stat label="Balance" value={inr(balance)} tone="accent" />
          </div>
          <Panel title={`Documents · as of ${fmtDate(new Date().toISOString())}`}>
            {documents.length === 0 ? <EmptyState title="No documents" body="Invoices and quotations for this customer will be listed here." /> : <DocTable docs={documents} showKind />}
          </Panel>
        </div>
      </div>

      {st.data.showAttribution !== false && <div className="mt-6 flex justify-end border-t py-3"><DocumentAttribution /></div>}
      <CustomerDialog open={edit} onOpenChange={setEdit} customer={c} />
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {c.name}?</AlertDialogTitle>
            <AlertDialogDescription>This cannot be undone. Customers with documents may be protected by the server.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep</AlertDialogCancel>
            <AlertDialogAction data-testid="button-confirm-delete" className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => del.mutate({ id: c.id }, {
                onSuccess: () => { qc.invalidateQueries(); toast({ title: "Customer deleted" }); nav("/customers"); },
                onError: (e) => toast({ title: "Could not delete", description: errMsg(e), variant: "destructive" }),
              })}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
