import { useState, type FormEvent } from "react";
import { Calculator } from "lucide-react";

const GST_RATES = [0, 5, 12, 18, 28] as const;

export default function GstQuickCalculator() {
  const [amountInput, setAmountInput] = useState("10000");
  const [gstRate, setGstRate] = useState<number>(18);
  const [supplyType, setSupplyType] = useState<"intrastate" | "interstate">("intrastate");

  const taxable = Math.max(0, Number.parseFloat(amountInput) || 0);
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const totalTax = round2((taxable * gstRate) / 100);
  const cgst = supplyType === "intrastate" ? round2(totalTax / 2) : 0;
  const sgst = supplyType === "intrastate" ? round2(totalTax - cgst) : 0;
  const igst = supplyType === "interstate" ? totalTax : 0;
  const grandTotal = round2(taxable + totalTax);

  const fmt = (n: number) =>
    n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
  };

  // Declarative WebMCP attributes (toolname / tooldescription) for in-browser and static agent discovery.
  const webMcpAttrs = {
    toolname: "calculate_gst_preview",
    tooldescription:
      "Calculate Indian GST tax breakdown (CGST + SGST for intra-state or IGST for inter-state) and invoice total in INR.",
  } as Record<string, string>;

  return (
    <section
      id="gst-calculator"
      className="mx-auto max-w-6xl px-5 py-12"
      aria-labelledby="gst-calc-heading"
      data-testid="section-gst-calculator"
    >
      <div className="grid gap-6 rounded-2xl border border-primary/20 bg-[linear-gradient(135deg,hsl(203_75%_98%)_0%,hsl(0_0%_100%)_65%)] p-6 shadow-[0_14px_40px_-28px_hsl(203_95%_33%/.25)] lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:p-8">
        <div>
          <p className="eyebrow mb-2 inline-flex items-center gap-1.5 text-primary">
            <Calculator className="h-3.5 w-3.5" aria-hidden="true" /> Quick GST preview
          </p>
          <h2 id="gst-calc-heading" className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
            Check CGST, SGST or IGST before you bill
          </h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            VianEasy calculates intra-state and inter-state GST automatically on every Tax Invoice and quotation. Try a quick calculation here.
          </p>

          <form
            onSubmit={handleSubmit}
            className="mt-5 grid gap-3 sm:grid-cols-3"
            {...webMcpAttrs}
          >
            <div>
              <label htmlFor="gst-calc-amount" className="block text-xs font-semibold text-foreground">
                Taxable amount (₹)
              </label>
              <input
                id="gst-calc-amount"
                name="taxableAmount"
                type="number"
                min="0"
                step="0.01"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div>
              <label htmlFor="gst-calc-rate" className="block text-xs font-semibold text-foreground">
                GST rate (%)
              </label>
              <select
                id="gst-calc-rate"
                name="gstRatePercent"
                value={gstRate}
                onChange={(e) => setGstRate(Number(e.target.value))}
                className="mt-1.5 w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                {GST_RATES.map((rate) => (
                  <option key={rate} value={rate}>
                    {rate}% GST
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="gst-calc-supply" className="block text-xs font-semibold text-foreground">
                Supply type
              </label>
              <select
                id="gst-calc-supply"
                name="supplyType"
                value={supplyType}
                onChange={(e) => setSupplyType(e.target.value as "intrastate" | "interstate")}
                className="mt-1.5 w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="intrastate">Intra-state (CGST + SGST)</option>
                <option value="interstate">Inter-state (IGST)</option>
              </select>
            </div>

            <button type="submit" className="sr-only">
              Calculate GST preview
            </button>
          </form>
        </div>

        <dl className="num space-y-2 rounded-xl border border-border bg-white p-5 text-sm shadow-2xs">
          <div className="flex items-center justify-between text-muted-foreground">
            <dt className="font-sans">Taxable value</dt>
            <dd>₹{fmt(taxable)}</dd>
          </div>
          {supplyType === "intrastate" ? (
            <>
              <div className="flex items-center justify-between text-muted-foreground">
                <dt className="font-sans">CGST ({gstRate / 2}%)</dt>
                <dd>₹{fmt(cgst)}</dd>
              </div>
              <div className="flex items-center justify-between text-muted-foreground">
                <dt className="font-sans">SGST ({gstRate / 2}%)</dt>
                <dd>₹{fmt(sgst)}</dd>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between text-muted-foreground">
              <dt className="font-sans">IGST ({gstRate}%)</dt>
              <dd>₹{fmt(igst)}</dd>
            </div>
          )}
          <div className="flex items-center justify-between border-t border-border pt-2.5 text-base font-semibold text-foreground">
            <dt className="font-sans">Invoice total</dt>
            <dd className="text-primary">₹{fmt(grandTotal)}</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
