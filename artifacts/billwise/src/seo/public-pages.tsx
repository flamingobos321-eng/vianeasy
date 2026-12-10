import { Link } from "wouter";
import { ArrowRight, Check, CircleHelp } from "lucide-react";
import { Logo } from "@/components/bits";
import { LegalLinks } from "@/components/legal-layout";
import { OPERATOR } from "@/lib/legal-content";

export type PublicSeoPageData = {
  path: string;
  title: string;
  description: string;
  eyebrow: string;
  heading: string;
  introduction: string;
  sections: {
    heading: string;
    body: string;
    points: string[];
  }[];
  faqs: {
    question: string;
    answer: string;
  }[];
};

export const publicSeoPages: PublicSeoPageData[] = [
  {
    path: "/free-gst-billing-software",
    title: "Free GST Billing Plan for Small Businesses | VianEasy",
    description:
      "Use VianEasy's free GST billing plan for up to 10 invoices and 10 quotations per business each calendar month, with payment tracking and saved records.",
    eyebrow: "A practical place to start",
    heading: "Free GST billing software for everyday business",
    introduction:
      "Create and keep track of routine business bills without starting with a spreadsheet. VianEasy's Free plan includes a clear monthly allowance and the core records a small business needs to follow its invoices.",
    sections: [
      {
        heading: "What the Free plan includes",
        body:
          "The allowance is counted separately for invoices and quotations, for each business workspace. It refreshes at the start of each calendar month.",
        points: [
          "Up to 10 invoices per business per calendar month",
          "Up to 10 quotations per business per calendar month",
          "Save customers and frequently billed products or services",
          "Record payments and see outstanding customer balances",
          "Print or save documents as PDF and review monthly reports",
        ],
      },
      {
        heading: "Know how the monthly limit works",
        body:
          "The Free plan is limited rather than unlimited. Issued and cancelled documents count toward the monthly allowance. Existing business records remain available if a trial ends or a plan changes; reaching a limit does not remove earlier records.",
        points: [
          "Invoices and quotations have separate counters",
          "Unused documents do not roll over to another month",
          "A new business workspace may receive one seven-day Pro trial",
          "After the trial, the workspace uses Free unless paid Pro is active",
        ],
      },
      {
        heading: "Use a billing workflow, not just a bill maker",
        body:
          "VianEasy keeps related tasks together: add customers and saved items once, prepare invoices and quotations, record receipts, and check balances and reports as work progresses.",
        points: [
          "Choose tax treatment based on business and customer details",
          "Keep payment entries linked to their invoices",
          "Review monthly and GST report summaries for your own records or CA",
        ],
      },
    ],
    faqs: [
      {
        question: "Is the Free plan unlimited?",
        answer:
          "No. It allows up to 10 invoices and 10 quotations per business per calendar month. The two document types have separate limits.",
      },
      {
        question: "Do I need a card to start using Free?",
        answer:
          "No card is required to start a Free workspace. Any trial or paid-plan checkout status is shown in the Plans section of your account.",
      },
      {
        question: "Will my documents disappear when a trial ends?",
        answer:
          "No. Existing records stay available. Free limits apply to creating new documents and do not delete or reset existing records.",
      },
      {
        question: "Does VianEasy file GST returns for me?",
        answer:
          "No. VianEasy provides billing and review reports; it does not file GST returns on your behalf.",
      },
    ],
  },
  {
    path: "/gst-invoice-software",
    title: "GST Invoice Software for Small Businesses | VianEasy",
    description:
      "Create GST invoices with saved customers, HSN or SAC details, and CGST/SGST or IGST calculations. Track payments, balances and reports with VianEasy today.",
    eyebrow: "Create, track and review",
    heading: "GST invoice software for small businesses",
    introduction:
      "Prepare business invoices with customer, item and tax details in one workflow. VianEasy helps small businesses create GST documents, record payments and keep the remaining balance visible.",
    sections: [
      {
        heading: "Prepare invoices with the details you use",
        body:
          "Set up your business and customers, then reuse saved products or services as you create invoices. Each issued document keeps its own saved details for later reference.",
        points: [
          "Add item descriptions, quantities, units and HSN or SAC codes",
          "Use saved product rates and tax preferences as starting values",
          "Apply supported discounts and additional charge lines",
          "Include customer and business details in a print-ready document",
        ],
      },
      {
        heading: "See the applicable GST calculation",
        body:
          "VianEasy calculates supported tax components from the document's tax treatment and place of supply. Review the figures before issuing the invoice.",
        points: [
          "For supported intra-state supplies, show CGST and SGST",
          "For supported inter-state supplies, show IGST",
          "Choose supported inclusive or exclusive pricing treatment",
          "Create a Bill of Supply or No GST document when applicable to the business and customer",
        ],
      },
      {
        heading: "Keep payment and customer balances connected",
        body:
          "After issuing an invoice, record receipts against it. VianEasy updates the remaining balance and brings payment activity into customer statements and monthly summaries.",
        points: [
          "Record full or partial payments with date and payment mode",
          "Review unpaid and overdue amounts in collections",
          "Issue a credit note for supported invoice adjustments",
          "Print or save documents as PDF and export available reports as CSV",
        ],
      },
    ],
    faqs: [
      {
        question: "Can I create an invoice with GST included in the price?",
        answer:
          "Yes. The invoice workflow supports inclusive and exclusive tax treatment where applicable. Review the displayed tax breakdown and total before issuing.",
      },
      {
        question: "Does VianEasy submit invoices or GST returns to the government?",
        answer:
          "No. VianEasy creates and stores billing documents and provides review reports. It does not submit GST returns, register invoices through the IRP, or generate e-way bills.",
      },
      {
        question: "Can an unregistered business create a GST tax invoice?",
        answer:
          "The document options depend on the business GST registration and the customer's tax treatment. An unregistered business cannot issue a GST tax invoice through VianEasy; use the applicable Bill of Supply or No GST document options.",
      },
      {
        question: "Can I try the invoice workflow before signing up?",
        answer:
          "Yes. The read-only demo uses fictional sample data so you can explore the workflow without changing a real business workspace.",
      },
    ],
  },
];

