import { useState } from "react";
import { Link } from "wouter";
import {
  ArrowRight,
  BarChart3,
  Check,
  FileCheck2,
  FileText,
  LayoutGrid,
  Users,
} from "lucide-react";
import { trackMetaSignUpClick } from "@/lib/meta-pixel";

type ShowcaseTab = {
  id: string;
  label: string;
  icon: typeof LayoutGrid;
  title: string;
  summary: string;
  image: string;
  alt: string;
  demoHref: string;
  points: string[];
};

const base = import.meta.env.BASE_URL;

const TABS: ShowcaseTab[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: LayoutGrid,
    title: "See collected revenue and outstanding dues at a glance",
    summary:
      "Track total invoiced, collected, overdue and pending balances the moment you open VianEasy.",
    image: `${base}screenshots/dashboard.jpg`,
    alt: "VianEasy dashboard showing outstanding dues, overdue total, collected revenue, collection progress bar and recent invoices",
    demoHref: "/demo?tab=dashboard",
    points: [
      "Live cards for Outstanding, Overdue, Collected and Invoiced totals",
      "Customer-wise “Who owes you” breakdown so follow-ups stay simple",
      "Quick access to recent Tax Invoices, quotations and credit notes",
    ],
  },
  {
    id: "invoices",
    label: "GST Invoices",
    icon: FileText,
    title: "Create GST invoices and track every rupee received",
    summary:
      "Raise Tax Invoices, Bills of Supply or No GST documents with automatic CGST/SGST or IGST calculation.",
    image: `${base}screenshots/invoices.jpg`,
    alt: "VianEasy GST invoices list showing invoice numbers, customer names, payment statuses and remaining balances",
    demoHref: "/demo?tab=documents&filter=invoice",
    points: [
      "Automatic intra-state (CGST + SGST) and inter-state (IGST) tax split",
      "Record full or partial payments via cash, UPI or bank transfer",
      "Clear Paid, Part paid, Unpaid and Overdue status per invoice",
    ],
  },
  {
    id: "quotations",
    label: "Quotations",
    icon: FileCheck2,
    title: "Send clean quotations and convert them into invoices",
    summary:
      "Prepare itemised GST quotations with saved products and turn approved quotes into invoices in one click.",
    image: `${base}screenshots/quotations.jpg`,
    alt: "VianEasy quotations view showing quotation number, customer, status and total amount",
    demoHref: "/demo?tab=documents&filter=quotation",
    points: [
      "Reuse saved products with HSN/SAC codes, units and default GST rates",
      "Convert an accepted quotation directly into a Tax Invoice",
      "Print, save as PDF or open a prepared WhatsApp message to share",
    ],
  },
  {
    id: "customers",
    label: "Customers",
    icon: Users,
    title: "Manage customers, GSTINs and live account balances",
    summary:
      "Store every customer’s GST treatment, state and billing details once so repeat billing takes seconds.",
    image: `${base}screenshots/customers.jpg`,
    alt: "VianEasy customers screen showing customer GSTIN, GST treatment, state, net invoiced, paid amount and pending balance",
    demoHref: "/demo?tab=customers",
    points: [
      "Supports Regular, Composition and Unregistered customer treatments",
      "See net invoiced, total paid and pending balance per customer",
      "Open full customer statements whenever you need to reconcile dues",
    ],
  },
  {
    id: "reports",
    label: "Payments & Reports",
    icon: BarChart3,
    title: "Review monthly collections and GST summaries for your CA",
    summary:
      "Check net invoiced totals, taxable value, CGST/SGST/IGST charged and HSN/SAC summaries in one place.",
    image: `${base}screenshots/reports.jpg`,
    alt: "VianEasy reports screen showing net invoiced, taxable value, GST charged breakdown, collected vs due and HSN/SAC summary table",
    demoHref: "/demo?tab=reports",
    points: [
      "Monthly overview of collections, outstanding dues and tax charged",
      "HSN/SAC summary net of GST credit notes",
      "Download clean CSV exports to share with your accountant",
    ],
  },
];

export default function ProductShowcase() {
  const [activeId, setActiveId] = useState<string>(TABS[0].id);
  const current = TABS.find((t) => t.id === activeId) ?? TABS[0];

  return (
    <section
      id="product-tour"
      className="border-y border-border bg-[linear-gradient(180deg,hsl(203_65%_98%)_0%,hsl(0_0%_100%)_100%)]"
      aria-labelledby="product-tour-heading"
      data-testid="section-product-showcase"
    >
      <div className="mx-auto max-w-6xl px-5 py-14 sm:py-20">
        <div className="max-w-2xl">
          <p className="eyebrow mb-2 text-primary">Inside the actual app</p>
          <h2
            id="product-tour-heading"
            className="font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
          >
            See VianEasy before you sign up.
          </h2>
          <p className="mt-3 text-base leading-7 text-muted-foreground">
            Real screens from the VianEasy workspace — from dashboard dues and GST invoices to quotations, customer balances and monthly reports.
          </p>
        </div>

        <div
          className="mt-7 flex flex-wrap gap-2"
          role="tablist"
          aria-label="VianEasy application screens"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = tab.id === current.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveId(tab.id)}
                data-testid={`tab-showcase-${tab.id}`}
                className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors ${
                  isActive
                    ? "border-primary bg-primary text-primary-foreground shadow-sm"
                    : "border-border bg-white text-foreground hover:border-primary/40 hover:bg-[hsl(203_75%_97%)]"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="mt-6 grid items-center gap-8 lg:grid-cols-[1.35fr_0.85fr]">
          <div className="overflow-hidden rounded-xl border border-primary/15 bg-white shadow-[0_24px_60px_-34px_hsl(203_95%_33%/.28)]">
            <div className="flex items-center justify-between border-b border-border bg-[hsl(203_55%_98%)] px-4 py-2.5 text-xs text-muted-foreground">
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="h-2.5 w-2.5 rounded-full bg-primary/25" />
                <span className="h-2.5 w-2.5 rounded-full bg-primary/25" />
                <span className="h-2.5 w-2.5 rounded-full bg-primary/25" />
              </div>
              <span className="font-medium text-foreground/80">vianeasy.com · {current.label}</span>
              <Link
                href={current.demoHref}
                className="font-semibold text-primary hover:underline"
              >
                Open demo
              </Link>
            </div>
            <img
              src={current.image}
              alt={current.alt}
              width={1280}
              height={800}
              loading="lazy"
              className="block h-auto w-full bg-white"
            />
          </div>

          <div className="space-y-5">
            <div>
              <h3 className="font-display text-2xl font-semibold leading-snug text-foreground">
                {current.title}
              </h3>
              <p className="mt-2.5 text-sm leading-6 text-muted-foreground">
                {current.summary}
              </p>
            </div>
            <ul className="space-y-3 text-sm text-foreground">
              {current.points.map((point) => (
                <li key={point} className="flex items-start gap-2.5">
                  <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[hsl(203_80%_94%)] text-primary">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <span className="leading-6 text-foreground/90">{point}</span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/sign-up"
                onClick={() => trackMetaSignUpClick(`showcase_${current.id}`)}
                className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-transform hover:-translate-y-px"
              >
                Start Free <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href={current.demoHref}
                className="inline-flex items-center gap-2 rounded-md border border-border bg-white px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-[hsl(203_75%_97%)]"
              >
                Try in Live Demo
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
