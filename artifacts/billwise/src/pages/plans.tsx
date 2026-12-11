import { useGetProBilling, useGetSubscription } from "@workspace/api-client-react";
import { BILLING_PLANS, PRO_TRIAL_DAYS } from "@workspace/api-zod/plans";
import { PageHeader, Panel, LoadingRows, ErrorState } from "@/components/bits";
import { Progress } from "@/components/ui/progress";
import { errMsg, fmtMonth } from "@/lib/format";
import PricingComparison from "@/components/pricing-comparison";
import SubscriptionBillingHistory from "@/components/subscription-billing-history";
import ProBillingControls from "@/components/pro-billing-controls";
import ReferralSection from "@/components/referral-section";
import { AlertTriangle, CalendarClock, FileCheck2, ReceiptText } from "lucide-react";

function usagePercent(used: number, limit: number) {
  return Math.min(100, (used / Math.max(1, limit)) * 100);
}

export default function PlansPage() {
  const sub = useGetSubscription({
    query: {
      refetchOnMount: "always",
      refetchOnWindowFocus: "always",
      refetchInterval: 60_000,
    },
  });
  const billing = useGetProBilling({
    query: { refetchOnMount: "always", refetchOnWindowFocus: true, refetchInterval: 30_000 },
  });
  const subscription = sub.data;
  const entitlementStatus = subscription?.entitlementStatus ?? (subscription?.plan === "pro" ? "active" : "free");
  const expiresAt = subscription?.proExpiresAt ? new Date(subscription.proExpiresAt) : null;
  const isTrial = entitlementStatus === "trialing";
  const trialEnded = entitlementStatus === "expired" && !!subscription?.trialEndsAt && subscription.trialEndsAt === subscription.proExpiresAt;

  return (
    <main className="min-h-[100dvh] pb-8" data-testid="page-plans">
      <PageHeader
        eyebrow="Plan & usage"
        title={isTrial ? "Your free Pro trial" : subscription?.plan === "pro" ? "Your Pro plan" : "Plans that stay simple"}
      />
      {sub.isLoading ? (
        <Panel className="mt-5"><LoadingRows /></Panel>
      ) : sub.isError || !subscription ? (
        <Panel className="mt-5"><ErrorState message={errMsg(sub.error)} onRetry={() => sub.refetch()} /></Panel>
      ) : (
        <>
          <section className="mx-auto max-w-6xl px-0 pt-2 sm:px-2 sm:pt-3" aria-label="Current plan status">
            <div className="flex flex-col gap-4 rounded-xl border border-[hsl(211_34%_83%)] bg-[hsl(210_50%_97%)] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="flex items-start gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[hsl(211_56%_90%)] text-[hsl(211_67%_35%)]">
                  {entitlementStatus === "expired" ? <AlertTriangle className="h-5 w-5" /> : <CalendarClock className="h-5 w-5" />}
                </div>
                <div>
                  <p className="font-semibold text-foreground" data-testid="text-plan-status">
                    {trialEnded ? "Your Pro trial has ended" : isTrial ? `Your ${PRO_TRIAL_DAYS}-day Pro trial is active` : entitlementStatus === "expired" ? "Pro access has expired" : subscription.plan === "pro" ? "Pro access is active" : "You’re on Free"}
                  </p>
                  <p className="mt-0.5 max-w-2xl text-sm text-muted-foreground">
                    {entitlementStatus === "expired"
                      ? "You’re back on Free: 10 invoices and 10 quotations per calendar month, including documents created during your trial. Nothing is charged automatically; existing records remain available."
                      : isTrial
                        ? "All Pro templates and allowances are included until the time below. You’ll return to Free automatically unless you have paid for Pro. No card or cancellation is required for a trial; paid renewal is always manual."
                      : subscription.plan === "pro"
                        ? "On expiry, new documents use the Free allowance. Your existing records remain accessible."
                        : "Your Free plan remains available. Seven-day Pro trials are only for newly created businesses; you can upgrade to Pro below anytime with manual renewal."}
                  </p>
                  {subscription.plan === "pro" && expiresAt && !Number.isNaN(expiresAt.getTime()) && (
                    <p className="mt-1 text-xs font-medium text-muted-foreground" data-testid="text-pro-expiry">
                      {isTrial ? "Trial ends " : "Access ends "}{expiresAt.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short" })}
                    </p>
                  )}
                </div>
              </div>
              <span className={`w-fit rounded-full px-3 py-1 text-xs font-bold ${subscription.plan === "pro" && entitlementStatus === "active" ? "bg-[hsl(153_40%_92%)] text-[hsl(157_54%_28%)]" : entitlementStatus === "expired" ? "bg-[hsl(37_100%_93%)] text-[hsl(26_68%_37%)]" : "bg-card text-[hsl(211_67%_35%)]"}`}>
                {isTrial ? "Pro · free trial" : subscription.plan === "pro" && entitlementStatus === "active" ? "Pro · active" : entitlementStatus === "expired" ? "Free · trial or Pro ended" : "Free · available"}
              </span>
            </div>
          </section>

          <section className="mx-auto max-w-6xl px-0 pt-6 sm:px-2" aria-labelledby="usage-heading">
            <div className="mb-3 flex items-end justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[.16em] text-primary">Your month at a glance</p>
                <h2 id="usage-heading" className="mt-1 font-display text-2xl font-semibold">Usage</h2>
              </div>
              <span className="text-sm text-muted-foreground">{fmtMonth(subscription.period.slice(0, 7))}</span>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {[
                { label: "Invoices", used: subscription.invoiceUsage, Icon: ReceiptText, testId: "text-usage-invoices" },
                { label: "Quotations", used: subscription.quotationUsage, Icon: FileCheck2, testId: "text-usage-quotations" },
              ].map(({ label, used, Icon, testId }) => (
                <Panel key={label} className="overflow-hidden">
                  <div className="p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="grid h-9 w-9 place-items-center rounded-lg bg-secondary text-primary"><Icon className="h-4 w-4" /></span>
                        <span className="font-semibold">{label}</span>
                      </div>
                      <span className="font-mono text-sm font-semibold tabular-nums" data-testid={testId}>{used} <span className="font-sans font-normal text-muted-foreground">/ {subscription.limit}</span></span>
                    </div>
                    <Progress className="mt-4 h-2" value={usagePercent(used, subscription.limit)} />
                    <p className="mt-2 text-xs text-muted-foreground">
                      {used >= subscription.limit ? "Monthly allowance reached. Existing records remain available." : `${Math.max(0, subscription.limit - used)} ${label.toLowerCase()} left this month.`}
                    </p>
                  </div>
                </Panel>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              Counts reset each calendar month.{" "}
              {subscription.plan === "pro"
                ? `Your Pro allowance is ${subscription.limit} invoices and ${subscription.limit} quotations per month`
                : `The Free allowance is ${BILLING_PLANS.free.monthlyLimit} invoices and ${BILLING_PLANS.free.monthlyLimit} quotations`}
              ; access to existing records is not removed when a limit is reached.
            </p>
          </section>

          <ProBillingControls />
          <SubscriptionBillingHistory />
          <ReferralSection />
          <PricingComparison
            currentPlan={subscription.plan}
            entitlementStatus={entitlementStatus}
            foundingAvailability={subscription.foundingMember?.availability}
            checkoutStatus={{
              mode: billing.data?.mode,
              checkoutAvailable: billing.data?.checkoutAvailable,
              isLoading: billing.isLoading,
              isError: billing.isError,
            }}
          />
        </>
      )}
    </main>
  );
}
