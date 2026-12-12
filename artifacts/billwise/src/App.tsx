import { lazy, Suspense, useEffect, useRef, type ComponentType, type ReactNode } from "react";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { ClerkProvider, SignIn, SignUp, Show, useClerk } from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { canonicalClerkHost } from "@/lib/clerk-host";
import { shadcn } from "@clerk/themes";
import { Route, Switch, Redirect, useLocation, Router as WouterRouter } from "wouter";
import { useGetWorkspace } from "@workspace/api-client-react";
import { ErrorBoundary } from "@/components/error-boundary";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppShell } from "@/components/app-shell";
import { Logo, LoadingRows, ErrorState } from "@/components/bits";
import { errMsg } from "@/lib/format";
import NotFound from "@/pages/not-found";
import Landing from "@/pages/landing";
const Onboarding = lazy(() => import("@/pages/onboarding"));
const DashboardPage = lazy(() => import("@/pages/dashboard"));
const CustomersPage = lazy(() => import("@/pages/customers"));
const ProductsPage = lazy(() => import("@/pages/products"));
const CustomerStatementPage = lazy(() => import("@/pages/customer-statement"));
const DocumentsList = lazy(() => import("@/pages/documents-list"));
const DraftsPage = lazy(() => import("@/pages/drafts"));
const DocumentEditor = lazy(() => import("@/pages/document-editor"));
const DocumentDetail = lazy(() => import("@/pages/document-detail"));
const CollectionsPage = lazy(() => import("@/pages/collections"));
const ReportsPage = lazy(() => import("@/pages/reports"));
const SettingsPage = lazy(() => import("@/pages/settings"));
const PlansPage = lazy(() => import("@/pages/plans"));
const AdminSubscriptionsPage = lazy(() => import("@/pages/admin-subscriptions"));
const SubscriptionInvoicePage = lazy(() => import("@/pages/subscription-invoice"));
const PublicView = lazy(() => import("@/pages/public-view"));
const DemoPage = lazy(() => import("@/pages/demo"));
const LegalPage = lazy(() => import("@/pages/legal"));
const FoundingSupportersPage = lazy(() => import("@/pages/founding-supporters"));
import { LegalLinks } from "@/components/legal-layout";
import { legalPages, OPERATOR } from "@/lib/legal-content";
import { captureReferralCodeFromUrl } from "@/lib/referral-storage";
import { trackMetaPageView, trackMetaRegistrationStart, trackMetaViewContent } from "@/lib/meta-pixel";
import { PublicSeoPage, publicSeoPages } from "@/seo/public-pages";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 30_000,
    },
  },
});

const SITE_ORIGIN = "https://vianeasy.com";
const HOME_TITLE = "GST Billing Software for Small Businesses | VianEasy";
const HOME_DESCRIPTION =
  "Create GST invoices, quotations and credit notes, track payments, and review GST reports with VianEasy. Start free with 10 invoices and 10 quotations a month.";

function PageMetadata() {
  const [location] = useLocation();
  useEffect(() => {
    captureReferralCodeFromUrl();
    const labels: Record<string, string> = {
      demo: "Read-only demo", dashboard: "Dashboard", customers: "Customers", products: "Products",
      invoices: "Invoices", quotations: "Quotations", documents: "Billing document",
      collections: "Collections", reports: "Reports", "gst-filing": "Reports", settings: "Business settings",
      plans: "Plans and usage", admin: "Admin subscriptions", onboarding: "Set up your business",
      "sign-in": "Sign in", "sign-up": "Create an account", view: "Shared document",
      "founding-supporters": "Founding Supporters",
    };
    const section = location.split("/")[1] ?? "";
    const normalizedPath = location === "/" ? "/" : location.replace(/\/+$/, "");
    trackMetaPageView(normalizedPath);
    if (normalizedPath === "/") {
      trackMetaViewContent("VianEasy Landing Page", "landing");
    } else if (normalizedPath === "/demo") {
      trackMetaViewContent("VianEasy Live Demo", "demo");
    } else if (normalizedPath === "/free-gst-billing-software" || normalizedPath === "/gst-invoice-software") {
      trackMetaViewContent(normalizedPath.slice(1), "seo_landing");
    } else if (section === "sign-up") {
      trackMetaRegistrationStart();
    }
    const legal = legalPages.find((page) => page.path === normalizedPath);
    const seoPage = publicSeoPages.find((page) => page.path === normalizedPath);
    document.title = legal
      ? `${legal.title} — VianEasy`
      : seoPage
        ? seoPage.title
        : labels[section]
          ? `${labels[section]} — VianEasy`
          : HOME_TITLE;
    const description =
      legal?.description ??
      seoPage?.description ??
      (normalizedPath === "/founding-supporters"
        ? "Verified VianEasy Founding Members who opted in to public supporter recognition."
        : HOME_DESCRIPTION);
    document.querySelector('meta[name="description"]')?.setAttribute("content", description);
    document.querySelector('meta[property="og:description"]')?.setAttribute("content", description);
    document.querySelector('meta[name="twitter:description"]')?.setAttribute("content", description);
    document.querySelector('meta[name="twitter:title"]')?.setAttribute("content", document.title);
    const isIndexable = !section || !!legal || !!seoPage || normalizedPath === "/founding-supporters";
    document.querySelector('meta[name="robots"]')?.setAttribute("content", isIndexable ? "index, follow" : "noindex, nofollow");
    document.querySelector('meta[property="og:title"]')?.setAttribute("content", document.title);
    const canonicalUrl = isIndexable
      ? new URL(location === "/" ? "/" : location.replace(/\/+$/, ""), SITE_ORIGIN).href
      : null;
    document.querySelector('link[rel="canonical"]')?.remove();
    document.querySelector('meta[property="og:url"]')?.remove();
    if (canonicalUrl) {
      const canonical = document.createElement("link");
      canonical.rel = "canonical";
      canonical.href = canonicalUrl;
      document.head.append(canonical);
      const ogUrl = document.createElement("meta");
      ogUrl.setAttribute("property", "og:url");
      ogUrl.content = canonicalUrl;
      document.head.append(ogUrl);
    }
  }, [location]);
  return null;
}

