import { Link } from "wouter";
import { Logo } from "@/components/bits";
import { ArrowLeft, Home } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-5 py-12">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 text-center shadow-sm">
        <div className="flex justify-center">
          <Logo />
        </div>
        <p className="mt-6 text-xs font-bold uppercase tracking-[0.16em] text-primary">
          Page not found
        </p>
        <h1 className="mt-2 font-display text-2xl font-semibold text-foreground">
          We couldn’t find that page
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          The link may be outdated or the page may have moved. Head back to VianEasy to continue.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Link
            href="/"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
            data-testid="link-404-home"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            Go to homepage
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-background px-4 text-sm font-semibold text-foreground transition-colors hover:bg-secondary"
            data-testid="link-404-dashboard"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Open dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
