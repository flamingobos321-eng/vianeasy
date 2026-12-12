import { useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useDeleteDocumentDraft, useGetDocumentPreferences, useListCustomers, useListDocumentDrafts,
  type DocumentDraft,
} from "@workspace/api-client-react";
import { PageHeader, Panel, LoadingRows, ErrorState, EmptyState } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { errMsg, fmtDate } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { ArrowRight, FileClock, Trash2 } from "lucide-react";

function draftText(draft: DocumentDraft, key: string) {
  const value = draft.data[key];
  return typeof value === "string" ? value : "";
}

export default function DraftsPage() {
  const drafts = useListDocumentDrafts();
  const customers = useListCustomers();
  const preferences = useGetDocumentPreferences();
  const remove = useDeleteDocumentDraft();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [deleteId, setDeleteId] = useState("");
  const isPro = preferences.data?.plan === "pro";
  const selected = drafts.data?.find((item) => item.id === deleteId);

  function confirmDelete() {
    if (!selected) return;
    remove.mutate({ id: selected.id }, {
      onSuccess: () => {
        qc.invalidateQueries();
        toast({ title: "Draft deleted" });
        setDeleteId("");
      },
      onError: (error) => toast({ title: "Could not delete draft", description: errMsg(error), variant: "destructive" }),
    });
  }

  return (
    <>
      <PageHeader eyebrow="Pro tools" title="Saved drafts">
        <Button asChild variant="outline"><Link href="/documents/new?kind=invoice">New invoice</Link></Button>
        <Button asChild><Link href="/documents/new?kind=quotation">New quotation</Link></Button>
      </PageHeader>
      <Panel>
        {!isPro && <div className="border-b bg-muted/40 px-5 py-3 text-sm text-muted-foreground">
          Your Pro access has ended. You can review or delete saved drafts, and issue them on Free if they do not use Pro-only options. <Link href="/plans" className="font-semibold text-primary underline-offset-2 hover:underline">Upgrade to Pro</Link> to edit and save drafts.
        </div>}
        {drafts.isLoading ? <div className="p-5"><LoadingRows rows={5} /></div>
          : drafts.isError ? <div className="p-5"><ErrorState message={errMsg(drafts.error)} onRetry={() => drafts.refetch()} /></div>
            : !drafts.data?.length ? <EmptyState title="No saved drafts" body="Save an unfinished invoice or quotation to return to it later. Drafts do not receive a final number until you issue them." />
              : <div className="divide-y divide-dashed">
                {drafts.data.map((draft) => {
                  const customer = customers.data?.find((item) => item.id === draftText(draft, "customerId"));
                  const date = draftText(draft, "date");
                  const lines = Array.isArray(draft.data.lines) ? draft.data.lines.length : 0;
                  return (
                    <div key={draft.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4" data-testid={`row-draft-${draft.id}`}>
                      <div className="flex min-w-0 items-start gap-3">
                        <FileClock className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                        <div className="min-w-0">
                          <div className="font-semibold capitalize">{draft.kind} · {customer?.name ?? "No customer selected"}</div>
                          <div className="mt-1 text-xs text-muted-foreground">{date ? `Date ${fmtDate(date)}` : "No date"} · {lines} line{lines === 1 ? "" : "s"} · Updated {fmtDate(draft.updatedAt.slice(0, 10))}</div>
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <Button asChild size="sm"><Link href={`/drafts/${draft.id}/edit`}>Open <ArrowRight className="h-4 w-4" /></Link></Button>
                        <Button variant="outline" size="sm" aria-label={`Delete ${draft.kind} draft`} onClick={() => setDeleteId(draft.id)} data-testid={`button-delete-draft-${draft.id}`}><Trash2 className="h-4 w-4" />Delete</Button>
                      </div>
                    </div>
                  );
                })}
              </div>}
      </Panel>
      <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId("")}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this draft?</AlertDialogTitle>
            <AlertDialogDescription>This permanently removes only the unfinished draft. It does not affect issued invoices or quotations.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>Keep draft</AlertDialogCancel>
            <AlertDialogAction disabled={remove.isPending} onClick={(event) => { event.preventDefault(); confirmDelete(); }} data-testid="button-confirm-delete-draft">
              {remove.isPending ? "Deleting…" : "Delete draft"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
