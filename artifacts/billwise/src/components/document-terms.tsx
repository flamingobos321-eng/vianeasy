import type { Document } from "@workspace/api-client-react";
import { amountInWords } from "@/lib/money-words";

export function DocumentTerms({ doc, businessName, signatureUrl }: { doc: Document; businessName?: string; signatureUrl?: string | null }) {
  return (
    <div className="mx-6 mb-6 space-y-5 border-t pt-4 text-xs sm:mx-10 print:mx-6 print:mb-3 print:space-y-2.5 print:pt-3">
      <div data-testid="text-amount-in-words"><span className="text-muted-foreground">Amount in words</span><p className="mt-1 font-medium">{amountInWords(doc.total)}</p></div>
      {(doc.paymentTerms || doc.deliveryTerms) && <div className="grid gap-3 sm:grid-cols-2">
        {doc.paymentTerms && <div><p className="font-semibold">Payment terms</p><p className="mt-1 whitespace-pre-line text-muted-foreground">{doc.paymentTerms}</p></div>}
        {doc.deliveryTerms && <div><p className="font-semibold">Delivery / installation terms</p><p className="mt-1 whitespace-pre-line text-muted-foreground">{doc.deliveryTerms}</p></div>}
      </div>}
      {doc.calculationVersion === 2 && doc.taxType !== "no_gst" && <p data-testid="text-reverse-charge">Tax payable on reverse charge: <strong>{doc.reverseCharge ? "Yes — recipient pays GST directly; not collected by supplier" : "No"}</strong></p>}
      {(doc.calculationVersion === 2 || doc.authorisedSignatory || signatureUrl) && <div className="ml-auto w-fit min-w-48 pt-2 text-right print:pt-1" data-testid="document-signatory">
        <p className="font-medium">For {businessName || "the supplier"}</p>
         {signatureUrl && <img src={signatureUrl} alt="Business stamp or signature image" className="ml-auto mt-2 max-h-20 max-w-40 object-contain object-right" loading="eager" data-testid="image-document-signature" />}
        <div className="mt-12 border-t pt-2 print:mt-7 print:pt-1.5">
          {doc.authorisedSignatory && <p className="font-semibold">{doc.authorisedSignatory}</p>}
          {doc.signatoryDesignation && <p className="text-muted-foreground">{doc.signatoryDesignation}</p>}
          <p className="text-muted-foreground">Authorised signatory</p>
        </div>
      </div>}
    </div>
  );
}
