import { useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useClerk, useUser } from "@clerk/react";
import { useGetAdminAccess } from "@workspace/api-client-react";
import { LayoutGrid, FileText, FileSignature, FileClock, Users, HandCoins, BarChart3, Settings, Gem, LogOut, Plus, Eye, PackageSearch, ShieldCheck, Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { basePath } from "@/lib/format";
import { Logo } from "@/components/bits";
import { LegalLinks } from "@/components/legal-layout";
import { OPERATOR } from "@/lib/legal-content";

export const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutGrid },
  { href: "/invoices", label: "Invoices", icon: FileText },
  { href: "/drafts", label: "Drafts", icon: FileClock },
  { href: "/quotations", label: "Quotations", icon: FileSignature },
  { href: "/products", label: "Products", icon: PackageSearch },
  { href: "/customers", label: "Customers", icon: Users },
  { href: "/collections", label: "Collections", icon: HandCoins },
  { href: "/reports", label: "Reports", icon: BarChart3 },
];
export const NAV2 = [
  { href: "/settings", label: "Business", icon: Settings },
  { href: "/plans", label: "Plan & usage", icon: Gem },
];
const ADMIN_NAV = { href: "/admin/subscriptions", label: "Admin", icon: ShieldCheck };
type NavItem = (typeof NAV)[number];

export type DemoShellConfig = {
  items: NavItem[];
  active: string;
  onSelect: (href: string) => void;
  banner: ReactNode;
};

