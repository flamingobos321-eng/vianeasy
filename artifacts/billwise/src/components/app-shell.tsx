import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useClerk, useUser } from "@clerk/react";
import { useGetAdminAccess } from "@workspace/api-client-react";
import { LayoutGrid, FileText, FileSignature, Users, HandCoins, BarChart3, Settings, Gem, LogOut, Plus, Eye, PackageSearch, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { basePath } from "@/lib/format";
import { Logo } from "@/components/bits";
import { LegalLinks } from "@/components/legal-layout";
import { OPERATOR } from "@/lib/legal-content";

export const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutGrid },
  { href: "/invoices", label: "Invoices", icon: FileText },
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
  const mobileNav = demo ? demo.items : [...NAV, ...accountNav];
  const newBtn = "flex items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground shadow-[0_1px_2px_hsl(206_88%_19%/.25)] transition-all hover:brightness-110 active:scale-[.98]";

  return (
    <div className="min-h-[100dvh] bg-background md:grid md:grid-cols-[244px_1fr]">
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

      <div className="min-w-0">
        {demo?.banner}
        <header className="no-print sticky top-0 z-30 border-b bg-card/90 backdrop-blur md:hidden">
          <div className="flex items-center justify-between gap-2 px-4 py-3">
            {demo ? <Link href="/"><Logo /></Link> : <Link href="/dashboard"><Logo /></Link>}
            {!demo && (
              <div className="flex items-center gap-1">
                <Link href="/documents/new?kind=invoice" className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"><Plus className="h-3.5 w-3.5" />New</Link>
                <button title="Sign out" onClick={onSignOut} className="rounded-md p-2 text-muted-foreground hover:bg-muted"><LogOut className="h-4 w-4" /></button>
              </div>
            )}
          </div>
          <nav className="no-scrollbar flex gap-1 overflow-x-auto px-3 pb-2.5">
            {mobileNav.map((n) => {
              const on = active(n.href);
              const c = cn("whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors", on ? "bg-[hsl(206_88%_19%)] text-white" : "bg-muted text-foreground/70");
              return demo
                ? <button key={n.href} type="button" onClick={() => demo.onSelect(n.href)} data-testid={`mobile-tab-demo-${n.label.toLowerCase()}`} className={c}>{n.label}</button>
                : <Link key={n.href} href={n.href} className={c}>{n.label}</Link>;
            })}
          </nav>
        </header>
        <main className="mx-auto w-full max-w-[1200px] px-4 py-6 md:px-8 md:py-9 print:max-w-none print:p-0">{children}</main>
        <footer className="no-print mx-auto w-full max-w-[1200px] border-t px-4 py-5 text-xs text-muted-foreground md:px-8">
          <LegalLinks />
          <p className="mt-3">VianEasy is operated by {OPERATOR}.</p>
        </footer>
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
