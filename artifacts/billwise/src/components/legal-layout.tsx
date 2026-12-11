import type { ReactNode } from "react";
import { Link } from "wouter";
import { Logo } from "@/components/bits";
import { cn } from "@/lib/utils";

type LegalLink = {
  href: string;
  label: string;
};

const legalLinks: LegalLink[] = [
  { href: "/about", label: "About" },
  { href: "/founding-supporters", label: "Founding Supporters" },
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/terms-of-service", label: "Terms of Service" },
  { href: "/cancellation-refund-policy", label: "Cancellation & Refund Policy" },
  { href: "/contact", label: "Contact" },
];

export function LegalLinks({ className }: { className?: string }) {
  return (
    <nav aria-label="Legal and support pages" className={cn("flex flex-wrap items-center gap-x-5 gap-y-2", className)}>
      {legalLinks.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          data-testid={`link-${href.slice(1)}`}
          className="rounded-sm text-sm text-muted-foreground transition-colors duration-150 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

export function LegalLayout({
  title,
  introduction,
  children,
  date,
  eyebrow = "VianEasy · Legal information",
}: {
  title: string;
  introduction: string;
  children: ReactNode;
  date: string;
  eyebrow?: string;
}) {
  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <header className="border-b border-border/80 bg-card">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-5 px-5 py-4 sm:px-8">
          <Link
            href="/"
            aria-label="VianEasy home"
            data-testid="link-home-logo"
            className="shrink-0 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-card"
          >
            <Logo />
          </Link>
          <Link
            href="/"
            data-testid="link-return-home"
            className="inline-flex min-h-10 items-center rounded-md border border-border bg-background px-3.5 text-sm font-medium text-foreground transition-colors duration-150 hover:border-primary/35 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            Return to VianEasy
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-8 sm:py-12 lg:py-16">
        <article
          aria-labelledby="legal-page-title"
          className="mx-auto max-w-3xl overflow-hidden rounded-xl border border-border bg-card shadow-[0_2px_12px_-8px_hsl(213_40%_20%_/_0.18)]"
        >
          <header className="border-b border-border bg-[hsl(203_55%_97%)] px-6 py-8 sm:px-10 sm:py-10">
            <p className="eyebrow mb-3">{eyebrow}</p>
            <h1 id="legal-page-title" data-testid="heading-legal-title" className="font-display text-3xl font-semibold leading-tight tracking-tight text-foreground sm:text-[2.5rem]">
              {title}
            </h1>
            <p data-testid="text-legal-introduction" className="mt-4 max-w-2xl text-base leading-7 text-muted-foreground sm:text-[17px]">
              {introduction}
            </p>
            <dl className="mt-7 flex flex-wrap gap-x-8 gap-y-3 border-t border-border/80 pt-5 text-sm">
              <div>
                <dt className="text-xs font-medium uppercase tracking-[0.08em] text-muted-foreground">Effective</dt>
                <dd data-testid="text-effective-date" className="mt-1 font-medium text-foreground">{date}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-[0.08em] text-muted-foreground">Last updated</dt>
                <dd data-testid="text-last-updated-date" className="mt-1 font-medium text-foreground">{date}</dd>
              </div>
            </dl>
          </header>

          <div className="px-6 py-7 sm:px-10 sm:py-10">
            <div className="prose prose-slate max-w-none text-[15px] leading-7 prose-headings:font-display prose-headings:font-semibold prose-headings:tracking-tight prose-headings:text-foreground prose-h2:mt-9 prose-h2:border-b prose-h2:border-border prose-h2:pb-2 prose-h2:text-xl prose-h3:mt-6 prose-h3:text-base prose-p:text-muted-foreground prose-li:text-muted-foreground prose-strong:text-foreground prose-a:font-medium prose-a:text-primary prose-a:underline-offset-4 hover:prose-a:text-primary/80 prose-hr:border-border">
              {children}
            </div>

            <aside className="mt-10 border-t border-border pt-6">
              <p className="text-xs font-medium uppercase tracking-[0.08em] text-muted-foreground">Operated by</p>
              <p className="mt-1 text-sm font-semibold text-foreground">VIAN TECHNOVATIONS LLP</p>
            </aside>
          </div>
        </article>
      </main>

      <footer className="border-t border-border/80 bg-card/70">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-5 py-6 sm:px-8 md:flex-row md:items-center md:justify-between">
          <p className="text-xs leading-5 text-muted-foreground">
            © {new Date().getFullYear()} VIAN TECHNOVATIONS LLP
          </p>
          <LegalLinks />
        </div>
      </footer>
    </div>
  );
}
