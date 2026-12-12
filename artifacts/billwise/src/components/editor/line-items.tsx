import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Product, ProductInput } from "@workspace/api-client-react";
import { ProductDialog } from "@/components/product-dialog";
import { ProductPicker } from "@/components/editor/product-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { inr } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PackagePlus, Trash2 } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PRODUCT_TAX_PREFERENCES, type ProductTaxPreference } from "@/lib/product-tax";
import { GST_PRESETS } from "@/lib/gst-presets";
export { GST_PRESETS } from "@/lib/gst-presets";

export type LineKind = "goods" | "service" | "charge";
export type ItemSpecification = { name: string; value: string };
export type Line = {
  key: number;
  kind: LineKind;
  name: string;
  description: string;
  specifications: ItemSpecification[];
  hsn: string;
  unit: string;
  quantity: string;
  rate: string;
  discountPercent: string;
  gstRate: string;
  taxPreference: ProductTaxPreference;
  intraGstRate?: string;
  interGstRate?: string;
  productId?: string;
  gstRateOverridden?: boolean;
};

export const UNITS = ["NOS", "PCS", "BOX", "KGS", "GMS", "LTR", "MTR", "SQF", "SQM", "SET", "PAC", "DOZ", "BAG", "ROL", "TON", "OTH"];
let k = 0;
export const nextKey = () => ++k;
export const newLine = (kind: LineKind = "goods"): Line => ({
  key: nextKey(), kind, name: kind === "charge" ? "Freight" : "", description: "", specifications: [], hsn: "", unit: kind === "goods" ? "NOS" : "",
  quantity: "1", rate: "", discountPercent: "", gstRate: "18", taxPreference: "taxable",
});

export function lineAmount(l: Line) {
  const g = (Number(l.quantity) || 0) * (Number(l.rate) || 0);
  return g - (g * (Number(l.discountPercent) || 0)) / 100;
}

type Props = {
  line: Line;
  index: number;
  noGst: boolean;
  canRemove: boolean;
  errorKeys: Set<string>;
  products: Product[];
  productsLoading: boolean;
  productsError: boolean;
  retryProducts: () => void;
  onSelectProduct: (product: Product) => void;
  hasPro: boolean;
  onChange: (patch: Partial<Line>) => void;
  onRemove: () => void;
};

