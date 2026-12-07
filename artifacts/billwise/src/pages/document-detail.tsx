import { useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetDocument, useGetPublicDocument, useDocumentAction, useGetWorkspace, useListCustomers,
  type DocumentActionInputAction,
} from "@workspace/api-client-react";
import { Panel, LoadingRows, ErrorState, StatusPill } from "@/components/bits";
import { DocumentPaper } from "@/components/document-paper";
import { PaymentDialog } from "@/components/dialogs";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { errMsg, fmtDate, inr, MODE_LABEL, publicUrl, whatsappLink } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, ArrowRightLeft, Ban, Copy, IndianRupee, Link2, MessageCircle, Pencil, Printer, Send } from "lucide-react";

export default function DocumentDetail() {
  const { id } = useParams<{ id: string }>();
  const [, nav] = useLocation();
  const qc = useQueryClient();
  const { toast } = useToast();
  const doc = useGetDocument(id);
  const snapshot = useGetPublicDocument(doc.data?.token ?? "", { query: { enabled: !!doc.data?.token } });
  const ws = useGetWorkspace();
  const customers = useListCustomers();
  const action = useDocumentAction();
  const [pay, setPay] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState<DocumentActionInputAction | null>(null);

  if (doc.isLoading) return <Panel><LoadingRows rows={8} /></Panel>;
  if (doc.isError || !doc.data) return <Panel><ErrorState message={errMsg(doc.error)} onRetry={() => doc.refetch()} /></Panel>;
  const d = doc.data;
  const customer = customers.data?.find((c) => c.id === d.customerId) ?? null;
  const business = ws.data?.business ?? null;
  const isInv = d.kind === "invoice";
  const cancelled = d.status === "cancelled";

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
          <Link href={isInv ? "/invoices" : "/quotations"} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />{isInv ? "Invoices" : "Quotations"}</Link>
          <div className="mt-2 flex items-center gap-3">
            <h1 className="num text-2xl font-semibold">{d.number}</h1><StatusPill status={d.status} />
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {d.sentAt ? `Marked shared ${fmtDate(d.sentAt)}` : "Not marked as shared yet"}
            {d.convertedId && <> · <Link href={`/documents/${d.convertedId}`} className="font-semibold text-accent underline-offset-2 hover:underline" data-testid="link-converted">View converted invoice</Link></>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {isInv && !cancelled && d.balance > 0 && <Button onClick={() => setPay(true)} data-testid="button-record-payment"><IndianRupee className="h-4 w-4" />Record payment</Button>}
          {!isInv && !cancelled && !d.convertedId && <Button onClick={() => run("convert")} disabled={!!busy} data-testid="button-convert"><ArrowRightLeft className="h-4 w-4" />{busy === "convert" ? "Converting…" : "Convert to invoice"}</Button>}
          <Button variant="outline" asChild><a href={whatsappLink(d, customer?.phone, business?.name)} target="_blank" rel="noreferrer" data-testid="link-whatsapp"><MessageCircle className="h-4 w-4" />WhatsApp</a></Button>
          <Button variant="outline" onClick={copyLink} data-testid="button-copy-link"><Link2 className="h-4 w-4" />Copy link</Button>
          <Button variant="outline" disabled={!snapshot.data} onClick={() => window.print()} data-testid="button-print"><Printer className="h-4 w-4" />Print / PDF</Button>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_280px]">
        {snapshot.data
          ? <DocumentPaper doc={d} business={snapshot.data.business} customer={snapshot.data.customer} />
          : <Panel>{snapshot.isError
            ? <ErrorState message={errMsg(snapshot.error)} onRetry={() => snapshot.refetch()} />
            : <LoadingRows rows={8} />}</Panel>}
        <aside className="no-print space-y-4">
          <Panel title="Actions" className="text-sm">
            <div className="grid gap-1 p-2">
              {!cancelled && <Link href={`/documents/${d.id}/edit`} className="flex items-center gap-2 rounded px-3 py-2 hover:bg-secondary" data-testid="link-edit"><Pencil className="h-4 w-4" />Edit</Link>}
              <button className="flex items-center gap-2 rounded px-3 py-2 text-left hover:bg-secondary disabled:opacity-50" disabled={!!busy} onClick={() => run("copy")} data-testid="button-duplicate"><Copy className="h-4 w-4" />{busy === "copy" ? "Duplicating…" : "Duplicate"}</button>
              {!cancelled && <button className="flex items-center gap-2 rounded px-3 py-2 text-left hover:bg-secondary disabled:opacity-50" disabled={!!busy} onClick={() => run("mark_sent")} data-testid="button-mark-sent"><Send className="h-4 w-4" />{d.sentAt ? "Mark shared again" : "Mark as shared"}</button>}
              {!cancelled && <button className="flex items-center gap-2 rounded px-3 py-2 text-left text-destructive hover:bg-destructive/10 disabled:opacity-50" disabled={!!busy} onClick={() => setConfirmCancel(true)} data-testid="button-cancel-doc"><Ban className="h-4 w-4" />Cancel document</button>}
            </div>
            <p className="border-t px-4 py-2 text-[11px] text-muted-foreground">"Shared" is your own record; VianEasy does not confirm delivery. WhatsApp opens with the message ready; you send it.</p>
          </Panel>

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
              <div className="num flex justify-between border-t bg-secondary/40 px-5 py-2 text-xs"><span>Paid {inr(d.paid)}</span><span className="font-semibold text-accent">Due {inr(d.balance)}</span></div>
            </Panel>
          )}
        </aside>
      </div>

      {isInv && <PaymentDialog open={pay} onOpenChange={setPay} doc={d} />}
      <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel {d.number}?</AlertDialogTitle>
            <AlertDialogDescription>The number stays in your register marked as cancelled and its balance is removed from what you are owed. Documents with payments recorded cannot be cancelled.</AlertDialogDescription>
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
