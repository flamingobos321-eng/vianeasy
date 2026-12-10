import { useLocation } from "wouter";
import type { Document } from "@workspace/api-client-react";
import { StatusPill } from "@/components/bits";
import { fmtDate, inr } from "@/lib/format";

export function DocTable({ docs, linkable = true, showKind, compact = false }: { docs: Document[]; linkable?: boolean; showKind?: boolean; compact?: boolean }) {
  const [, nav] = useLocation();
  return (
    <>
      {/* Mobile card list */}
      <ul className="divide-y divide-border/70 md:hidden">
        {docs.map((d) => {
          const hasBalance = d.kind === "invoice" && d.balance > 0 && d.status !== "cancelled";
          return (
            <li
              key={d.id}
              data-testid={`card-doc-${d.id}`}
              onClick={linkable ? () => nav(`/documents/${d.id}`) : undefined}
              className={`px-4 py-3.5 transition-colors ${linkable ? "cursor-pointer active:bg-[hsl(203_80%_97%)]" : ""}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="num text-sm font-semibold text-[hsl(206_88%_19%)]">{d.number}</span>
                    {showKind && (
                      <span className="rounded bg-muted px-1.5 py-0.5 font-sans text-[10px] uppercase tracking-wider text-muted-foreground">
                        {d.kind === "quotation" ? "Quote" : d.kind === "credit_note" ? "CN" : "Inv"}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 truncate text-sm font-medium text-foreground">{d.customerName}</div>
                </div>
                <StatusPill status={d.status} className="shrink-0" />
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2 text-xs">
                <span className="text-muted-foreground">
                  {fmtDate(d.date)}
                  {!compact && d.kind !== "credit_note" && ` · Due ${fmtDate(d.dueDate)}`}
                </span>
                <div className="num text-right">
                  <span className="font-semibold text-foreground">{d.kind === "credit_note" ? `−${inr(d.total)}` : inr(d.total)}</span>
                  {hasBalance && (
                    <span className="ml-2 font-semibold text-accent">Due {inr(d.balance)}</span>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {/* Desktop table */}
      <div className="hidden overflow-x-auto md:block">
        <table className={`w-full text-sm [&_th]:whitespace-nowrap [&_td]:whitespace-nowrap ${compact ? "min-w-[460px] [&_th]:px-2.5 [&_td]:px-2.5" : "min-w-[860px] [&_th]:px-4 [&_td]:px-4"}`}>
          <thead>
            <tr className="border-b bg-muted/60 text-left text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
              <th className={`${compact ? "pl-4" : "px-5"} py-2.5 font-semibold`}>Number</th>
              <th className="py-2.5 font-semibold">Customer</th>
              {!compact && <th className="py-2.5 font-semibold">Date</th>}
              {!compact && <th className="py-2.5 font-semibold">Due</th>}
              <th className="py-2.5 font-semibold">Status</th>
              <th className="py-2.5 text-right font-semibold">Total</th>
              <th className={`${compact ? "pr-4" : "px-5"} py-2.5 text-right font-semibold`}>Balance</th>
            </tr>
          </thead>
          <tbody>
            {docs.map((d) => (
              <tr key={d.id} data-testid={`row-doc-${d.id}`}
                onClick={linkable ? () => nav(`/documents/${d.id}`) : undefined}
                className={`border-b border-border/70 last:border-0 transition-colors ${linkable ? "cursor-pointer hover:bg-[hsl(203_80%_97%)]" : ""}`}>
                <td className={`num ${compact ? "pl-4" : "px-5"} py-3 font-semibold text-[hsl(206_88%_19%)]`}>
                  {d.number}
                  {showKind && <span className="ml-1.5 rounded bg-muted px-1.5 py-0.5 font-sans text-[10px] uppercase tracking-wider text-muted-foreground">{d.kind === "quotation" ? "Quote" : d.kind === "credit_note" ? "CN" : "Inv"}</span>}
                </td>
                <td className={`${compact ? "max-w-[140px]" : "max-w-[200px]"} truncate py-3`}>{d.customerName}</td>
                {!compact && <td className="py-3 text-muted-foreground">{fmtDate(d.date)}</td>}
                {!compact && <td className="py-3 text-muted-foreground">{d.kind === "credit_note" ? "—" : fmtDate(d.dueDate)}</td>}
                <td className="py-3"><StatusPill status={d.status} /></td>
                <td className="num py-3 text-right">{d.kind === "credit_note" ? `−${inr(d.total)}` : inr(d.total)}</td>
                <td className={`num ${compact ? "pr-4" : "px-5"} py-3 text-right ${d.kind === "invoice" && d.balance > 0 && d.status !== "cancelled" ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{d.kind === "invoice" ? inr(d.balance) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
