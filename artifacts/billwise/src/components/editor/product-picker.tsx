import { useState } from "react";
import { Link } from "wouter";
import type { Product } from "@workspace/api-client-react";
import { PackageSearch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { inr } from "@/lib/format";
import { productTaxPreferenceLabel } from "@/lib/product-tax";

export function ProductPicker({
  products, lineIndex, loading, error, onRetry, onSelect,
}: {
  products: Product[];
  lineIndex: number;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onSelect: (product: Product) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs text-primary" onClick={() => setOpen(true)} data-testid={`button-pick-product-${lineIndex}`}>
        <PackageSearch className="mr-1.5 h-3.5 w-3.5" />Use saved item
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="overflow-hidden p-0 sm:max-w-lg">
          <DialogHeader className="px-4 pt-4">
            <DialogTitle>Choose a saved product or service</DialogTitle>
            <DialogDescription>Selecting it copies the defaults into this document line. This document can then be edited independently.</DialogDescription>
          </DialogHeader>
          <Command>
            <CommandInput placeholder="Search name, HSN/SAC or unit..." data-testid={`input-pick-product-${lineIndex}`} />
            <CommandList>
              <CommandEmpty>
                {loading ? "Loading saved items…" : error ? (
                  <span className="flex flex-col items-center gap-2">
                    <span>Saved items could not be loaded.</span>
                    <Button type="button" size="sm" variant="outline" onClick={onRetry} data-testid={`button-retry-products-${lineIndex}`}>Try again</Button>
                  </span>
                ) : products.length ? "No saved item matches that search." : (
                  <span>
                    No saved items yet. <Link href="/products" onClick={() => setOpen(false)} className="font-medium text-primary underline underline-offset-2">Open Products</Link> to add one.
                  </span>
                )}
              </CommandEmpty>
              <CommandGroup>
                {products.map((product) => (
                  <CommandItem
                    key={product.id}
                    value={[
                      product.name, product.description, product.hsn, product.unit, product.kind, product.taxPreference,
                      ...(product.specifications ?? []).flatMap((specification) => [specification.name, specification.value]),
                    ].filter(Boolean).join(" ")}
                    onSelect={() => { onSelect(product); setOpen(false); }}
                    data-testid={`option-pick-product-${lineIndex}-${product.id}`}
                  >
                    <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{product.name}</span>
                          {product.description && <span className="block truncate text-xs text-muted-foreground">{product.description}</span>}
                          {!!product.specifications?.length && <span className="block truncate text-[11px] text-muted-foreground">{product.specifications.map((specification) => `${specification.name}: ${specification.value}`).join(" · ")}</span>}
                        <span className="block truncate text-xs text-muted-foreground">
                          {product.kind === "goods" ? "Goods" : "Service"}{product.hsn ? ` · ${product.hsn}` : ""}{product.unit ? ` · ${product.unit}` : ""} · {productTaxPreferenceLabel(product.taxPreference)} · Intra {product.intraGstRate ?? product.gstRate}% / Inter {product.interGstRate ?? product.gstRate}%
                        </span>
                      </span>
                      <span className="num shrink-0 text-sm">{inr(product.rate)}</span>
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}
