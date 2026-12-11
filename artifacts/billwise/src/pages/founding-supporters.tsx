import { Link } from "wouter";
import { Award } from "lucide-react";
import { useGetPublicFoundingSupporters } from "@workspace/api-client-react";
import { ErrorState, LoadingRows, Logo } from "@/components/bits";
import { LegalLinks } from "@/components/legal-layout";
import { errMsg } from "@/lib/format";

export default function FoundingSupportersPage() {
  const query = useGetPublicFoundingSupporters({
    query: {
      staleTime: 60_000,
    },
  });

  const supporters = query.data?.supporters ?? [];

  return (
    <div className="flex min-h-[100dvh] flex-col bg-background text-foreground">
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

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-8 sm:py-12 lg:py-16">
        <section
          aria-labelledby="founding-supporters-title"
          className="mx-auto max-w-4xl overflow-hidden rounded-xl border border-border bg-card shadow-[0_2px_12px_-8px_hsl(213_40%_20%_/_0.18)]"
        >
          <header className="border-b border-border bg-[hsl(203_55%_97%)] px-6 py-8 sm:px-10 sm:py-10">
            <p className="eyebrow mb-3">VianEasy · Founding Supporters</p>
            <h1
              id="founding-supporters-title"
              data-testid="heading-founding-supporters"
              className="font-display text-3xl font-semibold leading-tight tracking-tight text-foreground sm:text-[2.5rem]"
            >
              Founding Supporters
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-7 text-muted-foreground sm:text-[17px]">
              Businesses that supported VianEasy early as Founding Members and chose to have their business name listed publicly.
            </p>
          </header>

          <div className="px-6 py-8 sm:px-10 sm:py-10">
            {query.isLoading ? (
              <LoadingRows rows={4} />
            ) : query.isError ? (
              <ErrorState message={errMsg(query.error)} onRetry={() => query.refetch()} />
            ) : supporters.length === 0 ? (
              <div
                className="rounded-lg border border-dashed border-border bg-muted/30 px-6 py-10 text-center"
                data-testid="empty-founding-supporters"
              >
                <span className="mx-auto grid h-10 w-10 place-items-center rounded-lg bg-[hsl(203_55%_95%)] text-primary">
                  <Award className="h-5 w-5" aria-hidden="true" />
                </span>
                <p className="mt-4 text-base font-medium text-foreground">
                  No businesses have opted in to public listing yet.
                </p>
                <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-muted-foreground">
                  Public supporter recognition is optional and stays off by default. Founding Members can opt in or opt out at any time from Business Settings.
                </p>
              </div>
            ) : (
              <ul
                className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
                data-testid="list-founding-supporters"
              >
                {supporters.map((supporter, index) => (
                  <li
                    key={`${supporter.businessName}-${index}`}
                    data-testid="item-founding-supporter"
                    className="flex items-center gap-3 rounded-lg border border-border/90 bg-background px-4 py-3.5"
                  >
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-[hsl(203_55%_95%)] text-primary">
                      <Award className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 truncate text-sm font-medium text-foreground" title={supporter.businessName}>
                      {supporter.businessName}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <aside className="mt-8 border-t border-border pt-6 text-xs leading-6 text-muted-foreground">
              Only verified Founding Members who explicitly turn on public supporter recognition in Business Settings appear on this page. Disabling that setting removes the business name immediately.
            </aside>
          </div>
        </section>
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