const clerkPubKey = publishableKeyFromHost(
  canonicalClerkHost(window.location.hostname),
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

if (!clerkPubKey) {
  throw new Error("Missing VITE_CLERK_PUBLISHABLE_KEY in .env file");
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: {
    privacyPageUrl: `${basePath}/privacy-policy`,
    termsPageUrl: `${basePath}/terms-of-service`,
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/wordmark.png`,
  },
  variables: {
    colorPrimary: "#0467A4",
    colorForeground: "#102333",
    colorMutedForeground: "#5D6D79",
    colorDanger: "hsl(356 66% 42%)",
    colorBackground: "#FFFFFF",
    colorInput: "#F7FAFD",
    colorInputForeground: "#06375C",
    colorNeutral: "#102333",
    fontFamily: "'Inter', system-ui, sans-serif",
    borderRadius: "0.375rem",
  },
  elements: {
    rootBox: "w-full max-w-[440px] mx-auto flex justify-center",
    cardBox: "bg-card rounded-xl w-full max-w-full overflow-hidden border border-border shadow-xl",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none w-full",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none w-full",
    headerTitle: "font-sans text-2xl font-semibold text-foreground",
    headerSubtitle: "text-muted-foreground",
    socialButtonsBlockButtonText: "text-foreground font-medium",
    formFieldLabel: "text-foreground font-medium",
    footerActionLink: "text-primary font-semibold hover:opacity-80",
    footerActionText: "text-muted-foreground",
    dividerText: "text-muted-foreground",
    identityPreviewEditButton: "text-primary",
    formFieldSuccessText: "text-[hsl(160_45%_28%)]",
    alertText: "text-[hsl(356_66%_38%)]",
    logoBox: "justify-center",
    logoImage: "h-10 w-auto max-w-[180px] object-contain",
    socialButtonsBlockButton: "border border-input bg-muted hover:bg-secondary",
    formButtonPrimary: "bg-primary text-primary-foreground hover:opacity-90 font-semibold",
    formFieldInput: "border border-input bg-muted text-foreground",
    footerAction: "justify-center",
    dividerLine: "bg-border",
    alert: "border border-[hsl(356_60%_80%)] bg-[hsl(356_70%_96%)]",
    otpCodeFieldInput: "border border-input text-foreground",
    formFieldRow: "gap-3",
    main: "gap-5",
  },
};

function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <div className="paper-grain grid min-h-[100dvh] w-full overflow-x-clip bg-background lg:grid-cols-[1fr_1.1fr]">
      <aside className="hidden flex-col justify-between bg-sidebar p-10 text-sidebar-foreground lg:flex">
        <Logo light />
        <div>
          <p className="font-display text-5xl font-semibold leading-tight">GST Billing<br /><span className="text-sidebar-primary">Made Simple.</span></p>
          <p className="mt-4 max-w-sm text-sidebar-foreground/75">Create professional GST invoices and quotations, manage customers and track payments in one simple app.</p>
        </div>
        <span className="text-xs text-sidebar-foreground/70">Always Free: 10 invoices & 10 quotations every month · No credit card required.</span>
      </aside>
      <div className="flex min-w-0 w-full flex-col items-center justify-center gap-6 px-4 py-8 sm:py-10">
        {children}
        <footer className="w-full max-w-md px-2 text-center text-xs text-muted-foreground">
          <LegalLinks className="justify-center" />
          <p className="mt-3">VianEasy is operated by {OPERATOR}.</p>
        </footer>
      </div>
    </div>
  );
}

function SignInPage() {
  return <AuthFrame><SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} /></AuthFrame>;
}

function SignUpPage() {
  return <AuthFrame><SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} /></AuthFrame>;
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const queryClient = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (prevUserIdRef.current !== undefined && prevUserIdRef.current !== userId) {
        queryClient.clear();
      }
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, queryClient]);

  return null;
}

function HomeRedirect() {
  return (
    <>
      <Show when="signed-in"><Redirect to="/dashboard" /></Show>
      <Show when="signed-out"><Landing /></Show>
    </>
  );
}

function WorkspaceGate({ children }: { children: ReactNode }) {
  const ws = useGetWorkspace();
  if (ws.isLoading) {
    return <div className="mx-auto max-w-3xl p-10"><Logo /><LoadingRows rows={6} /></div>;
  }
  if (ws.isError) return <div className="mx-auto max-w-xl p-10"><ErrorState message={errMsg(ws.error)} onRetry={() => ws.refetch()} /></div>;
  const business = ws.data?.business;
  if (!business) return <Redirect to="/onboarding" />;
  return (
    <AppShell businessName={business.name}>
      <Suspense fallback={<div className="py-3" role="status" aria-label="Loading section"><LoadingRows rows={5} /></div>}>
        {children}
      </Suspense>
    </AppShell>
  );
}

function protectedPage(Page: ComponentType, opts?: { bare?: boolean }) {
  return function Protected() {
    return (
      <>
        <Show when="signed-in">{opts?.bare ? <Page /> : <WorkspaceGate><Page /></WorkspaceGate>}</Show>
        <Show when="signed-out"><Redirect to="/" /></Show>
      </>
    );
  };
}

const P = {
  onboarding: protectedPage(Onboarding, { bare: true }),
  dashboard: protectedPage(DashboardPage),
  customers: protectedPage(CustomersPage),
  products: protectedPage(ProductsPage),
  customer: protectedPage(CustomerStatementPage),
  invoices: protectedPage(() => <DocumentsList kind="invoice" />),
  quotations: protectedPage(() => <DocumentsList kind="quotation" />),
  drafts: protectedPage(DraftsPage),
  editor: protectedPage(DocumentEditor),
  detail: protectedPage(DocumentDetail),
  collections: protectedPage(CollectionsPage),
  reports: protectedPage(ReportsPage),
  gstFiling: protectedPage(ReportsPage),
  settings: protectedPage(SettingsPage),
  plans: protectedPage(PlansPage),
  adminSubscriptions: protectedPage(AdminSubscriptionsPage),
  subscriptionInvoice: protectedPage(SubscriptionInvoicePage),
};

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();

  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: { start: { title: "Open your books", subtitle: "Sign in to VianEasy" } },
        signUp: { start: { title: "Start billing with VianEasy", subtitle: "GST Billing Made Simple." } },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator />
        <TooltipProvider>
          <RoutedErrorBoundary>
            <Suspense fallback={<div className="mx-auto max-w-3xl p-10" role="status" aria-label="Loading page"><LoadingRows rows={5} /></div>}>
              <Switch>
                <Route path="/" component={HomeRedirect} />
                <Route path="/sign-in/*?" component={SignInPage} />
                <Route path="/sign-up/*?" component={SignUpPage} />
                <Route path="/demo" component={DemoPage} />
                <Route path="/founding-supporters" component={FoundingSupportersPage} />
                <Route path="/pricing">{() => <Redirect to="/" />}</Route>
                <Route path="/terms">{() => <Redirect to="/terms-of-service" />}</Route>
                <Route path="/privacy">{() => <Redirect to="/privacy-policy" />}</Route>
                <Route path="/refund">{() => <Redirect to="/refund-policy" />}</Route>
                {publicSeoPages.map((page) => (
                  <Route key={page.path} path={page.path}>
                    {() => <PublicSeoPage page={page} />}
                  </Route>
                ))}
                {legalPages.map((page) => <Route key={page.path} path={page.path} component={LegalPage} />)}
                <Route path="/view/:token" component={PublicView} />
                <Route path="/onboarding" component={P.onboarding} />
                <Route path="/dashboard" component={P.dashboard} />
                <Route path="/customers" component={P.customers} />
                <Route path="/products" component={P.products} />
                <Route path="/customers/:id" component={P.customer} />
                <Route path="/invoices" component={P.invoices} />
                <Route path="/quotations" component={P.quotations} />
                <Route path="/drafts" component={P.drafts} />
                <Route path="/drafts/:id/edit" component={P.editor} />
                <Route path="/documents/new" component={P.editor} />
                <Route path="/documents/:id/edit" component={P.editor} />
                <Route path="/documents/:id" component={P.detail} />
                <Route path="/collections" component={P.collections} />
                <Route path="/reports" component={P.reports} />
                <Route path="/gst-filing" component={P.gstFiling} />
                <Route path="/settings" component={P.settings} />
                <Route path="/plans/invoices/:id" component={P.subscriptionInvoice} />
                <Route path="/plans" component={P.plans} />
                <Route path="/admin/subscriptions" component={P.adminSubscriptions} />
                <Route component={NotFound} />
              </Switch>
            </Suspense>
          </RoutedErrorBoundary>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function App() {
  return (
    <WouterRouter base={basePath}>
      <PageMetadata />
      <ClerkProviderWithRoutes />
    </WouterRouter>
  );
}

export default App;
