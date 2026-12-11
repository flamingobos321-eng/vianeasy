import { useMemo, useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import type { Customer, Dashboard, Document } from "@workspace/api-client-react";
import { DashboardView } from "@/components/dashboard-view";
import { DocumentPaper } from "@/components/document-paper";
import { PageHeader, Panel, LoadingRows, ErrorState, StatusPill } from "@/components/bits";
import { basePath, fmtDate, inr, stateName } from "@/lib/format";
import { Eye, LayoutGrid, FileText, PackageSearch, Users, BarChart3, Settings, Printer } from "lucide-react";
import { ShellFrame } from "@/components/app-shell";
import { CompanyBankDetails } from "@/components/company-bank-details";
import { demoBusiness } from "@/lib/demo-business";
import { productBrandingAssetUrl } from "@/lib/product-branding-assets";
import { businessGstRegistrationLabel, customerGstTreatmentLabel, documentClassLabel } from "@/lib/gst-treatment";
import { productTaxPreferenceLabel } from "@/lib/product-tax";

async function getJson<T>(path: string): Promise<T> {
  const r = await fetch(path);
  if (!r.ok) throw new Error(`Demo data unavailable (${r.status})`);
  return r.json() as Promise<T>;
}

type Tab = "dashboard" | "documents" | "products" | "customers" | "reports" | "business";
type DocFilter = "all" | "invoice" | "quotation" | "credit_note";

const DEMO_NAV: { href: string; label: string; icon: typeof LayoutGrid; tab: Tab }[] = [
  { href: "#dashboard", label: "Dashboard", icon: LayoutGrid, tab: "dashboard" },
  { href: "#documents", label: "Documents", icon: FileText, tab: "documents" },
  { href: "#products", label: "Products", icon: PackageSearch, tab: "products" },
  { href: "#customers", label: "Customers", icon: Users, tab: "customers" },
  { href: "#reports", label: "Reports", icon: BarChart3, tab: "reports" },
  { href: "#business", label: "Business details", icon: Settings, tab: "business" },
];

const DEMO_PRODUCTS = [
  { id: "dp-1", name: "Brand identity design", kind: "service", hsn: "9983", unit: "SET", rate: 18000, taxPreference: "taxable", intraGstRate: 18, interGstRate: 18 },
  { id: "dp-2", name: "Office supplies", kind: "goods", hsn: "4820", unit: "NOS", rate: 12500, taxPreference: "taxable", intraGstRate: 18, interGstRate: 18 },
  { id: "dp-3", name: "Monthly consulting", kind: "service", hsn: "9983", unit: "HRS", rate: 8000, taxPreference: "taxable", intraGstRate: 18, interGstRate: 18 },
  { id: "dp-4", name: "Website development", kind: "service", hsn: "9983", unit: "SET", rate: 25000, taxPreference: "taxable", intraGstRate: 18, interGstRate: 18 },
  { id: "dp-5", name: "Print materials", kind: "goods", hsn: "4911", unit: "NOS", rate: 4500, taxPreference: "taxable", intraGstRate: 18, interGstRate: 18 },
  { id: "dp-6", name: "Social media package", kind: "service", hsn: "9983", unit: "SET", rate: 12000, taxPreference: "taxable", intraGstRate: 18, interGstRate: 18 },
] as const;

const VALID_TABS: readonly Tab[] = ["dashboard", "documents", "products", "customers", "reports", "business"];
const VALID_FILTERS: readonly DocFilter[] = ["all", "invoice", "quotation", "credit_note"];

function initialDemoState(): { tab: Tab; docFilter: DocFilter } {
  if (typeof window === "undefined") return { tab: "dashboard", docFilter: "all" };
  const params = new URLSearchParams(window.location.search);
  const rawTab = params.get("tab") as Tab | null;
  const rawFilter = params.get("filter") as DocFilter | null;
  return {
    tab: rawTab && VALID_TABS.includes(rawTab) ? rawTab : "dashboard",
    docFilter: rawFilter && VALID_FILTERS.includes(rawFilter) ? rawFilter : "all",
  };
}

export default function DemoPage() {
  const initial = useMemo(() => initialDemoState(), []);
  const [tab, setTab] = useState<Tab>(initial.tab);
  const [docFilter, setDocFilter] = useState<DocFilter>(initial.docFilter);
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

  const title =
    tab === "dashboard" ? "Overview"
      : tab === "documents" ? "Documents"
        : tab === "products" ? "Products"
          : tab === "customers" ? "Customers"
            : tab === "reports" ? "Reports"
              : "Business details";

  const filteredDocs = useMemo(() => {
    const all = docs.data ?? [];
    return docFilter === "all" ? all : all.filter((d) => d.kind === docFilter);
  }, [docs.data, docFilter]);

  const demoReport = useMemo(() => {
    const all = docs.data ?? [];
    const invoices = all.filter((d) => d.kind === "invoice");
    const creditNotes = all.filter((d) => d.kind === "credit_note");
    const taxable = invoices.reduce((s, d) => s + d.subtotal, 0) - creditNotes.reduce((s, d) => s + d.subtotal, 0);
    const cgst = invoices.reduce((s, d) => s + d.cgst, 0) - creditNotes.reduce((s, d) => s + d.cgst, 0);
    const sgst = invoices.reduce((s, d) => s + d.sgst, 0) - creditNotes.reduce((s, d) => s + d.sgst, 0);
    const igst = invoices.reduce((s, d) => s + d.igst, 0) - creditNotes.reduce((s, d) => s + d.igst, 0);
    const netTotal = invoices.reduce((s, d) => s + d.total, 0) - creditNotes.reduce((s, d) => s + d.total, 0);
    const collected = invoices.reduce((s, d) => s + d.paid, 0);
    const outstanding = invoices.reduce((s, d) => s + d.balance, 0);

    const hsnMap = new Map<string, { hsn: string; unit: string; qty: number; taxable: number; tax: number }>();
    for (const d of [...invoices, ...creditNotes]) {
      const sign = d.kind === "credit_note" ? -1 : 1;
      for (const item of d.items) {
        const key = `${item.hsn || "—"}|${item.unit || "NOS"}`;
        const lineTaxable = item.quantity * item.rate;
        const lineTax = (lineTaxable * item.gstRate) / 100;
        const cur = hsnMap.get(key) ?? { hsn: item.hsn || "—", unit: item.unit || "NOS", qty: 0, taxable: 0, tax: 0 };
        cur.qty += sign * item.quantity;
        cur.taxable += sign * lineTaxable;
        cur.tax += sign * lineTax;
        hsnMap.set(key, cur);
      }
    }

    return {
      invoiceCount: invoices.length,
      creditNoteCount: creditNotes.length,
      taxable,
      gst: cgst + sgst + igst,
      cgst,
      sgst,
      igst,
      netTotal,
      collected,
      outstanding,
      hsnRows: Array.from(hsnMap.values()),
    };
  }, [docs.data]);

  return (
    <ShellFrame businessName={demoBusiness.name} demo={{ items: DEMO_NAV.map(({ tab: _t, ...n }) => n), active: DEMO_NAV.find((n) => n.tab === tab)!.href, onSelect: select, banner }}>
      <div className="no-print"><PageHeader eyebrow="Demo workspace · fictional data" title={title} /></div>

      {tab === "dashboard" && (
        <div className="no-print mb-6 rounded-lg border bg-card p-4 text-sm">
          <p className="font-semibold">Explore the full VianEasy workflow</p>
          <p className="mt-1 text-muted-foreground">Browse sample Tax Invoices, Quotations, and a Credit Note (CN-0001), see reusable Products with HSN/SAC defaults, check Customer GST treatments, and review the Monthly & GST summary report.</p>
          <div className="mt-3 flex flex-wrap gap-4">
            <button onClick={() => select("#documents")} className="font-semibold text-primary underline underline-offset-2" data-testid="button-demo-explore-documents">View sample documents</button>
            <button onClick={() => select("#products")} className="font-semibold text-primary underline underline-offset-2" data-testid="button-demo-explore-products">Browse saved products</button>
            <button onClick={() => select("#reports")} className="font-semibold text-primary underline underline-offset-2" data-testid="button-demo-explore-reports">Preview GST report</button>
          </div>
        </div>
      )}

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
          <Panel
            title="Example documents"
            action={(
              <div className="flex flex-wrap gap-1.5 text-xs">
                {([
                  ["all", "All"],
                  ["invoice", "Invoices"],
                  ["quotation", "Quotations"],
                  ["credit_note", "Credit notes"],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setDocFilter(key)}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors ${docFilter === key ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"}`}
                    data-testid={`button-demo-filter-${key}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          >
            <DemoDocList docs={filteredDocs} onOpen={setOpen} />
          </Panel>
        )
      ))}

      {tab === "products" && (
        <Panel title="Example saved products & services">
          <p className="border-b px-5 py-3 text-xs text-muted-foreground">
            Save frequently billed goods and services once with HSN/SAC, unit, default rate, and intra/inter-state GST rates so invoice lines fill automatically.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-sm">
              <thead>
                <tr className="border-b bg-muted/60 text-left text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
                  <th className="px-5 py-2.5">Name</th>
                  <th className="py-2.5">Type</th>
                  <th className="py-2.5">HSN / SAC</th>
                  <th className="py-2.5">Unit</th>
                  <th className="py-2.5 text-right">Default rate</th>
                  <th className="py-2.5">Tax preference</th>
                  <th className="px-5 py-2.5 text-right">Intra / Inter GST</th>
                </tr>
              </thead>
              <tbody>
                {DEMO_PRODUCTS.map((product) => (
                  <tr key={product.id} className="border-b border-border/70 last:border-0">
                    <td className="px-5 py-3 font-medium">{product.name}</td>
                    <td className="py-3 capitalize text-muted-foreground">{product.kind}</td>
                    <td className="num py-3 text-muted-foreground">{product.hsn}</td>
                    <td className="py-3 text-muted-foreground">{product.unit}</td>
                    <td className="num py-3 text-right">{inr(product.rate)}</td>
                    <td className="py-3 text-muted-foreground">{productTaxPreferenceLabel(product.taxPreference)}</td>
                    <td className="num px-5 py-3 text-right">{product.intraGstRate}% / {product.interGstRate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {tab === "customers" && (custs.isLoading ? <Panel><LoadingRows /></Panel> : custs.isError || !custs.data ? <Panel><ErrorState message={(custs.error as Error)?.message ?? "Unavailable"} onRetry={() => custs.refetch()} /></Panel> : (
        <Panel title="Example customers">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-sm">
              <thead>
                <tr className="border-b bg-muted/60 text-left text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
                  <th className="px-5 py-2.5">Customer</th>
                  <th className="py-2.5">GST treatment</th>
                  <th className="py-2.5">State</th>
                  <th className="py-2.5 text-right">Net invoiced</th>
                  <th className="py-2.5 text-right">Paid</th>
                  <th className="px-5 py-2.5 text-right">Balance</th>
                </tr>
              </thead>
              <tbody>
                {custs.data.map((c) => (
                  <tr key={c.id} className="border-b border-border/70 last:border-0">
                    <td className="px-5 py-3 font-medium">
                      {c.name}
                      <div className="num text-xs font-normal text-muted-foreground">{c.gstin || "No GSTIN"}</div>
                    </td>
                    <td className="py-3 text-xs text-muted-foreground">{customerGstTreatmentLabel(c.gstTreatment)}</td>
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

      {tab === "reports" && (docs.isLoading ? <Panel><LoadingRows rows={6} /></Panel> : docs.isError || !docs.data ? <Panel><ErrorState message={(docs.error as Error)?.message ?? "Unavailable"} onRetry={() => docs.refetch()} /></Panel> : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Net invoiced", inr(demoReport.netTotal), `${demoReport.invoiceCount} invoices · ${demoReport.creditNoteCount} credit note`],
              ["Taxable value", inr(demoReport.taxable), "After credit note adjustment"],
              ["GST charged", inr(demoReport.gst), `CGST ${inr(demoReport.cgst)} · SGST ${inr(demoReport.sgst)} · IGST ${inr(demoReport.igst)}`],
              ["Collected / Due", inr(demoReport.collected), `Outstanding ${inr(demoReport.outstanding)}`],
            ].map(([label, value, sub]) => (
              <div key={label} className="rounded-lg border bg-card p-4">
                <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
                <div className="num mt-2 text-2xl font-semibold">{value}</div>
                <div className="mt-1 text-xs text-muted-foreground">{sub}</div>
              </div>
            ))}
          </div>

          <Panel title="Example HSN / SAC summary (net of credit notes)">
            <p className="border-b px-5 py-3 text-xs text-muted-foreground">
              In your own workspace, Reports includes both Monthly overview and the GST report tab (Transaction Summary, HSN, Nil, B2CS, and Documents Issued) with CSV exports for your CA.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] text-sm">
                <thead>
                  <tr className="border-b bg-muted/60 text-left text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
                    <th className="px-5 py-2.5">HSN / SAC</th>
                    <th className="py-2.5">Unit</th>
                    <th className="py-2.5 text-right">Net qty</th>
                    <th className="py-2.5 text-right">Taxable value</th>
                    <th className="px-5 py-2.5 text-right">Total GST</th>
                  </tr>
                </thead>
                <tbody>
                  {demoReport.hsnRows.map((row) => (
                    <tr key={`${row.hsn}-${row.unit}`} className="border-b border-border/70 last:border-0">
                      <td className="num px-5 py-3 font-medium">{row.hsn}</td>
                      <td className="py-3 text-muted-foreground">{row.unit}</td>
                      <td className="num py-3 text-right">{row.qty}</td>
                      <td className="num py-3 text-right">{inr(row.taxable)}</td>
                      <td className="num px-5 py-3 text-right font-medium">{inr(row.tax)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      ))}

      {tab === "business" && <Panel title="Example business profile">
        <div className="space-y-6 p-6">
          <p className="text-sm text-muted-foreground">Read-only example of your business settings. All company, GSTIN, UPI, and bank details below are fictional and must not be used for payments.</p>
          <div>
            <img src={productBrandingAssetUrl("wordmark.png", import.meta.env.BASE_URL)} alt="VianEasy sample company logo" className="mb-4 h-12 max-w-full object-contain object-left" />
            <h2 className="font-semibold">{demoBusiness.name}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {businessGstRegistrationLabel(demoBusiness.gstRegistrationType)} · GSTIN <span className="num">{demoBusiness.gstin}</span>
            </p>
            <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{demoBusiness.address}</p>
            <p className="mt-1 text-sm text-muted-foreground">{demoBusiness.email}</p>
            <p className="mt-1 text-sm text-muted-foreground">State {demoBusiness.stateCode} · {stateName(demoBusiness.stateCode)}</p>
          </div>
          <CompanyBankDetails business={demoBusiness} />
          <p className="text-xs text-muted-foreground">In your own workspace, update these fields under Settings → Business details and choose from Standard, Classic, or Compact print templates. Issued documents retain their saved branding and details.</p>
        </div>
      </Panel>}

      <div className="no-print surface mt-8 flex flex-col items-center gap-3 p-8 text-center">
        <h2 className="font-display text-2xl font-semibold">Ready for your own books?</h2>
        <p className="max-w-md text-sm text-muted-foreground">Your workspace starts empty and private. Add your business, save your frequent items, and raise your first invoice.</p>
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
            <span className="num w-28 shrink-0 font-medium">{d.number}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{d.customerName}</span>
              <span className="block text-xs text-muted-foreground">
                {documentClassLabel(d)} · {fmtDate(d.date)}
                {d.sourceDocumentNumber ? ` · Against ${d.sourceDocumentNumber}` : ""}
              </span>
            </span>
            <span className="hidden sm:block"><StatusPill status={d.status} /></span>
            <span className="num shrink-0">{inr(d.total)}</span>
            <span className="num hidden w-24 shrink-0 text-right font-semibold sm:block">{d.kind === "invoice" ? inr(d.balance) : "—"}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
