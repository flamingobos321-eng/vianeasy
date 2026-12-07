import { Link } from "wouter";
import { ArrowRight, Check, Printer, Share2, Receipt, Landmark } from "lucide-react";
import { Logo } from "@/components/bits";
import { LegalLinks } from "@/components/legal-layout";
import { OPERATOR } from "@/lib/legal-content";
import CustomerTestimonials from "@/components/customer-testimonials";

export default function Landing() {
  return (
    <div className="paper-grain min-h-[100dvh] bg-background">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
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
          <p className="mt-6 max-w-xl text-lg text-muted-foreground">Issue a GST invoice in under a minute. CGST, SGST or IGST worked out from the customer's state. Every rupee received lands against the right bill, and the outstanding list keeps itself.</p>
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
        <div className="mx-auto grid max-w-6xl gap-px px-5 md:grid-cols-4">
          {[
            [Receipt, "One flow, every GST type", "Same-state, interstate or no GST. Inclusive or exclusive rates. Quotes too."],
            [Landmark, "Payments that reconcile", "Cash, UPI, bank, other. Part payments roll into a live balance per customer."],
            [Share2, "Share on your terms", "Copy a public link or open WhatsApp with the message ready. You press send."],
            [Printer, "Print-ready sheets", "Clean A4 layout. Use your browser's print or Save as PDF."],
          ].map(([Icon, t, b], i) => {
            const I = Icon as typeof Receipt;
            return (
              <div key={i} className="py-8 md:px-6">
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
          <p className="mt-4 text-muted-foreground">Send a quote, convert it to an invoice with taxes intact, record what comes in, and watch the debtor list shrink.</p>
        </div>
        <ol className="space-y-4">
          {["Set up your business with GSTIN, state and UPI ID", "Add customers once, with their state for place of supply", "Raise a quotation or invoice; taxes are computed for you", "Record payments as they arrive; overdue bills surface on their own", "Export the month's register as CSV for your CA"].map((s, i) => (
            <li key={s} className="flex gap-4 border-b pb-4">
              <span className="num text-sm text-accent">0{i + 1}</span><span>{s}</span>
            </li>
          ))}
        </ol>
      </section>

      <CustomerTestimonials />

      <section className="mx-auto max-w-6xl px-5 pb-20">
        <div className="grid gap-6 rounded-xl border bg-card p-8 md:grid-cols-2 md:p-12">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">Pricing</div>
            <h2 className="mt-2 font-display text-3xl font-semibold">Free, honestly.</h2>
            <p className="mt-3 text-muted-foreground">The Free plan covers 10 invoices and 10 quotations a month. A paid plan is planned, but payments are not connected yet, so there is nothing to buy today.</p>
          </div>
          <ul className="space-y-2 self-center text-sm">
            {["Unlimited customers", "CGST / SGST / IGST and no-GST bills", "Payment history and statements", "Monthly report with CSV export", "Public share links for every document"].map((x) => (
              <li key={x} className="flex items-center gap-2"><Check className="h-4 w-4 text-accent" />{x}</li>
            ))}
          </ul>
        </div>
      </section>

      <footer className="border-t">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-5 px-5 py-6 text-muted-foreground lg:flex-row lg:gap-6">
          <Link href="/" aria-label="VianEasy home" className="shrink-0 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Logo className="scale-90" />
          </Link>
          <LegalLinks className="justify-center gap-x-4 gap-y-3 [&_a]:text-xs" />
          <p className="m-0 text-center text-[11px] leading-5 lg:shrink-0 lg:whitespace-nowrap">
            VianEasy is operated by {OPERATOR}.
          </p>
        </div>
      </footer>
    </div>
  );
}
