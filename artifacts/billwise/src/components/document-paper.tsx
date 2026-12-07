import type { Business, CustomerInput, Document } from "@workspace/api-client-react";
import { basePath, fmtDate, inr, stateName, TAX_LABEL, MODE_LABEL } from "@/lib/format";
import { StatusPill } from "@/components/bits";
import { CompanyBankDetails } from "./company-bank-details";
import { DocumentAttribution } from "./document-attribution";
import styles from "./document-templates.module.css";

type BizLike = Partial<Business> & { name: string };

/** The printable sheet. Used by detail, public view and demo. */
export function DocumentPaper({ doc, business, customer }: { doc: Document; business?: BizLike | null; customer?: CustomerInput | null }) {
  const isQuote = doc.kind === "quotation";
  const upiLink = business?.upiId && !isQuote && doc.balance > 0
    ? `upi://pay?pa=${encodeURIComponent(business.upiId)}&pn=${encodeURIComponent(business.name)}&am=${doc.balance.toFixed(2)}&cu=INR&tn=${encodeURIComponent(doc.number)}`
    : null;
  return (
    <article className={`${styles.sheet} print-sheet relative mx-auto max-w-[820px] overflow-hidden rounded-lg border bg-card text-card-foreground shadow-[0_30px_60px_-40px_hsl(228_40%_14%/.5)]`} data-template={doc.presentation?.template ?? "standard"} data-testid="doc-paper">
      <div data-document-accent className="h-1.5 bg-[linear-gradient(90deg,hsl(var(--primary))_0_70%,hsl(var(--accent))_70%)]" />
      {doc.status === "cancelled" && (
        <div className="stamp pointer-events-none absolute right-10 top-24 rounded px-4 py-1 font-display text-2xl font-bold uppercase text-accent/70">Cancelled</div>
      )}
      {doc.status === "paid" && (
        <div className="stamp pointer-events-none absolute right-10 top-24 rounded px-4 py-1 font-display text-2xl font-bold uppercase text-[hsl(160_45%_30%)]/70">Paid</div>
      )}
      <div data-document-header data-document-section className="grid gap-6 p-6 sm:grid-cols-2 sm:p-10">
        <div>
          {business?.logoUrl && <img src={`${basePath}${business.logoUrl}`} alt={`${business.name} logo`} className="mb-4 max-h-20 max-w-[220px] object-contain object-left" loading="eager" data-testid="image-document-business-logo" />}
          <div data-business-name className="font-display text-2xl font-semibold">{business?.name ?? "—"}</div>
          <div className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{business?.address}</div>
          <div className="mt-2 space-y-0.5 text-xs text-muted-foreground">
            {business?.gstin && <div>GSTIN <span className="num text-foreground">{business.gstin}</span></div>}
            {business?.stateCode && <div>State {business.stateCode} · {stateName(business.stateCode)}</div>}
            {(business?.phone || business?.email) && <div>{[business?.phone, business?.email].filter(Boolean).join(" · ")}</div>}
          </div>
        </div>
        <div className="sm:text-right">
          <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent">{isQuote ? "Quotation" : doc.taxType === "no_gst" ? "Invoice" : "Tax invoice"}</div>
          <div className="num mt-1 text-2xl font-semibold" data-testid="text-doc-number">{doc.number}</div>
          <div className="mt-2 text-sm"><span className="text-muted-foreground">Date</span> {fmtDate(doc.date)}</div>
          <div className="text-sm"><span className="text-muted-foreground">{isQuote ? "Valid till" : "Due"}</span> {fmtDate(doc.dueDate)}</div>
          <div className="mt-2 sm:flex sm:justify-end"><StatusPill status={doc.status} /></div>
        </div>
      </div>
      <div className="mx-6 rounded-md border border-dashed bg-background/60 p-4 sm:mx-10">
        <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Billed to</div>
        <div className="mt-1 font-semibold">{customer?.name ?? doc.customerName}</div>
        {customer?.address && <div className="whitespace-pre-line text-sm text-muted-foreground">{customer.address}</div>}
        <div className="mt-1 text-xs text-muted-foreground">
          {[customer?.gstin && `GSTIN ${customer.gstin}`, customer?.stateCode && `Place of supply ${customer.stateCode} · ${stateName(customer.stateCode)}`, customer?.phone].filter(Boolean).join(" · ")}
        </div>
      </div>
      <div className="overflow-x-auto px-6 pt-6 sm:px-10">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="border-b-2 border-foreground/80 text-left text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
              <th className="py-2 pr-2">#</th><th className="py-2">Item</th><th className="py-2">HSN/SAC</th>
              <th className="py-2 text-right">Qty</th><th className="py-2 text-right">Rate</th><th className="py-2 text-right">GST</th><th className="py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {doc.items.map((it, i) => (
              <tr key={i} className="border-b border-dashed">
                <td className="py-2.5 pr-2 text-muted-foreground">{i + 1}</td>
                <td className="py-2.5 font-medium">{it.name}</td>
                <td className="num py-2.5 text-muted-foreground">{it.hsn || "—"}</td>
                <td className="num py-2.5 text-right">{it.quantity}</td>
                <td className="num py-2.5 text-right">{inr(it.rate)}</td>
                <td className="num py-2.5 text-right">{doc.taxType === "no_gst" ? "—" : `${it.gstRate}%`}</td>
                <td className="num py-2.5 text-right">{inr(it.quantity * it.rate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div data-document-section className="grid gap-6 p-6 sm:grid-cols-[1fr_300px] sm:p-10">
        <div className="space-y-3 text-sm">
          <CompanyBankDetails business={business} />
          <div className="text-xs text-muted-foreground">{TAX_LABEL[doc.taxType]} · rates {doc.inclusive ? "inclusive" : "exclusive"} of GST</div>
          {doc.notes && <div><div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Notes</div><p className="whitespace-pre-line">{doc.notes}</p></div>}
          {upiLink && (
            <div className="rounded-md border bg-background/60 p-3 text-xs">
              Pay by UPI to <span className="num font-semibold">{business?.upiId}</span>
              <a href={upiLink} className="no-print ml-2 font-semibold text-accent underline underline-offset-2" data-testid="link-upi-pay">Open UPI app</a>
            </div>
          )}
          {doc.payments.length > 0 && !isQuote && (
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Payments received</div>
              {doc.payments.map((p) => <div key={p.id} className="num text-xs">{fmtDate(p.date)} · {MODE_LABEL[p.mode]} · {inr(p.amount)}</div>)}
            </div>
          )}
        </div>
        <dl className="num space-y-1.5 text-sm">
          <Row k="Taxable value" v={inr(doc.subtotal)} />
          {doc.taxType === "same_state" && <><Row k="CGST" v={inr(doc.cgst)} /><Row k="SGST" v={inr(doc.sgst)} /></>}
          {doc.taxType === "interstate" && <Row k="IGST" v={inr(doc.igst)} />}
          <div className="flex justify-between border-t-2 border-foreground/80 pt-2 text-base font-semibold"><dt className="font-sans">Total</dt><dd data-testid="text-doc-total">{inr(doc.total)}</dd></div>
          {!isQuote && <><Row k="Paid" v={inr(doc.paid)} /><div className="flex justify-between font-semibold text-accent"><dt className="font-sans">Balance due</dt><dd data-testid="text-doc-balance">{inr(doc.balance)}</dd></div></>}
        </dl>
      </div>
      {(doc.presentation?.showAttribution || !doc.presentation || isQuote) && <footer className="border-t px-6 py-3 text-[10px] text-muted-foreground sm:px-10">
        {doc.presentation?.showAttribution ? <DocumentAttribution /> : !doc.presentation ? <span>Computer-generated document · prepared with VianEasy</span> : null}
        {isQuote && doc.presentation && <p>Quotation — not a tax invoice; not valid for input tax credit</p>}
      </footer>}
    </article>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between"><dt className="font-sans text-muted-foreground">{k}</dt><dd>{v}</dd></div>;
}
