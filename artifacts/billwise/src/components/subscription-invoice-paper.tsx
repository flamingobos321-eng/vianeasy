import type { SubscriptionInvoice } from "@workspace/api-client-react";
import { inr } from "@/lib/format";

/** Render only saved invoice fields; never current workspace or pricing data. */
export function SubscriptionInvoicePaper({ invoice }: { invoice: SubscriptionInvoice }) {
  const money = (value: number) => inr(value / 100);
  return (
    <article className="print-sheet mx-auto max-w-3xl space-y-6 rounded-xl border bg-white p-6 text-slate-900 sm:p-10" data-testid="subscription-invoice-paper">
      <header className="flex flex-wrap justify-between gap-4 border-b pb-5">
        <div><h1 className="text-2xl font-bold">Tax invoice & payment receipt</h1><p>VianEasy Pro subscription</p></div>
        <div><p className="font-mono font-bold">{invoice.number}</p><p>Invoice date: {invoice.issuedOn}</p><p>Paid · {invoice.currency}</p></div>
      </header>
      <div className="grid gap-6 sm:grid-cols-2">
        <section><h2 className="mb-2 font-bold">Supplier</h2><p>{invoice.seller.name}</p><p className="whitespace-pre-line">{invoice.seller.address}</p><p>GSTIN: {invoice.seller.gstin}</p><p>State code: {invoice.seller.stateCode}</p></section>
        <section><h2 className="mb-2 font-bold">Bill to</h2><p>{invoice.buyer.name}</p><p className="whitespace-pre-line">{invoice.buyer.address}</p><p>{invoice.buyer.gstin ? `GSTIN: ${invoice.buyer.gstin}` : "Unregistered recipient"}</p><p>State code: {invoice.buyer.stateCode}</p></section>
      </div>
      <section className="space-y-1">
        <h2 className="font-bold">VianEasy Pro · {invoice.cadence === "yearly" ? "One year, paid upfront" : "One month"}</h2>
        <p className="text-sm">Service period (UTC): {invoice.serviceStart} to {invoice.serviceEnd} (end exclusive)</p>
        <p>SAC: {invoice.sac} · Place of supply: India, state code {invoice.placeOfSupplyStateCode}</p>
        <p>Reverse charge: {invoice.reverseCharge ? "Yes" : "No"}</p>
      </section>
      <dl className="ml-auto max-w-sm space-y-2">
        <div className="flex justify-between gap-4"><dt>Taxable subscription value</dt><dd>{money(invoice.basePaise)}</dd></div>
        {invoice.placeOfSupplyStateCode === invoice.seller.stateCode ? <>
          <div className="flex justify-between gap-4"><dt>CGST {invoice.rateBasisPoints / 200}%</dt><dd>{money(invoice.cgstPaise)}</dd></div>
          <div className="flex justify-between gap-4"><dt>SGST {invoice.rateBasisPoints / 200}%</dt><dd>{money(invoice.sgstPaise)}</dd></div>
        </> : <div className="flex justify-between gap-4"><dt>IGST {invoice.rateBasisPoints / 100}%</dt><dd>{money(invoice.igstPaise)}</dd></div>}
        <div className="flex justify-between gap-4 border-t pt-3 text-lg font-bold"><dt>Total paid</dt><dd>{money(invoice.totalPaise)}</dd></div>
        <div className="flex justify-between gap-4"><dt>Balance due</dt><dd>{money(0)}</dd></div>
      </dl>
      <section className="border-t pt-4 text-sm">
        <h2 className="font-bold">Payment acknowledgement</h2>
        <p className="break-all">{invoice.paymentProvider === "cashfree" ? "Cashfree" : "Razorpay"} payment: {invoice.paymentId}</p>
        <p>Captured (UTC): {invoice.paymentCapturedAt}</p>
        <p>Terms version: {invoice.policyVersion} · Manual renewal; no automatic debit.</p>
        <p className="mt-3">Support: hello@viantechnovations.com</p>
        <p>This is VianEasy’s subscription invoice, not a customer document issued by your business. Later refunds or tax adjustments are recorded separately.</p>
        <p>Issued electronically. No handwritten or digital signature is represented on this document.</p>
      </section>
    </article>
  );
}
