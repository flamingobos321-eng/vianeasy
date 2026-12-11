import { useEffect, useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { getListProductsQueryKey, useGetWorkspace, useListProducts, useSetProductArchived, type Product } from "@workspace/api-client-react";
import { Archive, PackageSearch, Plus, Search } from "lucide-react";
import { PageHeader, Panel, LoadingRows, ErrorState, EmptyState } from "@/components/bits";
import { ProductDialog } from "@/components/product-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { errMsg, inr } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { productTaxPreferenceLabel } from "@/lib/product-tax";

export default function ProductsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const workspace = useGetWorkspace();
  const hasPro = workspace.data?.business?.plan === "pro";
  useEffect(() => { const timer = setTimeout(() => setSearch(q.trim()), 250); return () => clearTimeout(timer); }, [q]);
  const params = { ...(search ? { search } : {}), ...(includeArchived ? { includeArchived: true } : {}) };
  const list = useListProducts(Object.keys(params).length ? params : undefined);
  const archive = useSetProductArchived();

  function setArchived(product: Product, archived: boolean) {
    archive.mutate({ id: product.id, data: { archived } }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListProductsQueryKey() });
        toast({ title: archived ? "Product archived" : "Product restored", description: product.name });
      },
      onError: (error: unknown) => toast({ title: "Could not update saved item", description: errMsg(error), variant: "destructive" }),
    });
  }

  function createNew() {
    setEditing(null);
    setOpen(true);
  }

  return (
    <>
      <PageHeader eyebrow="Workspace" title="Products">
        <Button onClick={createNew} data-testid="button-new-product"><Plus className="h-4 w-4" />New product or service</Button>
      </PageHeader>
      <p className="mb-5 max-w-2xl text-sm text-muted-foreground">
        Save item details once, then use them on invoices and quotations. Each document keeps its own copy, so editing a saved item will not change earlier documents.
      </p>
      {!hasPro && (
        <p className="mb-5 -mt-3 max-w-2xl text-xs text-muted-foreground" data-testid="text-product-details-plan">
          Pro can save reusable descriptions and up to eight custom specifications for each item. <Link href="/plans" className="font-medium text-primary hover:underline" data-testid="link-product-details-pro">See Pro</Link>
        </p>
      )}
      <Panel>
        <div className="flex flex-col gap-3 border-b px-4 py-3 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <Input data-testid="input-search-products" value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search products and services" className="border-0 bg-transparent shadow-none focus-visible:ring-0" />
          </div>
          <label className="flex shrink-0 items-center gap-2 text-sm text-muted-foreground">
            <Switch checked={includeArchived} onCheckedChange={setIncludeArchived} aria-label="Include archived products" data-testid="switch-include-archived-products" />
            Include archived
          </label>
        </div>
        {list.isLoading ? <LoadingRows />
          : list.isError ? <ErrorState message={errMsg(list.error)} onRetry={() => list.refetch()} />
            : (list.data ?? []).length === 0 ? (
              <EmptyState
                icon={<PackageSearch className="h-5 w-5" />}
                title={search ? "No saved items match" : includeArchived ? "No products or services" : "No saved products yet"}
                body={search ? `No items match “${search}”. Try another name, HSN/SAC or unit.` : "Add the goods and services you bill often, then select them while creating an invoice or quotation."}
              >
                {!search && <Button onClick={createNew}><Plus className="h-4 w-4" />Add your first item</Button>}
              </EmptyState>
            ) : (
              <>
                <ul className="divide-y divide-border/70 md:hidden">
                  {list.data!.map((product) => (
                    <li key={product.id} className="px-4 py-3.5" data-testid={`card-product-${product.id}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-foreground">{product.name}</span>
                            {product.archived && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                                <Archive className="h-3 w-3" />Archived
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-xs text-muted-foreground capitalize">
                            {[product.kind, product.hsn ? `HSN/SAC ${product.hsn}` : null, product.unit].filter(Boolean).join(" · ")}
                          </div>
                          {product.description && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{product.description}</p>}
                          {!!product.specifications?.length && <p className="mt-1 text-[11px] text-muted-foreground">{product.specifications.map((specification) => `${specification.name}: ${specification.value}`).join(" · ")}</p>}
                        </div>
                        <div className="num shrink-0 text-right">
                          <div className="text-sm font-semibold text-foreground">{inr(product.rate)}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {product.intraGstRate ?? product.gstRate}% / {product.interGstRate ?? product.gstRate}% GST
                          </div>
                        </div>
                      </div>
                      <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span>{productTaxPreferenceLabel(product.taxPreference)}</span>
                        <div className="flex items-center gap-1.5">
                          <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs" onClick={() => { setEditing(product); setOpen(true); }}>Edit</Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2.5 text-xs"
                            disabled={archive.isPending}
                            onClick={() => setArchived(product, !product.archived)}
                          >{product.archived ? "Restore" : "Archive"}</Button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[820px] text-sm [&_th]:px-3 [&_td]:px-3">
                    <thead><tr className="border-b text-left text-[11px] uppercase tracking-[0.12em] text-muted-foreground [&_th]:whitespace-nowrap">
                      <th className="py-2.5 pl-5">Name</th><th className="py-2.5">Type</th><th className="py-2.5">HSN / SAC</th><th className="py-2.5">Unit</th><th className="py-2.5 text-right">Default rate</th><th className="py-2.5">Tax preference</th><th className="py-2.5 text-right">Intra / Inter GST</th><th className="py-2.5 pr-5" />
                    </tr></thead>
                    <tbody>
                      {list.data!.map((product) => (
                        <tr key={product.id} className="border-b border-dashed last:border-0 hover:bg-secondary/50" data-testid={`row-product-${product.id}`}>
                          <td className="py-3 pl-5">
                            <div className="font-medium">{product.name}</div>
                            {product.description && <div className="mt-1 max-w-sm text-xs text-muted-foreground">{product.description}</div>}
                            {!!product.specifications?.length && <div className="mt-1 max-w-sm text-[11px] text-muted-foreground">{product.specifications.map((specification) => `${specification.name}: ${specification.value}`).join(" · ")}</div>}
                            {product.archived && <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground"><Archive className="h-3 w-3" />Archived</span>}
                          </td>
                          <td className="py-3 capitalize text-muted-foreground">{product.kind}</td>
                          <td className="num py-3 text-muted-foreground">{product.hsn || "—"}</td>
                          <td className="py-3 text-muted-foreground">{product.unit || "—"}</td>
                          <td className="num py-3 text-right">{inr(product.rate)}</td>
                          <td className="py-3 text-muted-foreground">{productTaxPreferenceLabel(product.taxPreference)}</td>
                          <td className="num py-3 text-right">{product.intraGstRate ?? product.gstRate}% / {product.interGstRate ?? product.gstRate}%</td>
                          <td className="py-3 pr-5 text-right">
                            <div className="flex justify-end gap-1">
                              <Button size="sm" variant="ghost" onClick={() => { setEditing(product); setOpen(true); }} data-testid={`button-edit-product-${product.id}`}>Edit</Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={archive.isPending}
                                onClick={() => setArchived(product, !product.archived)}
                                data-testid={`${product.archived ? "button-restore" : "button-archive"}-product-${product.id}`}
                              >{product.archived ? "Restore" : "Archive"}</Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
      </Panel>
      <ProductDialog open={open} onOpenChange={setOpen} product={editing} hasPro={hasPro} />
    </>
  );
}
