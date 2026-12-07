import { useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import type { Customer, Dashboard, Document } from "@workspace/api-client-react";
import { DashboardView } from "@/components/dashboard-view";
import { DocumentPaper } from "@/components/document-paper";
import { PageHeader, Panel, LoadingRows, ErrorState } from "@/components/bits";
import { basePath, inr, stateName } from "@/lib/format";
import { Eye, LayoutGrid, FileText, Users, Settings, Printer } from "lucide-react";
import { ShellFrame } from "@/components/app-shell";
import { CompanyBankDetails } from "@/components/company-bank-details";
import { demoBusiness } from "@/lib/demo-business";
import { productBrandingAssetUrl } from "@/lib/product-branding-assets";

async function getJson<T>(path: string): Promise<T> {
  const r = await fetch(path);
  if (!r.ok) throw new Error(`Demo data unavailable (${r.status})`);
  return r.json() as Promise<T>;
}

type Tab = "dashboard" | "documents" | "customers" | "business";
const DEMO_NAV: { href: string; label: string; icon: typeof LayoutGrid; tab: Tab }[] = [
  { href: "#dashboard", label: "Dashboard", icon: LayoutGrid, tab: "dashboard" },
  { href: "#documents", label: "Documents", icon: FileText, tab: "documents" },
  { href: "#customers", label: "Customers", icon: Users, tab: "customers" },
  { href: "#business", label: "Business details", icon: Settings, tab: "business" },
];

export default function DemoPage() {
  const [tab, setTab] = useState<Tab>("dashboard");
  const [open, setOpen] = useState<Document | null>(null);
  const dash = useQuery({ queryKey: ["demo", "dashboard"], queryFn: () => getJson<Dashboard>(`${basePath}/api/demo/dashboard`) });
  const docs = useQuery({ queryKey: ["demo", "documents"], queryFn: () => getJson<Document[]>(`${basePath}/api/demo/documents`) });
  const custs = useQuery({ queryKey: ["demo", "customers"], queryFn: () => getJson<Customer[]>(`${basePath}/api/demo/customers`) });

  const select = (href: string) => { setTab((DEMO_NAV.find((n) => n.href === href)?.tab ?? "dashboard")); setOpen(null); };
  const banner = (
    <div className="no-print border-b bg-[hsl(206_88%_19%)] text-white">
      <div className="flex items-center justify-between gap-3 px-4 py-2 text-xs sm:text-sm md:px-8">
        <span className="flex min-w-0 items-center gap-2"><Eye className="h-4 w-4 shrink-0 text-[#7DDDF5]" /><span className="truncate"><b>Read-only demo.</b><span className="hidden sm:inline"> Fictional example data, separate from real businesses. Nothing can be saved.</span></span></span>
        <Link href="/sign-up" className="shrink-0 rounded-md bg-white px-3 py-1 text-xs font-semibold text-[hsl(206_88%_19%)]" data-testid="link-demo-signup">Start free</Link>
      </div>
    </div>
  );
  const title = tab === "dashboard" ? "Overview" : tab === "documents" ? "Documents" : tab === "customers" ? "Customers" : "Business details";

  return (
    <ShellFrame businessName={demoBusiness.name} demo={{ items: DEMO_NAV.map(({ tab: _t, ...n }) => n), active: DEMO_NAV.find((n) => n.tab === tab)!.href, onSelect: select, banner }}>
        <div className="no-print"><PageHeader eyebrow="Demo workspace · fictional data" title={title} /></div>
        {tab === "dashboard" && <div className="no-print mb-6 rounded-lg border bg-card p-4 text-sm">
          <p className="font-semibold">Explore the latest document layout</p>
          <p className="mt-1 text-muted-foreground">Preview the company logo, supplier and customer addresses, and company bank details on example invoices and quotations.</p>
          <button onClick={() => select("#documents")} className="mt-3 font-semibold text-primary underline underline-offset-2" data-testid="button-demo-explore-documents">View sample documents</button>
        </div>}
        {tab === "dashboard" && (dash.isLoading ? <Panel><LoadingRows rows={6} /></Panel> : dash.isError || !dash.data ? <Panel><ErrorState message={(dash.error as Error)?.message ?? "Unavailable"} onRetry={() => dash.refetch()} /></Panel> : <DashboardView dash={dash.data} demo />)}
        {tab === "documents" && (docs.isLoading || custs.isLoading ? <Panel><LoadingRows /></Panel> : docs.isError || custs.isError || !docs.data || !custs.data ? <Panel><ErrorState message={(docs.error as Error)?.message || (custs.error as Error)?.message || "Unavailable"} onRetry={() => { docs.refetch(); custs.refetch(); }} /></Panel> : (
          open ? (
            <div className="space-y-4">
              <div className="no-print flex items-center justify-between gap-4">
                <button onClick={() => setOpen(null)} className="text-sm text-muted-foreground hover:text-foreground" data-testid="button-demo-back">Back to list</button>
                <button onClick={() => window.print()} className="inline-flex items-center gap-2 text-sm font-semibold text-primary" data-testid="button-demo-print"><Printer className="h-4 w-4" />Print / Save PDF</button>
              </div>
              <DocumentPaper doc={open} business={demoBusiness} customer={custs.data.find((c) => c.id === open.customerId)} />
            </div>
          ) : (
            <Panel title="Example documents">
              <DemoDocList docs={docs.data} onOpen={setOpen} />
            </Panel>
          )
        ))}
        {tab === "customers" && (custs.isLoading ? <Panel><LoadingRows /></Panel> : custs.isError || !custs.data ? <Panel><ErrorState message={(custs.error as Error)?.message ?? "Unavailable"} onRetry={() => custs.refetch()} /></Panel> : (
          <Panel title="Example customers">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead><tr className="border-b bg-muted/60 text-left text-[11px] uppercase tracking-[0.06em] text-muted-foreground"><th className="px-5 py-2.5">Customer</th><th className="py-2.5">State</th><th className="py-2.5 text-right">Invoiced</th><th className="py-2.5 text-right">Paid</th><th className="px-5 py-2.5 text-right">Balance</th></tr></thead>
                <tbody>
                  {custs.data.map((c) => (
                    <tr key={c.id} className="border-b border-border/70 last:border-0">
                      <td className="px-5 py-3 font-medium">{c.name}<div className="text-xs font-normal text-muted-foreground">{c.gstin || "Unregistered"}</div></td>
                      <td className="py-3 text-muted-foreground">{stateName(c.stateCode)}</td>
                      <td className="num py-3 text-right">{inr(c.invoiced)}</td>
                      <td className="num py-3 text-right">{inr(c.paid)}</td>
                      <td className={`num px-5 py-3 text-right ${c.balance > 0 ? "font-semibold" : "text-muted-foreground"}`}>{inr(c.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        ))}
        {tab === "business" && <Panel title="Example business profile">
          <div className="space-y-6 p-6">
            <p className="text-sm text-muted-foreground">Read-only example of your business settings. All company and bank details below are fictional and must not be used for payments.</p>
            <div>
              <img src={productBrandingAssetUrl("wordmark.png", import.meta.env.BASE_URL)} alt="VianEasy sample company logo" className="mb-4 h-12 max-w-full object-contain object-left" />
              <h2 className="font-semibold">{demoBusiness.name}</h2>
              <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{demoBusiness.address}</p>
              <p className="mt-1 text-sm text-muted-foreground">{demoBusiness.email}</p>
              <p className="mt-1 text-sm text-muted-foreground">State {demoBusiness.stateCode} · {stateName(demoBusiness.stateCode)}</p>
            </div>
            <CompanyBankDetails business={demoBusiness} />
            <p className="text-xs text-muted-foreground">In your own workspace, update these fields under Settings → Business details. New or edited invoices and quotations use the saved business details; issued documents retain their saved version.</p>
          </div>
        </Panel>}
        <div className="no-print surface mt-8 flex flex-col items-center gap-3 p-8 text-center">
          <h2 className="font-display text-2xl font-semibold">Ready for your own books?</h2>
          <p className="max-w-md text-sm text-muted-foreground">Your workspace starts empty and private. Add your business, then raise the first invoice.</p>
          <Link href="/sign-up" className="rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground" data-testid="link-demo-signup-bottom">Create free account</Link>
        </div>
    </ShellFrame>
  );
}

function DemoDocList({ docs, onOpen }: { docs: Document[]; onOpen: (d: Document) => void }) {
  return (
    <ul className="divide-y">
      {docs.map((d) => (
        <li key={d.id}>
          <button onClick={() => onOpen(d)} className="flex w-full items-center gap-4 px-5 py-3 text-left transition-colors hover:bg-[hsl(203_80%_97%)]" data-testid={`button-demo-doc-${d.id}`}>
            <span className="num w-36 shrink-0 font-medium">{d.number}</span>
            <span className="min-w-0 flex-1 truncate">{d.customerName}<span className="ml-2 text-xs uppercase text-muted-foreground">{d.kind}</span></span>
            <span className="num">{inr(d.total)}</span>
            <span className="num hidden w-28 text-right font-semibold sm:block">{d.kind === "invoice" ? inr(d.balance) : ""}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