/** Pure presentational shell. Real app passes router state; demo passes `demo` config (no routing, no auth). */
export function ShellFrame({ businessName, children, isActive, email, initials, onSignOut, demo, isAdmin }: {
  businessName: string; children: ReactNode; isActive?: (h: string) => boolean; email?: string; initials?: string; onSignOut?: () => void; demo?: DemoShellConfig; isAdmin?: boolean;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const active = (h: string) => (demo ? demo.active === h : !!isActive?.(h));
  const cls = (on: boolean) => cn("group relative flex w-full items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] font-medium transition-colors",
    on ? "bg-[hsl(203_80%_96%)] text-[hsl(206_88%_19%)]" : "text-foreground/65 hover:bg-muted hover:text-foreground");
  const inner = (n: NavItem, on: boolean) => (
    <>
      {on && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r bg-primary" />}
      <n.icon className={cn("h-[17px] w-[17px] shrink-0", on ? "text-primary" : "text-foreground/45 group-hover:text-foreground/70")} />
      {n.label}
    </>
  );
  const item = (n: NavItem) => {
    const tid = `link-nav-${n.label.toLowerCase().replace(/\W+/g, "-")}`;
    return demo
      ? <button key={n.href} type="button" onClick={() => demo.onSelect(n.href)} data-testid={`tab-demo-${n.label.toLowerCase()}`} className={cls(active(n.href))}>{inner(n, active(n.href))}</button>
      : <Link key={n.href} href={n.href} data-testid={tid} className={cls(active(n.href))}>{inner(n, active(n.href))}</Link>;
  };
  const primaryNav = demo ? demo.items : NAV;
  const accountNav = isAdmin ? [...NAV2, ADMIN_NAV] : NAV2;
  const moreNav = [...NAV.filter((n) => !["/dashboard", "/invoices", "/customers"].includes(n.href)), ...accountNav];
  const moreActive = moreNav.some((n) => active(n.href));
  const newBtn = "flex items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground shadow-[0_1px_2px_hsl(206_88%_19%/.25)] transition-all hover:brightness-110 active:scale-[.98]";

  return (
    <div className="min-h-[100dvh] w-full overflow-x-clip bg-background md:grid md:grid-cols-[244px_1fr]">
      <aside className="no-print sticky top-0 hidden h-[100dvh] flex-col border-r bg-sidebar md:flex">
        <div className="px-5 pb-5 pt-5">{demo ? <Link href="/"><Logo /></Link> : <Link href="/dashboard"><Logo /></Link>}</div>
        <div className="mx-3 mb-4 flex items-center gap-3 rounded-xl border bg-muted/60 px-3 py-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[hsl(206_88%_19%)] text-xs font-bold text-white">{businessName.slice(0, 1).toUpperCase()}</span>
          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold" data-testid="text-business-name">{businessName}</div>
            <div className="text-[11px] text-muted-foreground">{demo ? "Fictional demo data" : "Workspace"}</div>
          </div>
        </div>
        <div className="px-3 pb-4">
          {demo
            ? <button type="button" disabled className={cn(newBtn, "w-full cursor-not-allowed opacity-50")} title="Read-only demo"><Plus className="h-4 w-4" /> New invoice</button>
            : <Link href="/documents/new?kind=invoice" data-testid="link-new-invoice" className={newBtn}><Plus className="h-4 w-4" /> New invoice</Link>}
        </div>
        <div className="px-6 pb-1.5 text-[11px] font-medium text-muted-foreground">Workspace</div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3">
          {primaryNav.map(item)}
          {!demo && <>
            <div className="px-3 pb-1.5 pt-5 text-[11px] font-medium text-muted-foreground">Account</div>
            {accountNav.map(item)}
          </>}
        </nav>
        <div className="m-3 flex items-center gap-3 rounded-xl border px-3 py-2.5">
          {demo ? (
            <><Eye className="h-4 w-4 text-primary" /><span className="flex-1 text-xs text-muted-foreground">Read-only preview</span></>
          ) : (
            <>
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[hsl(191_86%_73%/.35)] text-xs font-semibold text-[hsl(206_88%_19%)]">{initials}</span>
              <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{email}</span>
              <button data-testid="button-logout" title="Sign out" onClick={onSignOut} className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                <LogOut className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </aside>

      <div className="min-w-0 flex flex-col">
        {demo?.banner}
        <header className="no-print sticky top-0 z-30 border-b bg-card/95 backdrop-blur-md md:hidden">
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              {demo ? <Link href="/" className="shrink-0"><Logo className="scale-[0.88] origin-left" /></Link> : <Link href="/dashboard" className="shrink-0"><Logo className="scale-[0.88] origin-left" /></Link>}
              <span className="hidden min-w-0 truncate rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground min-[390px]:inline-block max-w-[110px]">
                {businessName}
              </span>
            </div>
            {!demo && (
              <div className="flex shrink-0 items-center gap-1.5">
                <Link href="/documents/new?kind=invoice" className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow-xs active:scale-[.97]">
                  <Plus className="h-3.5 w-3.5" />Invoice
                </Link>
              </div>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1200px] flex-1 px-3.5 py-4 pb-6 md:px-8 md:py-9 print:max-w-none print:p-0">{children}</main>

        <footer className="no-print mx-auto w-full max-w-[1200px] border-t px-4 py-5 pb-24 text-xs text-muted-foreground md:px-8 md:pb-6">
          <LegalLinks />
          <p className="mt-3">VianEasy is operated by {OPERATOR}.</p>
        </footer>

        {/* Mobile bottom navigation bar */}
        <nav
          aria-label="Mobile navigation"
          className="no-print fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 backdrop-blur-md pb-safe shadow-[0_-6px_24px_-12px_hsl(213_40%_20%/0.15)] md:hidden"
        >
          {demo ? (
            <div className="grid h-16 grid-cols-5 items-center px-1">
              {demo.items.map((n) => {
                const on = active(n.href);
                const shortLabel = n.label === "Documents" ? "Docs" : n.label === "Dashboard" ? "Home" : n.label;
                return (
                  <button
                    key={n.href}
                    type="button"
                    onClick={() => demo.onSelect(n.href)}
                    data-testid={`mobile-tab-demo-${n.label.toLowerCase()}`}
                    className={cn(
                      "flex flex-col items-center justify-center gap-1 rounded-lg py-1.5 text-[10.5px] font-medium transition-colors active:scale-95",
                      on ? "text-primary font-semibold" : "text-muted-foreground",
                    )}
                  >
                    <n.icon className={cn("h-5 w-5", on && "stroke-[2.25]")} />
                    <span className="truncate max-w-[64px]">{shortLabel}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid h-16 grid-cols-5 items-center px-1">
              <Link
                href="/dashboard"
                className={cn(
                  "flex flex-col items-center justify-center gap-1 rounded-lg py-1.5 text-[10.5px] font-medium transition-colors active:scale-95",
                  active("/dashboard") ? "text-primary font-semibold" : "text-muted-foreground",
                )}
              >
                <LayoutGrid className={cn("h-5 w-5", active("/dashboard") && "stroke-[2.25]")} />
                <span>Home</span>
              </Link>
              <Link
                href="/invoices"
                className={cn(
                  "flex flex-col items-center justify-center gap-1 rounded-lg py-1.5 text-[10.5px] font-medium transition-colors active:scale-95",
                  active("/invoices") ? "text-primary font-semibold" : "text-muted-foreground",
                )}
              >
                <FileText className={cn("h-5 w-5", active("/invoices") && "stroke-[2.25]")} />
                <span>Invoices</span>
              </Link>
              <Link
                href="/documents/new?kind=invoice"
                aria-label="New invoice"
                className="flex flex-col items-center justify-center active:scale-95"
              >
                <span className="grid h-11 w-11 place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_4px_12px_-2px_hsl(203_95%_33%/0.45)]">
                  <Plus className="h-5 w-5 stroke-[2.5]" />
                </span>
              </Link>
              <Link
                href="/customers"
                className={cn(
                  "flex flex-col items-center justify-center gap-1 rounded-lg py-1.5 text-[10.5px] font-medium transition-colors active:scale-95",
                  active("/customers") ? "text-primary font-semibold" : "text-muted-foreground",
                )}
              >
                <Users className={cn("h-5 w-5", active("/customers") && "stroke-[2.25]")} />
                <span>Customers</span>
              </Link>
              <button
                type="button"
                onClick={() => setMoreOpen(true)}
                aria-expanded={moreOpen}
                aria-label="More navigation"
                data-testid="button-mobile-more"
                className={cn(
                  "flex flex-col items-center justify-center gap-1 rounded-lg py-1.5 text-[10.5px] font-medium transition-colors active:scale-95",
                  moreOpen || moreActive ? "text-primary font-semibold" : "text-muted-foreground",
                )}
              >
                <Menu className={cn("h-5 w-5", (moreOpen || moreActive) && "stroke-[2.25]")} />
                <span>More</span>
              </button>
            </div>
          )}
        </nav>

        {/* Mobile "More" bottom sheet drawer */}
        {!demo && moreOpen && (
          <div className="no-print fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="More menu">
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => setMoreOpen(false)}
              className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
            />
            <div className="fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-2xl border-t bg-card px-4 pt-3 pb-6 shadow-2xl pb-safe animate-in slide-in-from-bottom duration-200">
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-border" />
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[hsl(206_88%_19%)] text-xs font-bold text-white">
                    {businessName.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">{businessName}</div>
                    <div className="truncate text-xs text-muted-foreground">{email || "Workspace"}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMoreOpen(false)}
                  aria-label="Close menu"
                  className="rounded-full p-2 text-muted-foreground hover:bg-muted"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {moreNav.map((n) => {
                  const on = active(n.href);
                  return (
                    <Link
                      key={n.href}
                      href={n.href}
                      onClick={() => setMoreOpen(false)}
                      className={cn(
                        "flex items-center gap-3 rounded-xl border p-3.5 text-sm font-medium transition-colors active:scale-[.98]",
                        on
                          ? "border-primary/40 bg-[hsl(203_80%_96%)] text-[hsl(206_88%_19%)]"
                          : "border-border bg-background/60 text-foreground hover:bg-muted",
                      )}
                    >
                      <n.icon className={cn("h-5 w-5 shrink-0", on ? "text-primary" : "text-muted-foreground")} />
                      <span className="truncate">{n.label}</span>
                    </Link>
                  );
                })}
              </div>
              <div className="mt-4 border-t pt-3">
                <button
                  type="button"
                  onClick={() => { setMoreOpen(false); onSignOut?.(); }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-destructive/25 bg-destructive/5 py-3 text-sm font-medium text-destructive active:scale-[.99]"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function AppShell({ businessName, children }: { businessName: string; children: ReactNode }) {
  const [loc] = useLocation();
  const { signOut } = useClerk();
  const { user } = useUser();
  const adminAccess = useGetAdminAccess({ query: { staleTime: 60_000, retry: false } });
  const initials = (user?.firstName?.[0] ?? user?.primaryEmailAddress?.emailAddress?.[0] ?? "B").toUpperCase();
  return (
    <ShellFrame businessName={businessName} isActive={(h) => loc === h || loc.startsWith(h + "/")}
      email={user?.primaryEmailAddress?.emailAddress} initials={initials}
      isAdmin={!!adminAccess.data?.isAdmin}
      onSignOut={() => signOut({ redirectUrl: basePath || "/" })}>
      {children}
    </ShellFrame>
  );
}