export function PublicSeoPage({ page }: { page: PublicSeoPageData }) {
  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <header className="border-b border-border/80 bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
          <Link href="/" aria-label="VianEasy home">
            <Logo />
          </Link>
          <nav aria-label="Main navigation" className="flex items-center gap-2 text-sm">
            <Link href="/demo" className="hidden rounded-md px-3 py-2 text-muted-foreground hover:bg-secondary hover:text-foreground sm:inline-flex">
              Live demo
            </Link>
            <Link href="/sign-in" className="rounded-md px-3 py-2 hover:bg-secondary">
              Sign in
            </Link>
            <Link href="/sign-up" className="rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground hover:opacity-90">
              Start free
            </Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="border-b border-border/80 bg-[linear-gradient(135deg,hsl(203_65%_97%),hsl(0_0%_100%)_55%,hsl(190_55%_95%))]">
          <div className="mx-auto max-w-6xl px-5 py-14 sm:py-20 lg:py-24">
            <p className="inline-flex items-center gap-2 rounded-full border border-primary/15 bg-card/90 px-3 py-1 text-xs font-semibold text-primary">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
              {page.eyebrow}
            </p>
            <h1 className="mt-5 max-w-4xl font-display text-4xl font-semibold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
              {page.heading}
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg">
              {page.introduction}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/sign-up" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-5 font-semibold text-primary-foreground transition-opacity hover:opacity-90">
                Start free <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link href="/demo" className="inline-flex min-h-11 items-center rounded-lg border border-border bg-card px-5 font-semibold hover:bg-secondary">
                Explore the read-only demo
              </Link>
            </div>
          </div>
        </section>

        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-12 sm:py-16 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-16">
          <div className="space-y-12">
            {page.sections.map((section, index) => (
              <section key={section.heading} aria-labelledby={`seo-section-${index}`}>
                <h2 id={`seo-section-${index}`} className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                  {section.heading}
                </h2>
                <p className="mt-3 max-w-3xl leading-7 text-muted-foreground">{section.body}</p>
                <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                  {section.points.map((point) => (
                    <li key={point} className="flex items-start gap-3 rounded-xl border border-border/80 bg-card p-4 text-sm leading-6">
                      <Check className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}

            <section aria-labelledby="seo-faq-heading" className="border-t border-border pt-10">
              <div className="flex items-center gap-2 text-primary">
                <CircleHelp className="h-5 w-5" aria-hidden="true" />
                <p className="text-xs font-bold uppercase tracking-[0.14em]">Frequently asked questions</p>
              </div>
              <h2 id="seo-faq-heading" className="mt-2 font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                Before you get started
              </h2>
              <div className="mt-6 divide-y divide-border border-y border-border">
                {page.faqs.map((faq) => (
                  <article key={faq.question} className="py-5">
                    <h3 className="font-semibold">{faq.question}</h3>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">{faq.answer}</p>
                  </article>
                ))}
              </div>
            </section>
          </div>

          <aside className="space-y-4 lg:sticky lg:top-8 lg:self-start">
            <div className="rounded-2xl border border-primary/15 bg-[hsl(203_70%_97%)] p-5">
              <p className="text-xs font-bold uppercase tracking-[0.13em] text-primary">Explore VianEasy</p>
              <h2 className="mt-2 font-display text-xl font-semibold">See how the workflow fits together</h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Browse fictional sample invoices, quotations, customer records and reports in the read-only demo.
              </p>
              <Link href="/demo" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
                Open the demo <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
            <nav aria-label="Related VianEasy pages" className="rounded-2xl border border-border bg-card p-5">
              <h2 className="text-sm font-semibold">Related pages</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {publicSeoPages.filter((item) => item.path !== page.path).map((item) => (
                  <li key={item.path}>
                    <Link href={item.path} className="text-primary underline-offset-4 hover:underline">
                      {item.heading}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link href="/#pricing-title" className="text-primary underline-offset-4 hover:underline">
                    Plans and pricing
                  </Link>
                </li>
              </ul>
            </nav>
          </aside>
        </div>
      </main>

      <footer className="border-t border-border/80 bg-card">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-6 sm:flex-row">
          <Link href="/" aria-label="VianEasy home" className="shrink-0">
            <Logo className="scale-90" />
          </Link>
          <LegalLinks className="justify-center gap-x-4 [&_a]:text-xs" />
          <p className="text-center text-[11px] text-muted-foreground sm:text-right">
            VianEasy is operated by {OPERATOR}.
          </p>
        </div>
      </footer>
    </div>
  );
}
