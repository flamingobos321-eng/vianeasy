import { Link } from "wouter";
import {
  ArrowRight,
  BarChart3,
  Building2,
  Check,
  FileMinus2,
  Landmark,
  Mail,
  PackageSearch,
  Phone,
  Printer,
  Receipt,
  ShieldCheck,
} from "lucide-react";
import { Logo } from "@/components/bits";
import ConversionFaq from "@/components/conversion-faq";
import GstQuickCalculator from "@/components/gst-quick-calculator";
import { LegalLinks } from "@/components/legal-layout";
import PricingComparison from "@/components/pricing-comparison";
import ProductShowcase from "@/components/product-showcase";
import {
  CONTACT_ADDRESS,
  CONTACT_EMAIL,
  CONTACT_PHONE,
  CONTACT_PHONE_HREF,
  OPERATOR,
  SUBSCRIPTION_SELLER,
} from "@/lib/legal-content";
import { trackMetaSignUpClick } from "@/lib/meta-pixel";

const base = import.meta.env.BASE_URL;

export default function Landing() {
  return (
    <div className="min-h-[100dvh] bg-white text-foreground">
      <header className="sticky top-0 z-30 border-b border-border/80 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-5 sm:py-4">
          <Link href="/" aria-label="VianEasy home" className="shrink-0">
            <Logo priority />
          </Link>
          <nav aria-label="Primary navigation" className="flex items-center gap-1.5 text-sm sm:gap-2.5">
            <Link
              href="/demo"
              className="hidden rounded-md px-3 py-2 font-medium text-foreground/85 transition-colors hover:bg-[hsl(203_75%_97%)] hover:text-primary sm:inline-flex"
              data-testid="link-demo-top"
            >
              Explore Live Demo
            </Link>
            <Link
              href="/sign-in"
              className="rounded-md px-3 py-2 font-medium text-foreground/85 transition-colors hover:bg-[hsl(203_75%_97%)] hover:text-primary"
              data-testid="link-sign-in"
            >
              Sign in
            </Link>
            <Link
              href="/sign-up"
              onClick={() => trackMetaSignUpClick("header")}
              className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3.5 py-2 font-semibold text-primary-foreground shadow-sm transition-transform hover:-translate-y-px sm:px-4"
              data-testid="link-sign-up"
            >
              Start Free
            </Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden bg-[linear-gradient(180deg,hsl(203_85%_97%)_0%,hsl(0_0%_100%)_68%)]">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-14 pt-8 sm:px-5 sm:pb-20 sm:pt-12 lg:grid-cols-[1.02fr_1.08fr] lg:gap-12 lg:pt-16">
            <div className="rise">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-white px-3 py-1 text-xs font-semibold text-primary shadow-2xs">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
                GST Billing for Indian Small Businesses
              </div>

              <h1 className="font-display text-4xl font-semibold leading-[1.05] tracking-tight text-foreground sm:text-5xl lg:text-6xl">
                GST Billing <span className="text-primary">Made Simple.</span>
              </h1>

              <p className="mt-4 max-w-xl text-base leading-7 text-muted-foreground sm:mt-5 sm:text-lg">
                Create professional GST invoices and quotations, manage customers and track payments — all in one simple billing app.
              </p>

              <div
                className="mt-6 rounded-xl border border-primary/20 bg-white p-4 shadow-[0_12px_30px_-20px_hsl(203_95%_33%/.32)] sm:p-5"
                data-testid="card-always-free"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[hsl(203_80%_94%)] px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-primary">
                    Always Free
                  </span>
                  <span className="text-xs font-semibold text-muted-foreground">₹0 forever · Start in 60 seconds</span>
                </div>
                <ul className="mt-3 grid gap-2 text-sm font-medium text-foreground sm:grid-cols-3">
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>10 invoices every month</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>10 quotations every month</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>No credit card required</span>
                  </li>
                </ul>
              </div>

              <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link
                  href="/sign-up"
                  onClick={() => trackMetaSignUpClick("hero")}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-6 py-3.5 text-base font-semibold text-primary-foreground shadow-[0_14px_30px_-12px_hsl(203_95%_33%/.65)] transition-transform hover:-translate-y-0.5 sm:w-auto"
                  data-testid="link-hero-signup"
                >
                  Start Free <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/demo"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-primary/25 bg-white px-5 py-3.5 text-base font-semibold text-foreground transition-colors hover:border-primary/50 hover:bg-[hsl(203_75%_97%)] sm:w-auto"
                  data-testid="link-hero-demo"
                >
                  Explore Live Demo
                </Link>
              </div>

              <p className="mt-3.5 text-xs text-muted-foreground">
                Includes a one-time 7-day Pro trial for new workspaces · No automatic charges.
              </p>
            </div>

            <Link
              href="/demo"
              className="group relative block rise"
              style={{ animationDelay: ".08s" }}
              data-testid="link-demo-preview"
            >
              <div
                className="absolute -inset-3 rounded-2xl bg-[linear-gradient(135deg,hsl(203_95%_33%/.18),hsl(203_85%_88%/.28))]"
                aria-hidden="true"
              />
              <div className="relative overflow-hidden rounded-xl border border-primary/20 bg-white shadow-[0_24px_60px_-28px_hsl(203_95%_33%/.32)] transition-transform duration-200 group-hover:-translate-y-1">
                <div className="flex items-center justify-between border-b border-border bg-[hsl(203_60%_98%)] px-4 py-2.5 text-xs">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="h-2.5 w-2.5 rounded-full bg-primary/30" />
                    <span className="h-2.5 w-2.5 rounded-full bg-primary/20" />
                    <span className="h-2.5 w-2.5 rounded-full bg-primary/15" />
                  </div>
                  <span className="font-medium text-foreground/80">VianEasy · Live Dashboard</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-primary">
                    Interactive demo <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </span>
                </div>
                <img
                  src={`${base}screenshots/dashboard.jpg`}
                  alt="VianEasy GST billing dashboard showing outstanding dues, overdue invoices, collected revenue and recent documents"
                  width={1280}
                  height={800}
                  fetchPriority="high"
                  className="block h-auto w-full bg-white"
                />
                <div className="flex items-center justify-between border-t border-border bg-white px-4 py-2.5 text-xs text-muted-foreground">
                  <span>Actual application screen · No sign-up needed to explore</span>
                  <span className="font-semibold text-primary group-hover:underline">Open demo</span>
                </div>
              </div>
            </Link>
          </div>
        </section>

        <ProductShowcase />

        <section className="mx-auto max-w-6xl px-5 py-14 sm:py-18" aria-labelledby="capabilities-heading">
          <div className="max-w-2xl">
            <p className="eyebrow mb-2 text-primary">Built for daily billing</p>
            <h2 id="capabilities-heading" className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              Everything you need from quotation to payment.
            </h2>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              [
                Receipt,
                "Every GST document type",
                "Tax Invoice, Bill of Supply or No GST based on business and customer GST treatment, with inclusive or exclusive tax rates.",
              ],
              [
                PackageSearch,
                "Saved products & HSN/SAC",
                "Store goods and services once with unit, default rate and intra/inter-state GST rates so invoices fill in seconds.",
              ],
              [
                FileMinus2,
                "Quotations & credit notes",
                "Convert approved quotations into GST invoices in one click, and issue GST credit notes (CN-xxxx) for returns or adjustments.",
              ],
              [
                Landmark,
                "Payment tracking & dues",
                "Record cash, UPI or bank payments. Part payments and credit notes update live outstanding balances automatically.",
              ],
              [
                BarChart3,
                "Monthly & GST reports",
                "Review monthly totals, CGST/SGST/IGST charged, HSN/SAC summary and export clean CSVs for your CA.",
              ],
              [
                Printer,
                "Print, PDF & WhatsApp",
                "Clean A4 templates with your logo, bank and UPI details, shareable document link, or ready-to-send WhatsApp text.",
              ],
            ].map(([Icon, title, body]) => {
              const IconComp = Icon as typeof Receipt;
              return (
                <div
                  key={title as string}
                  className="rounded-xl border border-border bg-white p-5 shadow-[0_8px_24px_-20px_hsl(203_95%_33%/.22)]"
                >
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[hsl(203_80%_95%)] text-primary">
                    <IconComp className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 font-display text-lg font-semibold text-foreground">{title as string}</h3>
                  <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{body as string}</p>
                </div>
              );
            })}
          </div>
        </section>

        <section
          className="border-y border-border bg-[hsl(203_65%_98%)]"
          aria-labelledby="trust-heading"
          data-testid="section-trust"
        >
          <div className="mx-auto max-w-6xl px-5 py-14 sm:py-18">
            <div className="max-w-2xl">
              <p className="eyebrow mb-2 text-primary">Transparent & trustworthy</p>
              <h2 id="trust-heading" className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
                Built and operated by {OPERATOR}
              </h2>
              <p className="mt-3 text-base leading-7 text-muted-foreground">
                No hidden recurring charges, no exaggerated claims, and direct support when you need help with your billing workspace.
              </p>
            </div>

            <div className="mt-8 grid gap-5 md:grid-cols-3">
              <div className="rounded-xl border border-border bg-white p-6 shadow-2xs">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[hsl(203_80%_95%)] text-primary">
                  <Building2 className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="mt-4 font-display text-lg font-semibold">Registered Indian company</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  VianEasy is developed and operated by <strong>{OPERATOR}</strong> in Pune, Maharashtra (GSTIN {SUBSCRIPTION_SELLER.gstin}).
                </p>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">{CONTACT_ADDRESS}</p>
              </div>

              <div className="rounded-xl border border-border bg-white p-6 shadow-2xs">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[hsl(203_80%_95%)] text-primary">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="mt-4 font-display text-lg font-semibold">Private workspace & data handling</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  Your business, customer and billing records stay private to your signed-in account. We never sell customer data, and you can print/save PDFs or export CSV reports anytime.
                </p>
                <Link href="/privacy-policy" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                  Read Privacy Policy <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="rounded-xl border border-border bg-white p-6 shadow-2xs">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[hsl(203_80%_95%)] text-primary">
                  <Mail className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="mt-4 font-display text-lg font-semibold">Direct human support</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  Questions about setting up your GST details, templates or account? Reach our team directly by email or phone.
                </p>
                <div className="mt-3 flex flex-col gap-1.5 text-sm font-medium">
                  <a href={`mailto:${CONTACT_EMAIL}`} className="inline-flex items-center gap-2 text-primary hover:underline">
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" /> {CONTACT_EMAIL}
                  </a>
                  <a href={CONTACT_PHONE_HREF} className="inline-flex items-center gap-2 text-primary hover:underline">
                    <Phone className="h-3.5 w-3.5" aria-hidden="true" /> {CONTACT_PHONE}
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        <PricingComparison />

        <GstQuickCalculator />

        <ConversionFaq />

        <section className="mx-auto max-w-6xl px-5 py-12" aria-labelledby="learn-billing-heading">
          <div className="grid gap-4 md:grid-cols-2">
            <Link
              href="/free-gst-billing-software"
              className="group rounded-xl border border-border bg-white p-5 transition-colors hover:border-primary/40 hover:bg-[hsl(203_75%_98%)]"
            >
              <span className="text-xs font-bold uppercase tracking-[0.12em] text-primary">Free plan guide</span>
              <span className="mt-2 block font-display text-xl font-semibold text-foreground">
                Free GST billing for small businesses
              </span>
              <span className="mt-1.5 block text-sm leading-6 text-muted-foreground">
                See how the 10-invoice and 10-quotation monthly allowance works and what stays available forever.
              </span>
              <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primary">
                View Free plan details <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </Link>
            <Link
              href="/gst-invoice-software"
              className="group rounded-xl border border-border bg-white p-5 transition-colors hover:border-primary/40 hover:bg-[hsl(203_75%_98%)]"
            >
              <span className="text-xs font-bold uppercase tracking-[0.12em] text-primary">Invoice workflow</span>
              <span className="mt-2 block font-display text-xl font-semibold text-foreground">
                GST invoice software for small businesses
              </span>
              <span className="mt-1.5 block text-sm leading-6 text-muted-foreground">
                Learn how HSN/SAC items, CGST/SGST & IGST calculations, receipts and customer balances fit together.
              </span>
              <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primary">
                Explore GST invoicing <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </Link>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-16 pt-2" aria-labelledby="final-cta-heading">
          <div className="rounded-2xl bg-[linear-gradient(135deg,hsl(206_88%_19%)_0%,hsl(203_95%_33%)_100%)] px-6 py-10 text-center text-white shadow-[0_24px_55px_-28px_hsl(203_95%_33%/.65)] sm:px-10 sm:py-12">
            <h2 id="final-cta-heading" className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              Create your first GST invoice in minutes.
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-white/85 sm:text-base">
              Always free for up to 10 invoices and 10 quotations every month — plus a 7-day Pro trial for new workspaces with no credit card required.
            </p>
            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href="/sign-up"
                onClick={() => trackMetaSignUpClick("bottom_banner")}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-white px-6 py-3.5 text-base font-semibold text-primary shadow-sm transition-transform hover:-translate-y-0.5 sm:w-auto"
                data-testid="button-bottom-start-free"
              >
                Start Free <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/demo"
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/35 bg-white/10 px-5 py-3.5 text-base font-semibold text-white transition-colors hover:bg-white/20 sm:w-auto"
              >
                Explore Live Demo
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-5 px-5 py-7 text-muted-foreground lg:flex-row lg:gap-6">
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