export function LineRow({ line: l, index: i, noGst, canRemove, errorKeys, products, productsLoading, productsError, retryProducts, onSelectProduct, hasPro, onChange, onRemove }: Props) {
  const [saveProductOpen, setSaveProductOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const specifications = l.specifications ?? [];
  useEffect(() => {
    if (l.description.trim() || specifications.length) setDetailsOpen(true);
  }, [l.description, specifications.length]);
  const initialProduct = useMemo<ProductInput>(() => ({
    name: l.name,
    description: hasPro ? l.description : "",
    specifications: hasPro ? specifications : [],
    kind: l.kind === "service" ? "service" : "goods",
    hsn: l.hsn,
    unit: l.unit,
    rate: Number(l.rate) || 0,
    gstRate: Number(l.gstRate) || 0,
    taxPreference: l.taxPreference,
    intraGstRate: Number(l.intraGstRate ?? l.gstRate) || 0,
    interGstRate: Number(l.interGstRate ?? l.gstRate) || 0,
  }), [hasPro, l.name, l.description, specifications, l.kind, l.hsn, l.unit, l.rate, l.gstRate, l.taxPreference, l.intraGstRate, l.interGstRate]);
  const isCharge = l.kind === "charge";
  const bad = (f: string) => errorKeys.has(`${i}:${f}`) && "border-destructive focus-visible:ring-destructive";
  return (
    <>
    <div className={cn("space-y-2 px-4 py-3", isCharge && "bg-muted/40")} data-testid={`row-line-${i}`}>
      <div className="flex min-w-0 items-center gap-2">
        <span className="num w-5 text-xs text-muted-foreground">{i + 1}</span>
        {isCharge ? (
          <span className="rounded border px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground" data-testid={`text-line-kind-${i}`}>Charge</span>
        ) : (
          <div className="flex shrink-0 rounded-md border bg-muted p-0.5" role="group" aria-label={`Line ${i + 1} type`}>
            {(["goods", "service"] as const).map((x) => (
              <button key={x} type="button" onClick={() => onChange({ kind: x, unit: x === "goods" ? l.unit || "NOS" : l.unit })} data-testid={`toggle-line-kind-${x}-${i}`}
                className={cn("rounded px-2 py-0.5 text-xs capitalize transition-all", l.kind === x ? "bg-card font-semibold shadow-sm" : "text-muted-foreground")}>{x}</button>
            ))}
          </div>
        )}
        <Input className={cn("min-w-0 flex-1", bad("name"))} aria-label={`Line ${i + 1} name`} placeholder={isCharge ? "Freight, packing, loading..." : "Item or service"} value={l.name} maxLength={180} onChange={(e) => onChange({ name: e.target.value })} data-testid={`input-item-name-${i}`} />
        <div className="num hidden w-28 text-right text-sm font-medium sm:block" data-testid={`text-line-amount-${i}`}>{inr(lineAmount(l))}</div>
        <button type="button" aria-label={`Remove line ${i + 1}`} disabled={!canRemove} onClick={onRemove} className="rounded p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-30" data-testid={`button-remove-line-${i}`}><Trash2 className="h-4 w-4" /></button>
      </div>
      {!isCharge && <div className="flex flex-wrap items-center gap-1 pl-7">
        <ProductPicker products={products} lineIndex={i} loading={productsLoading} error={productsError} onRetry={retryProducts} onSelect={onSelectProduct} />
        <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs text-muted-foreground" onClick={() => setSaveProductOpen(true)} disabled={!l.name.trim()} data-testid={`button-save-line-as-product-${i}`}>
          <PackagePlus className="mr-1.5 h-3.5 w-3.5" />Save as product
        </Button>
        {(hasPro || l.description.trim() || specifications.length > 0) && (
          <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs text-muted-foreground" onClick={() => setDetailsOpen((open) => !open)} aria-expanded={detailsOpen} data-testid={`button-toggle-item-details-${i}`}>
            {detailsOpen ? "Hide item details" : `Item details${l.description.trim() || specifications.length ? " · saved" : ""}`}
          </Button>
        )}
      </div>}
      {!isCharge && detailsOpen && (hasPro || l.description.trim() || specifications.length > 0) && (
        <div className="space-y-3 rounded-md border bg-background/70 p-3 pl-7" data-testid={`panel-item-details-${i}`}>
          {!hasPro && <p className="text-xs text-muted-foreground">Saved Pro details are read-only on this plan.</p>}
          <label className="block space-y-1">
            <span className="text-xs font-medium">Description</span>
            <Textarea
              value={l.description}
              maxLength={1000}
              rows={2}
              disabled={!hasPro}
              onChange={(event) => onChange({ description: event.target.value })}
              placeholder="Optional description for this document"
              data-testid={`input-item-description-${i}`}
            />
          </label>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium">Specifications</span>
              {hasPro && (
                <Button type="button" size="sm" variant="outline" className="h-7" disabled={specifications.length >= 8} onClick={() => onChange({ specifications: [...specifications, { name: "", value: "" }] })} data-testid={`button-add-item-specification-${i}`}>
                  <PackagePlus className="h-3.5 w-3.5" />Add detail
                </Button>
              )}
            </div>
            {specifications.map((specification, index) => (
              <div key={`${i}-${index}`} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_auto] gap-2">
                <Input
                  value={specification.name}
                  maxLength={32}
                  disabled={!hasPro}
                  aria-label={`Item ${i + 1} specification ${index + 1} name`}
                  onChange={(event) => onChange({ specifications: specifications.map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value } : item) })}
                  placeholder="Name"
                  data-testid={`input-item-specification-name-${i}-${index}`}
                />
                <Input
                  value={specification.value}
                  maxLength={120}
                  disabled={!hasPro}
                  aria-label={`Item ${i + 1} specification ${index + 1} value`}
                  onChange={(event) => onChange({ specifications: specifications.map((item, itemIndex) => itemIndex === index ? { ...item, value: event.target.value } : item) })}
                  placeholder="Value"
                  data-testid={`input-item-specification-value-${i}-${index}`}
                />
                {hasPro && <Button type="button" size="icon" variant="ghost" aria-label={`Remove item ${i + 1} specification ${index + 1}`} onClick={() => onChange({ specifications: specifications.filter((_, itemIndex) => itemIndex !== index) })} data-testid={`button-remove-item-specification-${i}-${index}`}><Trash2 className="h-4 w-4" /></Button>}
              </div>
            ))}
            {specifications.length === 0 && <p className="text-xs text-muted-foreground">Add model, size, colour, material, or other details.</p>}
          </div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2 pl-7 sm:grid-cols-6">
        <Mini label={l.kind === "service" || isCharge ? "SAC / HSN" : "HSN"}>
          <Input className={cn("num h-8", bad("hsn"))} inputMode="numeric" placeholder="4/6/8 digits" value={l.hsn} maxLength={8} onChange={(e) => onChange({ hsn: e.target.value.replace(/\D/g, "") })} data-testid={`input-item-hsn-${i}`} />
        </Mini>
        <Mini label="Qty">
          <Input className={cn("num h-8", bad("qty"))} type="number" min="0" step="any" value={l.quantity} onChange={(e) => onChange({ quantity: e.target.value })} data-testid={`input-item-qty-${i}`} />
        </Mini>
        <Mini label="Unit (UQC)">
          <Input className={cn("num h-8 uppercase", bad("unit"))} list="uqc-list" placeholder={l.kind === "goods" ? "NOS" : "Optional"} value={l.unit} maxLength={16} onChange={(e) => onChange({ unit: e.target.value.toUpperCase() })} data-testid={`input-item-unit-${i}`} />
        </Mini>
        <Mini label="Rate">
          <Input className={cn("num h-8", bad("rate"))} type="number" min="0" step="0.01" value={l.rate} onChange={(e) => onChange({ rate: e.target.value })} data-testid={`input-item-rate-${i}`} />
        </Mini>
        <Mini label="Disc. %">
          <Input className={cn("num h-8", bad("disc"))} type="number" min="0" max="100" step="0.01" placeholder="0" value={l.discountPercent} onChange={(e) => onChange({ discountPercent: e.target.value })} data-testid={`input-item-discount-${i}`} />
        </Mini>
        <Mini label="GST %">
          <div className="flex min-w-0 gap-1">
            <Input className={cn("num h-8 min-w-0 flex-1", bad("gst"))} aria-label={`Line ${i + 1} GST percentage`} inputMode="decimal" disabled={noGst || l.taxPreference !== "taxable"} value={noGst || l.taxPreference !== "taxable" ? "0" : l.gstRate} onChange={(e) => onChange({ gstRate: e.target.value })} data-testid={`input-item-gst-${i}`} />
            <Select value="" onValueChange={(gstRate) => onChange({ gstRate })}>
              <SelectTrigger className="h-8 w-8 shrink-0 justify-center px-1 [&>svg]:opacity-100" aria-label={`Choose a standard GST rate for line ${i + 1}`} disabled={noGst || l.taxPreference !== "taxable"} data-testid={`select-standard-gst-rate-${i}`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                {GST_PRESETS.map((rate) => <SelectItem key={rate} value={rate}>{rate}%</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </Mini>
      </div>
      {!isCharge && (
        <div className="max-w-xs pl-7">
          <Mini label="Tax preference">
            <Select value={l.taxPreference} onValueChange={(value) => onChange({ taxPreference: value as ProductTaxPreference })}>
              <SelectTrigger className="h-8" aria-label={`Tax preference for line ${i + 1}`} data-testid={`select-tax-preference-${i}`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PRODUCT_TAX_PREFERENCES.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </Mini>
        </div>
      )}
      <div className="num pl-7 text-right text-sm sm:hidden">{inr(lineAmount(l))}</div>
    </div>
    {!isCharge && <ProductDialog open={saveProductOpen} onOpenChange={setSaveProductOpen} initialValues={initialProduct} hasPro={hasPro} />}
    </>
  );
}

function Mini({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block space-y-0.5"><span className="text-[11px] text-muted-foreground">{label}</span>{children}</label>;
}

export function UqcDatalist() {
  return <datalist id="uqc-list">{UNITS.map((u) => <option key={u} value={u} />)}</datalist>;
}
