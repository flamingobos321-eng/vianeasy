import { Link } from "wouter";
import { useListSubscriptionInvoices } from "@workspace/api-client-react";
import { Panel, LoadingRows, ErrorState } from "@/components/bits";
import { errMsg, inr } from "@/lib/format";

export default function SubscriptionBillingHistory() {
  const invoices = useListSubscriptionInvoices({
    query: { refetchOnMount: "always", refetchOnWindowFocus: true, staleTime: 30_000 },
  });
  return (
    <section className="mx-auto max-w-6xl px-5 pt-6" aria-labelledby="subscription-invoices-heading">
      <h2 id="subscription-invoices-heading" className="mb-3 font-display text-2xl font-semibold">Subscription invoices & receipts</h2>
      <Panel className="p-4">
        <p className="mb-3 text-sm text-muted-foreground">VianEasy subscription purchases only—not invoices issued to your customers. These do not use your monthly allowance.</p>
        {invoices.isLoading ? <LoadingRows /> : invoices.isError ? (
          <ErrorState message={errMsg(invoices.error)} onRetry={() => invoices.refetch()} />
        ) : !invoices.data?.length ? (
          <p data-testid="subscription-invoices-empty" className="text-sm">No subscription invoice is available yet. Check the Pro purchase history above; payment records may appear before a tax invoice is issued.</p>
        ) : (
          <ul className="divide-y">
            {invoices.data.map((invoice) => (
              <li key={invoice.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div><p className="font-semibold">{invoice.number}</p><p className="text-sm text-muted-foreground">{invoice.issuedOn} · Pro {invoice.cadence} · Paid</p></div>
                <div className="flex items-center gap-4"><span>{inr(invoice.totalPaise / 100)}</span>
                  <Link href={`/plans/invoices/${invoice.id}`} className="text-sm font-semibold text-primary underline">View / Print / PDF</Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </section>
  );
}
