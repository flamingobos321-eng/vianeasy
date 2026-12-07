import { Link, useParams } from "wouter";
import { useGetSubscriptionInvoice } from "@workspace/api-client-react";
import { Panel, LoadingRows, ErrorState } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { SubscriptionInvoicePaper } from "@/components/subscription-invoice-paper";
import { errMsg } from "@/lib/format";

export default function SubscriptionInvoicePage() {
  const { id = "" } = useParams<{ id: string }>();
  const invoice = useGetSubscriptionInvoice(id, { query: { refetchOnMount: "always" } });
  return (
    <main className="p-4 sm:p-6">
      <div className="no-print mx-auto mb-5 flex max-w-3xl flex-wrap items-center justify-between gap-3">
        <Link href="/plans" className="text-primary underline">Back to plans & billing history</Link>
        <Button onClick={() => window.print()} disabled={!invoice.data} data-testid="print-subscription-invoice">Print / Save as PDF</Button>
      </div>
      {invoice.isLoading ? <Panel><LoadingRows /></Panel> : invoice.isError || !invoice.data ? (
        <Panel><ErrorState message={errMsg(invoice.error)} onRetry={() => invoice.refetch()} /></Panel>
      ) : <SubscriptionInvoicePaper invoice={invoice.data} />}
    </main>
  );
}
