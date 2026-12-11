import type { Document } from "@workspace/api-client-react";
import { inr } from "@/lib/format";
import { productTaxPreferenceLabel } from "@/lib/product-tax";

export function DocumentItems({ doc }: { doc: Document }) {
  // Historical documents retain their original amounts; never reprice them in the browser.
  const detailed = doc.lineTotals?.length === doc.items.length;
  const stateTax = doc.stateTaxLabel ?? "SGST";
  return (
    <div className="overflow-x-auto px-5 pt-6 sm:px-7 print:overflow-visible print:px-6 print:pt-3">
      <table className={`w-full ${detailed ? "min-w-[520px] text-xs sm:text-[13px] print:min-w-0 print:text-[10px]" : "min-w-[480px] text-sm print:min-w-0 print:text-xs"}`}>
        <thead>
          <tr className="border-b-2 border-foreground/80 text-left text-[10px] uppercase tracking-[0.06em] text-muted-foreground">
            <th className="py-2 pr-1.5">#</th><th className="py-2 pr-1.5">Item / HSN-SAC</th>
            <th className="px-1 py-2 text-right">Qty</th><th className="px-1 py-2 text-right">Rate</th>
            {detailed && <th className="px-1 py-2 text-right">Disc.</th>}
            {detailed && <th className="px-1 py-2 text-right">Taxable</th>}
            <th className="px-1 py-2 text-right">GST</th><th className="py-2 pl-1 text-right">{detailed ? "Total" : "Amount"}</th>
          </tr>
        </thead>
        <tbody>
          {doc.items.map((it, i) => {
            const t = detailed ? doc.lineTotals![i] : undefined;
            const taxFree = !!it.taxPreference && it.taxPreference !== "taxable";
            return (
              <tr key={i} className="border-b border-dashed align-top" data-testid={`printed-line-${i}`}>
                <td className="py-3 pr-1.5 text-xs text-muted-foreground print:py-1.5">{i + 1}</td>
                <td className="max-w-[165px] break-words py-3 pr-1.5 print:py-1.5">
                  <div className="font-medium">{it.name}</div>
                  {it.description && <div className="mt-0.5 whitespace-pre-line text-[10px] text-muted-foreground">{it.description}</div>}
                  {!!it.specifications?.length && (
                    <div className="mt-0.5 space-y-0.5 text-[10px] text-muted-foreground">
                      {it.specifications.map((specification, index) => (
                        <div key={`${specification.name}-${index}`}><span className="font-medium">{specification.name}:</span> {specification.value}</div>
                      ))}
                    </div>
                  )}
                  <div className="mt-0.5 text-[10px] text-muted-foreground">HSN/SAC {it.hsn || "—"}</div>
                  {it.kind === "charge" && <div className="text-[10px] text-muted-foreground">Additional charge</div>}
                </td>
                <td className="num px-1 py-3 text-right print:py-1.5">{it.quantity}{it.unit && <div className="text-[10px] text-muted-foreground">{it.unit}</div>}</td>
                <td className="num px-1 py-3 text-right print:py-1.5">{inr(it.rate)}</td>
                {t && <td className="num px-1 py-3 text-right print:py-1.5">{it.discountPercent || 0}%<div className="text-[10px] text-muted-foreground">{inr(t.discountAmount)}</div></td>}
                {t && <td className="num px-1 py-3 text-right print:py-1.5">{inr(t.taxableAmount)}</td>}
                <td className="num px-1 py-3 text-right text-[10px] print:whitespace-nowrap print:py-1.5">
                  {doc.taxType === "no_gst" ? "—" : taxFree ? (
                    <div>{productTaxPreferenceLabel(it.taxPreference)}<div>{inr(t?.igst ?? 0)}</div></div>
                  ) : t ? (
                    <div className="space-y-0.5">
                      {doc.taxType === "interstate"
                        ? <div>IGST {it.gstRate}% <span className="text-muted-foreground">{inr(t.igst)}</span></div>
                        : <><div>CGST {it.gstRate / 2}% <span className="text-muted-foreground">{inr(t.cgst)}</span></div><div>{stateTax} {it.gstRate / 2}% <span className="text-muted-foreground">{inr(t.sgst)}</span></div></>}
                    </div>
                  ) : `${it.gstRate}%`}
                </td>
                <td className="num py-3 pl-1 text-right font-medium print:py-1.5">{inr(t?.total ?? it.quantity * it.rate)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {doc.reverseCharge && <p className="mt-2 text-[10px] text-muted-foreground">GST is shown as the recipient’s reverse-charge liability and is not included in line totals or the amount payable to the supplier.</p>}
    </div>
  );
}
