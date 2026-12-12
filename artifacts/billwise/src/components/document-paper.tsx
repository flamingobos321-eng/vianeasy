import type { Business, CustomerInput, Document } from "@workspace/api-client-react";
import { basePath, fmtDate, inr, stateName, TAX_LABEL, MODE_LABEL } from "@/lib/format";
import { documentClassLabel, resolveBusinessGstRegistrationType } from "@/lib/gst-treatment";
import { DocumentItems } from "./document-items";
import { DocumentTerms } from "./document-terms";
import { StatusPill } from "@/components/bits";
import { CompanyBankDetails } from "./company-bank-details";
import { DocumentAttribution } from "./document-attribution";
import styles from "./document-templates.module.css";
import { QRCodeSVG } from "qrcode.react";

type BizLike = Partial<Business> & { name: string };

/** The printable sheet. Used by detail, public view and demo. */
export function DocumentPaper({ doc, business, customer }: { doc: Document; business?: BizLike | null; customer?: CustomerInput | null }) {
  const isQuote = doc.kind === "quotation";
  const isCreditNote = doc.kind === "credit_note";
  const upiLink = business?.upiId && !isQuote && !isCreditNote && doc.balance > 0
    ? `upi://pay?pa=${encodeURIComponent(business.upiId)}&pn=${encodeURIComponent(business.name)}&am=${doc.balance.toFixed(2)}&cu=INR&tn=${encodeURIComponent(doc.number)}`
    : null;
  const canShowPaymentQr = business?.upiQrEnabled === true ||
    (business?.upiQrEnabled == null && business?.plan === "pro");
  return (
    <article className={`${styles.sheet} print-sheet relative mx-auto w-full min-w-0 max-w-[820px] overflow-hidden rounded-lg border bg-card text-card-foreground shadow-[0_30px_60px_-40px_hsl(228_40%_14%/.5)]`} data-template={doc.presentation?.template ?? "standard"} data-testid="doc-paper">
      <div data-document-accent className="h-1.5 bg-[linear-gradient(90deg,hsl(var(--primary))_0_70%,hsl(var(--accent))_70%)]" />
      {doc.status === "cancelled" && (
        <div className="stamp pointer-events-none absolute right-10 top-24 rounded px-4 py-1 font-display text-2xl font-bold uppercase text-accent/70">Cancelled</div>
      )}
      {doc.status === "paid" && (
        <div className="stamp pointer-events-none absolute right-10 top-24 rounded px-4 py-1 font-display text-2xl font-bold uppercase text-[hsl(160_45%_30%)]/70">Paid</div>
      )}
      <div data-document-header data-document-section className="grid gap-5 p-4 sm:grid-cols-2 sm:gap-6 sm:p-10 print:grid-cols-2 print:gap-3 print:px-6 print:py-4">
        <div>
          {business?.logoUrl && <img src={`${basePath}${business.logoUrl}`} alt={`${business.name} logo`} className="mb-4 max-h-20 max-w-[220px] object-contain object-left print:mb-2 print:max-h-14" loading="eager" data-testid="image-document-business-logo" />}
          <div data-business-name className="font-display text-2xl font-semibold print:text-xl">{business?.name ?? "—"}</div>
          <div className="mt-1 whitespace-pre-line text-sm text-muted-foreground print:text-xs">{business?.address}</div>
          <div className="mt-2 space-y-0.5 text-xs text-muted-foreground print:mt-1">
            {business?.gstin && <div>GSTIN <span className="num text-foreground">{business.gstin}</span></div>}
            {business?.stateCode && <div>State {business.stateCode} · {stateName(business.stateCode)}</div>}
            {(business?.phone || business?.email) && <div>{[business?.phone, business?.email].filter(Boolean).join(" · ")}</div>}
          </div>
        </div>
        <div className="sm:text-right print:text-right">
          <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent" data-testid="text-doc-class">{documentClassLabel(doc)}</div>
          {doc.documentClass === "bill_of_supply" && resolveBusinessGstRegistrationType(business) === "composition" && (
            <div className="mt-0.5 text-[11px] text-muted-foreground" data-testid="text-composition-declaration">Composition taxable person, not eligible to collect tax on supplies.</div>
          )}
          <div className="num mt-1 text-2xl font-semibold print:text-xl" data-testid="text-doc-number">{doc.number}</div>
          <div className="mt-2 text-sm print:mt-1 print:text-xs"><span className="text-muted-foreground">Date</span> {fmtDate(doc.date)}</div>
          {!isCreditNote && <div className="text-sm print:text-xs"><span className="text-muted-foreground">{isQuote ? "Valid till" : "Due"}</span> {fmtDate(doc.dueDate)}</div>}
          {(doc.purchaseOrderNumber || doc.purchaseOrderDate || doc.vehicleNumber || doc.ewayBillNumber) && <div className="mt-2 space-y-0.5 text-xs print:mt-1">
            {doc.purchaseOrderNumber && <div><span className="text-muted-foreground">PO number</span> {doc.purchaseOrderNumber}</div>}
            {doc.purchaseOrderDate && <div><span className="text-muted-foreground">PO date</span> {fmtDate(doc.purchaseOrderDate)}</div>}
            {doc.vehicleNumber && <div><span className="text-muted-foreground">Vehicle / LR</span> {doc.vehicleNumber}</div>}
            {doc.ewayBillNumber && <div><span className="text-muted-foreground">E-way bill ref.</span> {doc.ewayBillNumber}</div>}
          </div>}
          {isCreditNote && doc.sourceDocumentNumber && <div className="text-sm print:text-xs" data-testid="text-source-invoice"><span className="text-muted-foreground">Against invoice</span> <span className="num font-medium">{doc.sourceDocumentNumber}</span></div>}
          {isCreditNote && doc.creditReason && <div className="text-xs text-muted-foreground">Reason: {doc.creditReason}</div>}
          <div className="mt-2 sm:flex sm:justify-end print:mt-1 print:flex print:justify-end"><StatusPill status={doc.status} /></div>
        </div>
      </div>
      <div className="mx-4 rounded-md border border-dashed bg-background/60 p-3.5 sm:mx-10 sm:p-4 print:mx-6 print:p-3">
        <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Billed to</div>
        <div className="mt-1 font-semibold print:text-sm">{customer?.name ?? doc.customerName}</div>
        {customer?.address && <div className="whitespace-pre-line text-sm text-muted-foreground print:text-xs">{customer.address}</div>}
        <div className="mt-1 text-xs text-muted-foreground">
          {[customer?.gstin && `GSTIN ${customer.gstin}`, (doc.placeOfSupply || customer?.stateCode) && `Place of supply ${doc.placeOfSupply || customer?.stateCode} · ${stateName(doc.placeOfSupply || customer?.stateCode)}`, customer?.phone].filter(Boolean).join(" · ")}
        </div>
      </div>
      {doc.deliveryDifferent && <div className="mx-6 mt-4 rounded-md border p-4 text-sm sm:mx-10 print:mx-6 print:mt-2.5 print:p-3 print:text-xs" data-testid="document-delivery-address">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Deliver to</p>
        <p className="mt-1 font-semibold">{doc.deliveryName}</p><p className="whitespace-pre-line">{doc.deliveryAddress}</p>
        <p className="mt-1 text-xs text-muted-foreground">{doc.deliveryStateCode} · {stateName(doc.deliveryStateCode)}</p>
      </div>}
      <DocumentItems doc={doc} />
      <div data-document-section className="grid gap-5 p-4 sm:grid-cols-[1fr_300px] sm:gap-6 sm:p-10 print:grid-cols-[1fr_260px] print:gap-4 print:px-6 print:py-4">
        <div className="space-y-3 text-sm">
          <CompanyBankDetails business={business} bankAccountSnapshot={doc.bankAccountSnapshot} />
          <div className="text-xs text-muted-foreground">{doc.taxType === "same_state" ? `CGST + ${doc.stateTaxLabel ?? "SGST"}` : TAX_LABEL[doc.taxType]} · rates {doc.inclusive ? "inclusive" : "exclusive"} of GST</div>
          {doc.notes && <div><div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Notes</div><p className="whitespace-pre-line">{doc.notes}</p></div>}
          {upiLink && (
            <div className="flex flex-wrap items-center gap-3 rounded-md border bg-background/60 p-3 text-xs" data-testid="upi-payment-block">
              {canShowPaymentQr && <QRCodeSVG value={upiLink} size={112} level="M" includeMargin aria-label={`UPI payment QR for ${inr(doc.balance)}`} data-testid="qr-upi-payment" />}
              <div className="min-w-0 flex-1">
                <p className="font-semibold">Pay {inr(doc.balance)} by UPI</p>
                <p className="mt-1">To <span className="num font-semibold">{business?.upiId}</span></p>
                <a href={upiLink} className="no-print mt-1 inline-block font-semibold text-accent underline underline-offset-2" data-testid="link-upi-pay">Open UPI app</a>
                <p className="mt-1 text-[10px] text-muted-foreground">Payment is not confirmed automatically. Record it after you verify receipt.</p>
              </div>
            </div>
          )}
          {doc.payments.length > 0 && !isQuote && !isCreditNote && (
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Payments received</div>
              {doc.payments.map((p) => <div key={p.id} className="num text-xs">{fmtDate(p.date)} · {MODE_LABEL[p.mode]} · {inr(p.amount)}</div>)}
            </div>
          )}
        </div>
        <dl className="num space-y-1.5 text-sm">
          <Row k="Taxable value" v={inr(doc.subtotal)} />
          {!!doc.discountTotal && <p className="text-[10px] text-muted-foreground">Discounts already applied: {inr(doc.discountTotal)}{doc.inclusive ? " (GST-inclusive prices)" : ""}</p>}
          {doc.taxType === "same_state" && <><Row k={doc.reverseCharge ? "CGST — recipient pays" : "CGST"} v={inr(doc.cgst)} /><Row k={`${doc.stateTaxLabel ?? "SGST"}${doc.reverseCharge ? " — recipient pays" : ""}`} v={inr(doc.sgst)} /></>}
          {doc.taxType === "interstate" && <Row k={doc.reverseCharge ? "IGST — recipient pays" : "IGST"} v={inr(doc.igst)} />}
          {doc.reverseCharge && <p className="text-[10px] text-muted-foreground">GST above is not added to the supplier’s total.</p>}
          <div className="flex justify-between border-t-2 border-foreground/80 pt-2 text-base font-semibold"><dt className="font-sans">{isCreditNote ? "Credit total" : "Total"}</dt><dd data-testid="text-doc-total">{inr(doc.total)}</dd></div>
          {!isQuote && !isCreditNote && (
            <>
              <Row k="Paid" v={inr(doc.paid)} />
              {(doc.credited ?? 0) > 0 && <Row k="Credited" v={`−${inr(doc.credited)}`} />}
              <div className="flex justify-between font-semibold text-accent"><dt className="font-sans">Balance due</dt><dd data-testid="text-doc-balance">{inr(doc.balance)}</dd></div>
            </>
          )}
        </dl>
      </div>
      <div className="print:break-inside-avoid">
        <DocumentTerms doc={doc} businessName={business?.name} signatureUrl={business?.signatureUrl ? `${basePath}${business.signatureUrl}` : null} />
        {(doc.presentation?.showAttribution || !doc.presentation || isQuote || isCreditNote) && <footer className="flex flex-wrap items-end justify-between gap-4 border-t px-6 py-3 text-[10px] text-muted-foreground sm:px-10 print:break-before-avoid print:px-6 print:py-2">
          <div className="space-y-0.5">
            {!doc.presentation && <span>Prepared with VianEasy</span>}
            {isQuote && <p>Quotation — not a tax invoice; not valid for input tax credit</p>}
            {isCreditNote && <p>Credit note — reduces taxable value and applicable GST against invoice {doc.sourceDocumentNumber}</p>}
          </div>
          {doc.presentation?.showAttribution && <div className="ml-auto print:hidden"><DocumentAttribution /></div>}
        </footer>}
      </div>
      {doc.presentation?.showAttribution && (
        <div className="hidden print:block print-running-attribution">
          <DocumentAttribution />
        </div>
      )}
    </article>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between"><dt className="font-sans text-muted-foreground">{k}</dt><dd>{v}</dd></div>;
}
