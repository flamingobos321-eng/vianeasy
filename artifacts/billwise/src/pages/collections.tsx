import { useMemo } from "react";
import { Link } from "wouter";
import { useListCustomers, useListDocuments, useGetWorkspace } from "@workspace/api-client-react";
import { PageHeader, Panel, LoadingRows, ErrorState, EmptyState, Stat, StatusPill } from "@/components/bits";
import { errMsg, fmtDate, inr, today, whatsappLink } from "@/lib/format";
import { HandCoins, MessageCircle } from "lucide-react";

export default function CollectionsPage() {
  const customers = useListCustomers();
  const docs = useListDocuments({ kind: "invoice" });
  const ws = useGetWorkspace();
  const t = today();

  const open = useMemo(() => (docs.data ?? []).filter((d) => d.balance > 0 && d.status !== "cancelled").sort((a, b) => a.dueDate.localeCompare(b.dueDate)), [docs.data]);
  const debtors = useMemo(() => (customers.data ?? []).filter((c) => c.balance > 0).sort((a, b) => b.balance - a.balance), [customers.data]);
  const total = open.reduce((a, d) => a + d.balance, 0);
  const overdue = open.filter((d) => d.dueDate < t).reduce((a, d) => a + d.balance, 0);
  const days = (due: string) => Math.round((new Date(t).getTime() - new Date(due).getTime()) / 86400000);
  const phoneOf = (cid: string) => customers.data?.find((c) => c.id === cid)?.phone;

  return (
    <>
      <PageHeader eyebrow="Udhaar" title="Collections" />
      {docs.isLoading || customers.isLoading ? <Panel><LoadingRows rows={6} /></Panel>
        : docs.isError || customers.isError ? <Panel><ErrorState message={errMsg(docs.error ?? customers.error)} onRetry={() => { docs.refetch(); customers.refetch(); }} /></Panel>
        : open.length === 0 ? <Panel><EmptyState icon={<HandCoins className="h-5 w-5" />} title="All square" body="No unpaid invoices. When customers owe you, they line up here oldest-first." /></Panel>
        : (
          <div className="space-y-4 sm:space-y-6">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
              <Stat label="To collect" value={inr(total)} tone="accent" hint={`${open.length} open invoices`} />
              <Stat label="Overdue" value={inr(overdue)} tone="warn" />
              <Stat label="Debtors" value={String(debtors.length)} />
            </div>
            <div className="grid gap-4 sm:gap-6 lg:grid-cols-[1fr_1.5fr]">
              <Panel title="By customer">
                <ul className="divide-y divide-dashed">
                  {debtors.map((c) => (
                    <li key={c.id}><Link href={`/customers/${c.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-secondary/60 sm:px-5" data-testid={`link-debtor-${c.id}`}>
                      <span className="truncate">{c.name}</span><span className="num shrink-0 font-semibold text-accent">{inr(c.balance)}</span>
                    </Link></li>
                  ))}
                </ul>
              </Panel>
              <Panel title="Open invoices, oldest due first">
                <ul className="divide-y divide-dashed">
                  {open.map((d) => {
                    const late = days(d.dueDate);
                    return (
                      <li key={d.id} className="flex items-center gap-2.5 px-4 py-3 sm:gap-3 sm:px-5" data-testid={`row-open-${d.id}`}>
                        <Link href={`/documents/${d.id}`} className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2"><span className="num font-medium">{d.number}</span><StatusPill status={d.status} /></div>
                          <div className="truncate text-xs text-muted-foreground">{d.customerName} · due {fmtDate(d.dueDate)}{late > 0 ? ` · ${late} days late` : ""}</div>
                        </Link>
                        <span className="num shrink-0 text-sm font-semibold">{inr(d.balance)}</span>
                        <a href={whatsappLink(d, phoneOf(d.customerId), ws.data?.business?.name)} target="_blank" rel="noreferrer" title="Open WhatsApp reminder" className="shrink-0 rounded p-2 text-muted-foreground hover:bg-secondary hover:text-foreground" data-testid={`link-remind-${d.id}`}><MessageCircle className="h-4 w-4" /></a>
                      </li>
                    );
                  })}
                </ul>
              </Panel>
            </div>
          </div>
        )}
    </>
  );
}
