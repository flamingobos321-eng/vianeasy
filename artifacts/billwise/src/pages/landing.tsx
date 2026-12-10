import { Link } from "wouter";
import { ArrowRight, Printer, Receipt, Landmark, FileSpreadsheet, MessageCircle, Download, Calculator, PackageSearch, FileMinus2, BarChart3 } from "lucide-react";
import { Logo } from "@/components/bits";
import CustomerTestimonials from "@/components/customer-testimonials";
import { LegalLinks } from "@/components/legal-layout";
import { CONTACT_EMAIL, CONTACT_PHONE, CONTACT_PHONE_HREF, OPERATOR } from "@/lib/legal-content";
import PricingComparison from "@/components/pricing-comparison";

export default function Landing() {
  return (
    <div className="paper-grain min-h-[100dvh] bg-background">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo priority />
        <nav className="flex items-center gap-2 text-sm">
          <Link href="/demo" className="hidden rounded-md px-3 py-2 hover:bg-secondary sm:block" data-testid="link-demo-top">Live demo</Link>
          <Link href="/sign-in" className="rounded-md px-3 py-2 hover:bg-secondary" data-testid="link-sign-in">Sign in</Link>
          <Link href="/sign-up" className="rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground transition-transform hover:-translate-y-px" data-testid="link-sign-up">Start free</Link>
        </nav>
      </header>

      <section className="mx-auto grid max-w-6xl gap-12 px-5 pb-20 pt-10 lg:grid-cols-[1.1fr_1fr] lg:pt-16">
        <div className="rise">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs"><span className="h-1.5 w-1.5 rounded-full bg-accent" /> GST billing for shops, studios and traders</div>
          <h1 className="font-display text-5xl font-semibold leading-[1.02] md:text-7xl">GST Billing <span className="text-accent">Made Simple.</span></h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground">Move off spreadsheets in minutes. Save your products and customers once, raise Tax Invoices, Bills of Supply, quotations, or credit notes, track every rupee received, and export monthly & GST reports for your CA.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/sign-up" className="inline-flex items-center gap-2 rounded-md bg-accent px-5 py-3 font-semibold text-accent-foreground transition-transform hover:-translate-y-0.5" data-testid="link-hero-signup">Open your books <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/demo" className="inline-flex items-center gap-2 rounded-md border bg-card px-5 py-3 font-semibold transition-colors hover:bg-secondary" data-testid="link-hero-demo">Walk through the demo</Link>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">Free for 10 invoices and 10 quotations every month. No card asked.</p>
        </div>

        <Link href="/demo" className="group relative block rise" style={{ animationDelay: ".12s" }} data-testid="link-demo-preview">
          <div className="absolute -inset-4 rounded-2xl bg-gradient-to-br from-[hsl(191_86%_73%/.35)] to-[hsl(203_95%_33%/.12)]" />
          <div className="relative rounded-lg border bg-card p-6 shadow-xl transition-transform group-hover:-translate-y-1">
            <div className="flex items-start justify-between">
              <div><div className="text-[11px] uppercase tracking-[0.18em] text-accent">Tax invoice</div><div className="num text-xl font-semibold">INV-2025-0042</div></div>
              <span className="rounded-full border border-[hsl(38_70%_72%)] bg-[hsl(38_85%_90%)] px-2 py-0.5 text-[11px] uppercase text-[hsl(30_70%_30%)]">Part paid</span>
            </div>
            <div className="mt-5 space-y-2 border-y py-4 text-sm">
              {[["Teak plywood 19mm", "8 x ₹2,340.00"], ["Fevicol SH 5kg", "3 x ₹1,185.00"], ["Installation labour", "1 x ₹4,500.00"]].map(([a, b]) => (
                <div key={a} className="flex justify-between"><span>{a}</span><span className="num text-muted-foreground">{b}</span></div>
              ))}
            </div>
            <dl className="num mt-4 space-y-1 text-sm">
              <div className="flex justify-between"><dt className="font-sans text-muted-foreground">CGST 9%</dt><dd>₹2,409.75</dd></div>
              <div className="flex justify-between"><dt className="font-sans text-muted-foreground">SGST 9%</dt><dd>₹2,409.75</dd></div>
              <div className="flex justify-between border-t-2 border-foreground pt-2 text-base font-semibold"><dt className="font-sans">Total</dt><dd>₹31,594.50</dd></div>
              <div className="flex justify-between font-semibold text-accent"><dt className="font-sans">Balance</dt><dd>₹11,594.50</dd></div>
            </dl>
            <div className="mt-5 flex items-center justify-between text-xs text-muted-foreground"><span>Example document</span><span className="inline-flex items-center gap-1 font-semibold text-foreground">Open read-only demo <ArrowRight className="h-3 w-3" /></span></div>
          </div>
        </Link>
      </section>

      <section className="border-y bg-card">
        <div className="mx-auto grid max-w-6xl gap-x-8 gap-y-2 px-5 py-4 sm:grid-cols-2 md:grid-cols-3">
          {[
            [Receipt, "Every GST document type", "Tax Invoice, Bill of Supply, or No GST based on business and customer GST treatment. Inclusive or exclusive rates."],
            [PackageSearch, "Saved products & HSN/SAC", "Store goods and services once with unit, default rate, and intra/inter-state GST rates so bills fill fast."],
            [FileMinus2, "Quotes & credit notes", "Convert quotations into invoices in one click, and issue GST credit notes (CN-xxxx) for returns or adjustments."],
            [Landmark, "Payments that reconcile", "Cash, UPI, bank, or other. Part payments and credit notes roll into a live balance per customer."],
            [BarChart3, "Monthly & GST reports", "Review monthly totals, HSN summary, Nil/B2CS breakdown, and download clean CSVs for your CA."],
            [Printer, "Print, PDF & WhatsApp", "Clean A4 templates with your logo and bank/UPI details, shareable link, or ready-to-send WhatsApp text."],
          ].map(([Icon, t, b], i) => {
            const I = Icon as typeof Receipt;
            return (
              <div key={i} className="py-6">
                <I className="h-5 w-5 text-primary" />
                <h3 className="mt-3 font-display text-lg font-semibold">{t as string}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{b as string}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-10 px-5 py-20 md:grid-cols-2">
        <div>
          <h2 className="font-display text-4xl font-semibold">From quotation to cleared balance.</h2>
          <p className="mt-4 text-muted-foreground">Save your frequent items and customers once, send a quote, convert it to an invoice with taxes intact, issue credit notes when needed, and watch the debtor list shrink.</p>
        </div>
        <ol className="space-y-4">
          {[
            "Set up your business with GST registration type, GSTIN, logo, bank details and UPI ID",
            "Save customers (with GST treatment & state) and frequent products (with HSN/SAC & tax rates)",
            "Raise a quotation, Tax Invoice, Bill of Supply, or credit note; CGST/SGST or IGST calculates automatically",
            "Record payments as they arrive; overdue bills and customer statements update on their own",
            "Review Monthly & GST reports and export clean CSVs for your CA",
          ].map((s, i) => (
            <li key={s} className="flex gap-4 border-b pb-4">
              <span className="num text-sm text-accent">0{i + 1}</span><span>{s}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-y border-[hsl(213_26%_88%)] bg-[hsl(210_42%_96%)]/70" aria-labelledby="month-end-heading" data-testid="section-monthly-register">
        <div className="mx-auto grid max-w-6xl gap-9 px-5 py-14 md:grid-cols-[.82fr_1.18fr] md:items-center md:py-16">
          <div>
            <p className="eyebrow mb-3 text-primary">A clearer month-end</p>
            <h2 id="month-end-heading" className="font-display text-3xl font-semibold leading-tight md:text-4xl">Know what came in.<br /><span className="text-primary">Know what is still due.</span></h2>
            <p className="mt-4 max-w-lg text-muted-foreground">Record each payment or credit note against its invoice and keep the remaining balance visible. At month-end, review your Monthly overview and GST report (including HSN summary) and export CSVs for your records or CA.</p>
            <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium text-foreground">
              <span className="inline-flex items-center gap-2"><MessageCircle className="h-4 w-4 text-primary" /> WhatsApp when you choose</span>
              <span className="inline-flex items-center gap-2"><Download className="h-4 w-4 text-primary" /> Print or save as PDF</span>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">Sharing is always manual. VianEasy prepares the document or message; you decide when to send it.</p>
          </div>
          <div className="overflow-hidden rounded-xl border border-[hsl(213_26%_87%)] bg-card shadow-[0_18px_50px_-36px_hsl(212_45%_22%/.35)]">
            <div className="flex items-center justify-between border-b px-4 py-3 sm:px-5">
              <div>
                <p className="text-xs font-semibold text-muted-foreground">EXAMPLE MONTHLY REGISTER</p>
                <p className="mt-0.5 text-sm font-semibold">March · payment status</p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-md bg-[hsl(206_65%_95%)] px-2.5 py-1.5 text-xs font-semibold text-primary"><FileSpreadsheet className="h-3.5 w-3.5" /> CSV export</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs" aria-label="Example monthly invoice register" data-testid="table-monthly-register">
                <thead>
                  <tr className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    <th scope="col" className="px-4 py-2.5 sm:px-5">Document</th>
                    <th scope="col" className="px-2 py-2.5">Received</th>
                    <th scope="col" className="px-4 py-2.5 text-right sm:px-5">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {[
                ["INV-042 · Teak Interiors", "₹20,000", "₹11,594.50", "Part paid"],
                ["INV-041 · Nila Electricals", "₹8,750", "₹0.00", "Paid"],
                ["INV-039 · Aster Studio", "₹0", "₹6,490.00", "Unpaid"],
                  ].map(([document, received, balance, status], index) => (
                    <tr key={document} data-testid={`row-monthly-register-${index + 1}`}>
                      <th scope="row" className="min-w-0 px-4 py-3 text-left font-medium sm:px-5">
                        <span className="block truncate">{document}</span>
                        <span className="mt-0.5 block text-[10px] font-normal text-muted-foreground sm:text-xs">{status}</span>
                      </th>
                      <td className="num whitespace-nowrap px-2 py-3 text-muted-foreground">{received}</td>
                      <td className={`num whitespace-nowrap px-4 py-3 text-right font-semibold sm:px-5 ${balance === "₹0.00" ? "text-muted-foreground" : "text-foreground"}`}>{balance}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t bg-[hsl(210_38%_98%)] px-4 py-3 text-xs sm:px-5">
              <span className="inline-flex items-center gap-2 text-muted-foreground"><Calculator className="h-4 w-4 text-primary" /> Balances update as payments are recorded</span>
              <span className="num hidden font-semibold sm:inline">3 invoices</span>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-14 sm:py-16" aria-labelledby="learn-billing-heading">
        <div className="max-w-2xl">
          <p className="eyebrow mb-2 text-primary">Helpful starting points</p>
          <h2 id="learn-billing-heading" className="font-display text-2xl font-semibold sm:text-3xl">
            Find the billing workflow that fits your next step
          </h2>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            See what the monthly Free plan includes, or learn how VianEasy prepares GST invoices and tracks payments.
          </p>
        </div>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <Link href="/free-gst-billing-software" className="group rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/35 hover:bg-[hsl(203_70%_98%)]">
            <span className="text-xs font-bold uppercase tracking-[0.12em] text-primary">Free plan</span>
            <span className="mt-2 block font-display text-xl font-semibold">Free GST billing for small businesses</span>
            <span className="mt-2 block text-sm leading-6 text-muted-foreground">Understand the 10-invoice and 10-quotation monthly allowance, what stays available, and how to get started.</span>
            <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">View Free plan details <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" /></span>
          </Link>
          <Link href="/gst-invoice-software" className="group rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/35 hover:bg-[hsl(203_70%_98%)]">
            <span className="text-xs font-bold uppercase tracking-[0.12em] text-primary">Invoice workflow</span>
            <span className="mt-2 block font-display text-xl font-semibold">GST invoice software for small businesses</span>
            <span className="mt-2 block text-sm leading-6 text-muted-foreground">Learn how customer details, HSN/SAC items, supported GST calculations, receipts and balances fit together.</span>
            <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">Explore GST invoicing <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" /></span>
          </Link>
        </div>
      </section>

      <CustomerTestimonials />

      <PricingComparison />

      <footer className="border-t">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-5 px-5 py-6 text-muted-foreground lg:flex-row lg:gap-6">
          <Link href="/" aria-label="VianEasy home" className="shrink-0 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Logo className="scale-90" />
          </Link>
          <LegalLinks className="justify-center gap-x-4 gap-y-3 [&_a]:text-xs" />
          <div className="flex flex-col items-center gap-1 text-center text-[11px] leading-5 lg:items-end lg:shrink-0 lg:whitespace-nowrap">
            <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 lg:justify-end">
              <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium text-foreground/80 underline-offset-4 hover:text-foreground hover:underline">
                {CONTACT_EMAIL}
              </a>
              <span aria-hidden="true">·</span>
              <a href={CONTACT_PHONE_HREF} className="font-medium text-foreground/80 underline-offset-4 hover:text-foreground hover:underline">
                {CONTACT_PHONE}
              </a>
            </div>
            <p className="m-0">VianEasy is operated by {OPERATOR}.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
