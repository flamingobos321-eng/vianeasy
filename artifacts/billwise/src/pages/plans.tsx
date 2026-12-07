import { useGetSubscription } from "@workspace/api-client-react";
import { PageHeader, Panel, LoadingRows, ErrorState } from "@/components/bits";
import { Progress } from "@/components/ui/progress";
import { errMsg, fmtMonth } from "@/lib/format";
import { Check, PlugZap } from "lucide-react";

export default function PlansPage() {
  const sub = useGetSubscription();
  const s = sub.data;
  return (
    <>
      <PageHeader eyebrow="Plan & usage" title={s ? (s.plan === "pro" ? "Pro plan" : "Free plan") : "Plan"} />
      {sub.isLoading ? <Panel><LoadingRows /></Panel> : sub.isError || !s ? <Panel><ErrorState message={errMsg(sub.error)} onRetry={() => sub.refetch()} /></Panel> : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title={`Usage · ${fmtMonth(s.period.slice(0, 7))}`} className="h-fit">
            <div className="space-y-6 p-5">
              {[["Invoices", s.invoiceUsage], ["Quotations", s.quotationUsage]].map(([l, u]) => (
                <div key={l as string}>
                  <div className="mb-2 flex justify-between text-sm"><span>{l}</span><span className="num" data-testid={`text-usage-${(l as string).toLowerCase()}`}>{u} / {s.limit}</span></div>
                  <Progress value={Math.min(100, ((u as number) / Math.max(1, s.limit)) * 100)} />
                  {(u as number) >= s.limit && <p className="mt-1 text-xs text-accent">Limit reached for this month. New ones open up next month.</p>}
                </div>
              ))}
              <p className="text-xs text-muted-foreground">Limits reset each calendar month. Customers, payments and edits are never limited.</p>
            </div>
          </Panel>
          <div className="space-y-4">
            <Panel className="p-5">
              <div className="flex items-baseline justify-between"><h3 className="font-display text-2xl font-semibold">Free</h3>{s.plan === "free" && <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] uppercase text-primary-foreground">Current</span>}</div>
              <ul className="mt-3 space-y-1.5 text-sm">
                {[`${s.limit} invoices and ${s.limit} quotations a month`, "All GST types, payments, statements", "Reports and CSV export"].map((x) => <li key={x} className="flex gap-2"><Check className="h-4 w-4 text-accent" />{x}</li>)}
              </ul>
            </Panel>
            <Panel className="border-dashed p-5">
              <h3 className="font-display text-2xl font-semibold">Pro</h3>
              <div className="mt-3 flex gap-3 rounded-md bg-secondary p-3 text-sm" data-testid="text-provider-notice">
                <PlugZap className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                <span>A payment provider is not connected, so Pro cannot be purchased or activated right now. Nothing will be charged, and there is no upgrade button on purpose.</span>
              </div>
            </Panel>
          </div>
        </div>
      )}
    </>
  );
}
