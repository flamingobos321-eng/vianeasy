import { Link } from "wouter";
import type { Activity, Dashboard } from "@workspace/api-client-react";
import { Panel, Stat, EmptyState } from "@/components/bits";
import { DocTable } from "@/components/doc-table";
import { fmtDate, fmtMonth, inr, inr0 } from "@/lib/format";
import { FileText, ArrowUpRight } from "lucide-react";

const linkCls = "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-primary transition-colors hover:bg-[hsl(203_80%_96%)]";

export function DashboardView({ dash, activity, demo }: { dash: Dashboard; activity?: Activity[]; demo?: boolean }) {
  const collectedPct = dash.totalInvoiced > 0 ? (dash.collected / dash.totalInvoiced) * 100 : 0;
  const maxMonthly = Math.max(1, ...dash.monthly.map((m) => Math.max(m.invoiced, m.collected)));
  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4 rise">
        <Stat label="Outstanding" value={inr(dash.outstanding)} tone="accent" hint={`${dash.topDebtors.length} customer${dash.topDebtors.length === 1 ? "" : "s"} owe you`} />
        <Stat label="Overdue" value={inr(dash.overdue)} tone="warn" hint="Past due date" />
        <Stat label="Collected" value={inr(dash.collected)} tone="good" hint={`${collectedPct.toFixed(1)}% of invoiced`} />
        <Stat label="Invoiced" value={inr(dash.totalInvoiced)} hint={`${dash.invoiceCount} invoices · ${dash.quotationCount} quotes · ${dash.customerCount} customers`} />
      </div>

      <div className="surface flex flex-col gap-2.5 px-4 py-3.5 sm:flex-row sm:items-center sm:gap-6 sm:px-5 sm:py-4 rise" style={{ animationDelay: ".05s" }}>
        <div className="shrink-0 text-[13px] font-medium text-muted-foreground">Collection progress</div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-secondary sm:flex-1">
          <div className="h-full rounded-full bg-gradient-to-r from-[hsl(203_95%_33%)] to-[hsl(191_80%_55%)] transition-all duration-700" style={{ width: `${Math.min(100, collectedPct)}%` }} />
        </div>
        <div className="num shrink-0 text-sm font-semibold">{collectedPct.toFixed(1)}%<span className="ml-1.5 font-normal text-muted-foreground">collected</span></div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
        <Panel title="Recent documents" action={!demo && <Link href="/invoices" className={linkCls}>All invoices <ArrowUpRight className="h-3.5 w-3.5" /></Link>}>
          {dash.recentDocuments.length === 0 ? (
            <EmptyState icon={<FileText className="h-5 w-5" />} title="Nothing billed yet" body="Your first invoice will appear here, along with its balance.">
              {!demo && <Link href="/documents/new?kind=invoice" className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground" data-testid="link-first-invoice">Raise first invoice</Link>}
            </EmptyState>
          ) : <DocTable docs={dash.recentDocuments} linkable={!demo} showKind compact />}
        </Panel>

        <Panel title="Who owes you" action={!demo && <Link href="/collections" className={linkCls}>Collections <ArrowUpRight className="h-3.5 w-3.5" /></Link>}>
          {dash.topDebtors.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No one owes you anything right now.</p>
          ) : (
            <ul className="divide-y">
              {dash.topDebtors.map((c) => {
                const pct = c.invoiced > 0 ? (c.balance / c.invoiced) * 100 : 0;
                const inner = (
                  <div className="flex items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-muted text-xs font-semibold text-[hsl(206_88%_19%)]">{c.name.slice(0, 2).toUpperCase()}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-3"><span className="truncate text-sm font-medium">{c.name}</span><span className="num text-sm font-semibold">{inr(c.balance)}</span></div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary/70" style={{ width: `${Math.min(100, pct)}%` }} /></div>
                        <span className="num w-10 text-right text-[11px] text-muted-foreground">{pct.toFixed(0)}%</span>
                      </div>
                    </div>
                  </div>
                );
                return (
                  <li key={c.id} data-testid={`row-debtor-${c.id}`}>
                    {demo ? <div className="px-5 py-3">{inner}</div> : <Link href={`/customers/${c.id}`} className="block px-5 py-3 transition-colors hover:bg-[hsl(203_80%_97%)]">{inner}</Link>}
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
        <Panel title="Month by month">
          {dash.monthly.length === 0 ? <p className="p-6 text-sm text-muted-foreground">Monthly totals appear once you start billing.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b bg-muted/60 text-left text-[11px] uppercase tracking-[0.06em] text-muted-foreground"><th className="px-3.5 py-2.5 font-semibold sm:px-5">Month</th><th className="px-2 py-2.5 text-right font-semibold sm:px-0">Invoiced</th><th className="px-3.5 py-2.5 text-right font-semibold sm:px-0">Collected</th><th className="hidden w-44 px-5 py-2.5 sm:table-cell" /></tr></thead>
                <tbody>
                  {dash.monthly.map((m) => (
                    <tr key={m.month} className="border-b border-border/70 last:border-0">
                      <td className="px-3.5 py-3 font-medium sm:px-5">{fmtMonth(m.month)}</td>
                      <td className="num px-2 py-3 text-right sm:px-0">{inr0(m.invoiced)}</td>
                      <td className="num px-3.5 py-3 text-right sm:px-0">{inr0(m.collected)}</td>
                      <td className="hidden px-5 py-3 sm:table-cell">
                        <div className="space-y-1">
                          <div className="h-1.5 rounded-full bg-[hsl(206_88%_19%)]/80" style={{ width: `${(m.invoiced / maxMonthly) * 100}%` }} />
                          <div className="h-1.5 rounded-full bg-[hsl(191_80%_55%)]" style={{ width: `${(m.collected / maxMonthly) * 100}%` }} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
        {activity && (
          <Panel title="Activity">
            {activity.length === 0 ? <p className="p-6 text-sm text-muted-foreground">Actions you take will be logged here.</p> : (
              <ol className="relative max-h-[360px] overflow-y-auto px-5 py-4">
                {activity.slice(0, 20).map((a) => (
                  <li key={a.id} className="relative border-l pb-4 pl-5 last:pb-0" data-testid={`activity-${a.id}`}>
                    <span className="absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-card bg-primary ring-1 ring-border" />
                    <div className="text-sm leading-snug">{a.text}</div>
                    <div className="mt-0.5 text-xs text-muted-foreground">{fmtDate(a.date)}</div>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        )}
      </div>
    </div>
  );
}
