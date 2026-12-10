import { useEffect, useState } from "react";
import { Link } from "wouter";
import { useListCustomers, type Customer } from "@workspace/api-client-react";
import { PageHeader, Panel, LoadingRows, ErrorState, EmptyState } from "@/components/bits";
import { CustomerDialog } from "@/components/dialogs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { errMsg, inr, stateName } from "@/lib/format";
import { paymentTermLabel } from "@/lib/payment-terms";
import { customerGstTreatmentLabel, resolveCustomerGstTreatment } from "@/lib/gst-treatment";
import { Plus, Search, Users } from "lucide-react";

export default function CustomersPage() {
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => { const t = setTimeout(() => setSearch(q.trim()), 250); return () => clearTimeout(t); }, [q]);
  const list = useListCustomers(search ? { search } : undefined);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);

  return (
    <>
      <PageHeader eyebrow="Ledger" title="Customers">
        <Button onClick={() => { setEditing(null); setOpen(true); }} data-testid="button-new-customer"><Plus className="h-4 w-4" />New customer</Button>
      </PageHeader>
      <Panel>
        <div className="flex items-center gap-2 border-b px-4 py-3">
          <Search className="h-4 w-4 text-muted-foreground" />
          <Input data-testid="input-search-customers" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, phone or GSTIN" className="border-0 bg-transparent shadow-none focus-visible:ring-0" />
        </div>
        {list.isLoading ? <LoadingRows /> : list.isError ? <ErrorState message={errMsg(list.error)} onRetry={() => list.refetch()} />
          : (list.data ?? []).length === 0 ? (
            <EmptyState icon={<Users className="h-5 w-5" />} title={search ? "No match" : "No customers yet"} body={search ? `Nobody matches "${search}".` : "Add the people and firms you bill. Their state sets the GST type."}>
              {!search && <Button onClick={() => { setEditing(null); setOpen(true); }}>Add a customer</Button>}
            </EmptyState>
          ) : (
            <>
              <ul className="divide-y divide-border/70 md:hidden">
                {list.data!.map((c) => (
                  <li key={c.id} className="px-4 py-3.5" data-testid={`card-customer-${c.id}`}>
                    <div className="flex items-start justify-between gap-2">
                      <Link href={`/customers/${c.id}`} className="min-w-0 flex-1" data-testid={`link-customer-mobile-${c.id}`}>
                        <div className="truncate font-semibold text-foreground">{c.name}</div>
                        <div className="mt-0.5 text-xs text-muted-foreground">
                          {[customerGstTreatmentLabel(resolveCustomerGstTreatment(c)), c.stateCode ? stateName(c.stateCode) : null, c.phone].filter(Boolean).join(" · ") || "No contact details"}
                        </div>
                      </Link>
                      <div className="num shrink-0 text-right">
                        <div className={`text-sm font-semibold ${c.balance > 0 ? "text-accent" : "text-muted-foreground"}`}>{inr(c.balance)}</div>
                        <div className="text-[11px] text-muted-foreground">balance</div>
                      </div>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span className="num">{c.documentCount} docs · Invoiced {inr(c.invoiced)}</span>
                      <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs" onClick={() => { setEditing(c); setOpen(true); }}>Edit</Button>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[640px] text-sm">
                  <thead><tr className="border-b text-left text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                    <th className="px-5 py-2.5">Customer</th><th className="py-2.5">State</th><th className="py-2.5 text-right">Docs</th><th className="py-2.5 text-right">Invoiced</th><th className="py-2.5 text-right">Paid</th><th className="py-2.5 text-right">Balance</th><th className="px-5 py-2.5" />
                  </tr></thead>
                  <tbody>
                    {list.data!.map((c) => (
                      <tr key={c.id} className="border-b border-dashed last:border-0 hover:bg-secondary/50" data-testid={`row-customer-${c.id}`}>
                        <td className="px-5 py-3">
                          <Link href={`/customers/${c.id}`} className="font-medium hover:text-accent" data-testid={`link-customer-${c.id}`}>{c.name}</Link>
                          <div className="text-xs text-muted-foreground">{[customerGstTreatmentLabel(resolveCustomerGstTreatment(c)), c.gstin, c.phone, paymentTermLabel(c.defaultPaymentTerms)].filter(Boolean).join(" · ") || "No contact details"}</div>
                        </td>
                        <td className="py-3 text-muted-foreground">{c.stateCode ? stateName(c.stateCode) : "—"}</td>
                        <td className="num py-3 text-right">{c.documentCount}</td>
                        <td className="num py-3 text-right">{inr(c.invoiced)}</td>
                        <td className="num py-3 text-right">{inr(c.paid)}</td>
                        <td className={`num py-3 text-right ${c.balance > 0 ? "font-semibold text-accent" : "text-muted-foreground"}`}>{inr(c.balance)}</td>
                        <td className="px-5 py-3 text-right"><Button size="sm" variant="ghost" onClick={() => { setEditing(c); setOpen(true); }} data-testid={`button-edit-customer-${c.id}`}>Edit</Button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
      </Panel>
      <CustomerDialog open={open} onOpenChange={setOpen} customer={editing} />
    </>
  );
}
