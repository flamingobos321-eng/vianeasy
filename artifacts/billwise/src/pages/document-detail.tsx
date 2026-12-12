import { useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetDocument, useGetPublicDocument, useDocumentAction, useGetWorkspace, useListCustomers, useListDocuments, useGetDocumentPreferences,
  type DocumentActionInputAction,
} from "@workspace/api-client-react";
import { Panel, LoadingRows, ErrorState, StatusPill } from "@/components/bits";
import { DocumentPaper } from "@/components/document-paper";
import { PaymentDialog } from "@/components/dialogs";
import { CreditNoteDialog } from "@/components/credit-note-dialog";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { errMsg, fmtDate, inr, MODE_LABEL, publicUrl, whatsappLink, whatsappTemplateLink } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, ArrowRightLeft, Ban, Copy, FileMinus2, IndianRupee, Link2, MessageCircle, Pencil, Printer, Send } from "lucide-react";

export default function DocumentDetail() {
  const { id } = useParams<{ id: string }>();
  const [, nav] = useLocation();
  const qc = useQueryClient();
  const { toast } = useToast();
  const doc = useGetDocument(id);
  const snapshot = useGetPublicDocument(doc.data?.token ?? "", { query: { enabled: !!doc.data?.token } });
  const ws = useGetWorkspace();
  const preferences = useGetDocumentPreferences();
  const customers = useListCustomers();
  const creditNotesList = useListDocuments({ kind: "credit_note" });
  const action = useDocumentAction();
  const [pay, setPay] = useState(false);
  const [issueCn, setIssueCn] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState<DocumentActionInputAction | null>(null);

  if (doc.isLoading) return <Panel><LoadingRows rows={8} /></Panel>;
  if (doc.isError || !doc.data) return <Panel><ErrorState message={errMsg(doc.error)} onRetry={() => doc.refetch()} /></Panel>;
  const d = doc.data;
  const customer = customers.data?.find((c) => c.id === d.customerId) ?? null;
  const business = ws.data?.business ?? null;
  const isInv = d.kind === "invoice";
  const isQuote = d.kind === "quotation";
  const isCn = d.kind === "credit_note";
  const cancelled = d.status === "cancelled";
  const linkedCreditNotes = isInv ? (creditNotesList.data ?? []).filter((cn) => cn.sourceDocumentId === d.id) : [];
  const remainingCreditable = isInv ? Math.max(0, Number((d.total - (d.credited ?? 0)).toFixed(2))) : 0;
  const invoiceMessage = preferences.data?.plan === "pro"
    ? preferences.data.whatsappTemplates.invoice : undefined;
  const reminderMessage = preferences.data?.plan === "pro"
    ? preferences.data.whatsappTemplates.reminder : undefined;
  const invoiceWhatsapp = isInv && invoiceMessage
    ? whatsappTemplateLink(invoiceMessage, d, customer?.name ?? d.customerName, d.total, customer?.phone, business?.name)
    : whatsappLink(d, customer?.phone, business?.name);
  const reminderWhatsapp = reminderMessage
    ? whatsappTemplateLink(reminderMessage, d, customer?.name ?? d.customerName, d.balance, customer?.phone, business?.name)
    : whatsappTemplateLink("Hello {customer}, a payment of {amount} is due for invoice {invoice}. {link}", d, customer?.name ?? d.customerName, d.balance, customer?.phone, business?.name);

  function run(a: DocumentActionInputAction) {
    setBusy(a);
    action.mutate({ id: d.id, data: { action: a } }, {
      onSuccess: (res) => {
        qc.invalidateQueries();
        const msg = { copy: "Duplicate created", convert: "Converted to invoice", cancel: "Document cancelled", mark_sent: "Marked as shared" }[a];
        toast({ title: msg, description: res.number });
        if ((a === "copy" || a === "convert") && res.id !== d.id) nav(`/documents/${res.id}`);
      },
      onError: (e) => toast({ title: "Action failed", description: errMsg(e), variant: "destructive" }),
      onSettled: () => setBusy(null),
    });
  }

  async function copyLink() {
    try { await navigator.clipboard.writeText(publicUrl(d.token)); toast({ title: "Public link copied", description: "Anyone with the link can view this document." }); }
    catch { toast({ title: "Copy failed", description: publicUrl(d.token), variant: "destructive" }); }
  }

  return (
    <>
      <div className="no-print mb-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <Link href={isQuote ? "/quotations" : "/invoices"} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />{isQuote ? "Quotations" : "Invoices"}</Link>
          <div className="mt-2 flex items-center gap-3">
            <h1 className="num text-2xl font-semibold">{d.number}</h1><StatusPill status={d.status} />
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {d.sentAt ? `Marked shared ${fmtDate(d.sentAt)}` : "Not marked as shared yet"}
            {d.convertedId && <> · <Link href={`/documents/${d.convertedId}`} className="font-semibold text-accent underline-offset-2 hover:underline" data-testid="link-converted">View converted invoice</Link></>}
            {isCn && d.sourceDocumentId && <> · Against <Link href={`/documents/${d.sourceDocumentId}`} className="num font-semibold text-accent underline-offset-2 hover:underline" data-testid="link-source-invoice">{d.sourceDocumentNumber ?? "original invoice"}</Link></>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {isInv && !cancelled && d.balance > 0 && <Button onClick={() => setPay(true)} data-testid="button-record-payment"><IndianRupee className="h-4 w-4" />Record payment</Button>}
          {isInv && !cancelled && remainingCreditable > 0 && d.paid > 0 && <Button variant="outline" onClick={() => setIssueCn(true)} data-testid="button-issue-credit-note"><FileMinus2 className="h-4 w-4" />Issue credit note</Button>}
          {isQuote && !cancelled && !d.convertedId && <Button onClick={() => run("convert")} disabled={!!busy} data-testid="button-convert"><ArrowRightLeft className="h-4 w-4" />{busy === "convert" ? "Converting…" : "Convert to invoice"}</Button>}
          <Button variant="outline" asChild><a href={invoiceWhatsapp} target="_blank" rel="noreferrer" data-testid="link-whatsapp"><MessageCircle className="h-4 w-4" />WhatsApp</a></Button>
          {isInv && !cancelled && d.balance > 0 && <Button variant="outline" asChild><a href={reminderWhatsapp} target="_blank" rel="noreferrer" data-testid="link-whatsapp-reminder"><MessageCircle className="h-4 w-4" />Payment reminder</a></Button>}
          <Button variant="outline" onClick={copyLink} data-testid="button-copy-link"><Link2 className="h-4 w-4" />Copy link</Button>
          <Button variant="outline" disabled={!snapshot.data} onClick={() => window.print()} data-testid="button-print"><Printer className="h-4 w-4" />Print / PDF</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_280px] print:block">
        {snapshot.data
          ? <DocumentPaper doc={d} business={snapshot.data.business} customer={snapshot.data.customer} />
          : <Panel>{snapshot.isError
            ? <ErrorState message={errMsg(snapshot.error)} onRetry={() => snapshot.refetch()} />
            : <LoadingRows rows={8} />}</Panel>}
        <aside className="no-print min-w-0 space-y-4">
          <Panel title="Actions" className="text-sm">
            <div className="grid gap-1 p-2">
              {!cancelled && !isCn && (d.credited ?? 0) === 0 && <Link href={`/documents/${d.id}/edit`} className="flex items-center gap-2 rounded px-3 py-2 hover:bg-secondary" data-testid="link-edit"><Pencil className="h-4 w-4" />Edit</Link>}
              {!isCn && <button className="flex items-center gap-2 rounded px-3 py-2 text-left hover:bg-secondary disabled:opacity-50" disabled={!!busy} onClick={() => run("copy")} data-testid="button-duplicate"><Copy className="h-4 w-4" />{busy === "copy" ? "Duplicating…" : "Duplicate"}</button>}
              {isInv && !cancelled && remainingCreditable > 0 && <button className="flex items-center gap-2 rounded px-3 py-2 text-left hover:bg-secondary disabled:opacity-50" onClick={() => setIssueCn(true)} data-testid="button-action-credit-note"><FileMinus2 className="h-4 w-4" />Issue credit note</button>}
              {!cancelled && <button className="flex items-center gap-2 rounded px-3 py-2 text-left hover:bg-secondary disabled:opacity-50" disabled={!!busy} onClick={() => run("mark_sent")} data-testid="button-mark-sent"><Send className="h-4 w-4" />{d.sentAt ? "Mark shared again" : "Mark as shared"}</button>}
              {!cancelled && <button className="flex items-center gap-2 rounded px-3 py-2 text-left text-destructive hover:bg-destructive/10 disabled:opacity-50" disabled={!!busy} onClick={() => setConfirmCancel(true)} data-testid="button-cancel-doc"><Ban className="h-4 w-4" />Cancel document</button>}
            </div>
            <p className="border-t px-4 py-2 text-[11px] text-muted-foreground">"Shared" is your own record; VianEasy does not confirm delivery. WhatsApp opens with the message ready; you send it.</p>
          </Panel>

          {isInv && linkedCreditNotes.length > 0 && (
            <Panel title="Credit notes">
              <ul className="divide-y divide-dashed">
                {linkedCreditNotes.map((cn) => (
                  <li key={cn.id} className="px-5 py-3 text-sm" data-testid={`row-credit-note-${cn.id}`}>
                    <div className="flex items-center justify-between gap-2">
                      <Link href={`/documents/${cn.id}`} className="num font-semibold text-accent hover:underline">{cn.number}</Link>
                      <span className={`num font-medium ${cn.status === "cancelled" ? "text-muted-foreground line-through" : ""}`}>−{inr(cn.total)}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span className="truncate">{cn.creditReason || "Credit note"}</span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {cn.status === "cancelled" && <StatusPill status={cn.status} />}
                        <span>{fmtDate(cn.date)}</span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          {isInv && (
            <Panel title="Payment history">
              {d.payments.length === 0 ? <p className="px-5 py-4 text-sm text-muted-foreground">No payments yet.</p> : (
                <ul className="divide-y divide-dashed">
                  {d.payments.map((p) => (
                    <li key={p.id} className="px-5 py-3" data-testid={`row-payment-${p.id}`}>
                      <div className="flex justify-between"><span className="num font-semibold">{inr(p.amount)}</span><span className="text-xs text-muted-foreground">{fmtDate(p.date)}</span></div>
                      <div className="text-xs text-muted-foreground">{MODE_LABEL[p.mode]}{p.note ? ` · ${p.note}` : ""}</div>
                    </li>
                  ))}
                </ul>
              )}
              <div className="num flex flex-wrap justify-between gap-2 border-t bg-secondary/40 px-5 py-2 text-xs">
                <span>Paid {inr(d.paid)}</span>
                {(d.credited ?? 0) > 0 && <span>Credited {inr(d.credited)}</span>}
                <span className="font-semibold text-accent">Due {inr(d.balance)}</span>
              </div>
            </Panel>
          )}
        </aside>
      </div>

      {isInv && <PaymentDialog open={pay} onOpenChange={setPay} doc={d} />}
      {isInv && <CreditNoteDialog open={issueCn} onOpenChange={setIssueCn} doc={d} onCreated={(cn) => nav(`/documents/${cn.id}`)} />}
      <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel {d.number}?</AlertDialogTitle>
            <AlertDialogDescription>The number stays in your register marked as cancelled and its balance is removed from what you are owed. Invoices with recorded payments cannot be cancelled—issue a credit note instead.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => run("cancel")} data-testid="button-confirm-cancel">Cancel document</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
