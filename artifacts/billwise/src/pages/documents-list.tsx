import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { useGetWorkspace, useListDocuments, type ListDocumentsKind } from "@workspace/api-client-react";
import { PageHeader, Panel, LoadingRows, ErrorState, EmptyState } from "@/components/bits";
import { DocTable } from "@/components/doc-table";
import { UsageAlertBanner } from "@/components/usage-notifications";
import { Input } from "@/components/ui/input";
import { errMsg, inr, STATUS_LABEL } from "@/lib/format";
import { FileText, Plus, Search } from "lucide-react";
import { cn } from "@/lib/utils";

const FILTERS: Record<ListDocumentsKind, string[]> = {
  invoice: ["all", "unpaid", "part_paid", "overdue", "paid", "credited", "cancelled"],
  quotation: ["all", "open", "invoiced", "cancelled"],
  credit_note: ["all", "issued", "cancelled"],
};

export default function DocumentsList({ kind }: { kind: ListDocumentsKind }) {
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  useEffect(() => { const t = setTimeout(() => setSearch(q.trim()), 250); return () => clearTimeout(t); }, [q]);
  useEffect(() => { setStatus("all"); setQ(""); }, [kind]);
  const params = useMemo(() => ({ kind, ...(status !== "all" ? { status } : {}), ...(search ? { search } : {}) }), [kind, status, search]);
  const list = useListDocuments(params);
  const ws = useGetWorkspace();
  const docs = list.data ?? [];
  const sum = docs.reduce((a, d) => a + (d.status === "cancelled" ? 0 : d.total), 0);
  const bal = docs.reduce((a, d) => a + (d.status === "cancelled" ? 0 : d.balance), 0);
  const isInv = kind === "invoice";

  return (
    <>
      <PageHeader eyebrow={isInv ? "Sales register" : "Proposals"} title={isInv ? "Invoices" : "Quotations"}>
        {isInv && <Link href="/drafts" className="inline-flex items-center rounded-md border px-3 py-2 text-sm font-medium hover:bg-secondary" data-testid="link-saved-drafts">Saved drafts</Link>}
        <Link href={`/documents/new?kind=${kind}`} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-transform hover:-translate-y-px" data-testid={`link-new-${kind}`}><Plus className="h-4 w-4" />New {isInv ? "invoice" : "quotation"}</Link>
      </PageHeader>
      {(kind === "invoice" || kind === "quotation") && (
        <UsageAlertBanner kind={kind} businessId={ws.data?.business?.id} className="mb-4" />
      )}
      <Panel>
        <div className="flex flex-col gap-3 border-b px-4 py-3 md:flex-row md:items-center">
          <div className="flex flex-1 items-center gap-2">
            <Search className="h-4 w-4 text-muted-foreground" />
            <Input data-testid="input-search-documents" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search number or customer" className="border-0 bg-transparent shadow-none focus-visible:ring-0" />
          </div>
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
            {FILTERS[kind].map((s) => (
              <button key={s} onClick={() => setStatus(s)} data-testid={`filter-${s}`}
                className={cn("whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition-colors", status === s ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-secondary")}>
                {s === "all" ? "All" : STATUS_LABEL[s]}
              </button>
            ))}
          </div>
        </div>
        {list.isLoading ? <LoadingRows /> : list.isError ? <ErrorState message={errMsg(list.error)} onRetry={() => list.refetch()} />
          : docs.length === 0 ? (
            <EmptyState icon={<FileText className="h-5 w-5" />} title={search || status !== "all" ? "Nothing matches" : `No ${isInv ? "invoices" : "quotations"} yet`}
              body={search || status !== "all" ? "Try a different search or filter." : isInv ? "Raise an invoice and its balance starts tracking straight away." : "Quote a price, then convert it to an invoice with one click."}>
              {!search && status === "all" && <Link href={`/documents/new?kind=${kind}`} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Create one</Link>}
            </EmptyState>
          ) : (
            <>
              <DocTable docs={docs} />
              <div className="num flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t bg-secondary/40 px-4 py-2.5 text-xs sm:justify-end sm:gap-6 sm:px-5">
                <span>{docs.length} shown</span><span>Total {inr(sum)}</span>{isInv && <span className="font-semibold text-accent">Balance {inr(bal)}</span>}
              </div>
            </>
          )}
      </Panel>
    </>
  );
}
