import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetAdminSubscriptionOverviewQueryKey,
  useGetAdminSubscriptionOverview,
  useUpdateAdminSubscriptionConfig,
  type PlatformPlanConfig,
} from "@workspace/api-client-react";
import { PageHeader, Panel, Stat, LoadingRows, ErrorState } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { errMsg, inr } from "@/lib/format";
import { cn } from "@/lib/utils";
import { RefreshCw, Save, ShieldAlert, ShieldCheck } from "lucide-react";

type AdminTab = "metrics" | "config" | "audit";

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function isForbiddenError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const status = (error as { status?: number }).status;
  return status === 403 || errMsg(error).toLowerCase().includes("administrator access");
}

function intVal(raw: string, fallback = 0): number {
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? Math.max(0, n) : fallback;
}

function numVal(raw: string, fallback = 0): number {
  const n = Number(raw);
  return Number.isFinite(n) ? Math.max(0, n) : fallback;
}

export default function AdminSubscriptionsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [tab, setTab] = useState<AdminTab>("metrics");
  const [draft, setDraft] = useState<PlatformPlanConfig | null>(null);
  const [saveError, setSaveError] = useState("");

  const overview = useGetAdminSubscriptionOverview({
    query: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  });
  const saveConfig = useUpdateAdminSubscriptionConfig();

  useEffect(() => {
    if (overview.data?.configRecord?.config) {
      setDraft(structuredClone(overview.data.configRecord.config));
    }
  }, [overview.data?.configRecord?.updatedAt, overview.data?.configRecord?.config]);

  if (overview.isLoading) {
    return (
      <div data-testid="page-admin-subscriptions">
        <PageHeader eyebrow="Platform administration" title="Subscription management" />
        <Panel><LoadingRows rows={6} /></Panel>
      </div>
    );
  }

  if (overview.isError) {
    if (isForbiddenError(overview.error)) {
      return (
        <div data-testid="page-admin-subscriptions">
          <PageHeader eyebrow="Platform administration" title="Subscription management" />
          <Panel className="p-8 text-center" data-testid="panel-admin-forbidden">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-destructive/10 text-destructive">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-lg font-semibold">Administrator access required</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              This section is restricted to authorized VianEasy platform administrators. Non-admin accounts cannot view platform metrics or edit plan settings.
            </p>
          </Panel>
        </div>
      );
    }
    return (
      <div data-testid="page-admin-subscriptions">
        <PageHeader eyebrow="Platform administration" title="Subscription management" />
        <Panel><ErrorState message={errMsg(overview.error)} onRetry={() => overview.refetch()} /></Panel>
      </div>
    );
  }

  const data = overview.data;
  if (!data || !draft) return null;
  const { metrics, configRecord, auditLogs } = data;
  const totalActivePaidSplit = metrics.planDistribution.monthlyCount + metrics.planDistribution.yearlyCount;

  function handleSave() {
    if (!draft) return;
    setSaveError("");
    saveConfig.mutate(
      { data: draft },
      {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: getGetAdminSubscriptionOverviewQueryKey() });
          toast({ title: "Platform configuration saved", description: "Audit log entry recorded." });
        },
        onError: (err) => {
          setSaveError(errMsg(err));
        },
      },
    );
  }

  function resetDraft() {
    if (!data) return;
    setDraft(structuredClone(data.configRecord.config));
    setSaveError("");
  }

  return (
    <div className="space-y-6" data-testid="page-admin-subscriptions">
      <PageHeader eyebrow="Platform administration" title="Subscription management">
        <span className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-xs font-semibold text-foreground">
          <ShieldCheck className="h-3.5 w-3.5 text-primary" />
          {metrics.environment === "production" ? "Production ledger" : "Sandbox ledger"}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => overview.refetch()}
          disabled={overview.isFetching}
          data-testid="button-admin-refresh"
        >
          <RefreshCw className={cn("mr-1.5 h-3.5 w-3.5", overview.isFetching && "animate-spin")} />
          Refresh
        </Button>
      </PageHeader>

      <div className="flex flex-wrap gap-1.5 border-b pb-3" role="tablist" aria-label="Admin sections">
        {(
          [
            { id: "metrics", label: "Metrics & expiry" },
            { id: "config", label: "Plan & growth config" },
            { id: "audit", label: `Audit log (${auditLogs.length})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            data-testid={`tab-admin-${item.id}`}
            className={cn(
              "rounded-lg px-3.5 py-2 text-sm font-medium transition-colors",
              tab === item.id
                ? "bg-primary text-primary-foreground"
                : "bg-muted/70 text-foreground/75 hover:bg-muted hover:text-foreground",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "metrics" && (
        <div className="space-y-6" data-testid="section-admin-metrics">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Registered businesses" value={String(metrics.totalRegisteredBusinesses)} hint="All workspaces in database" />
            <Stat label="Free users" value={String(metrics.freeUsers)} hint="Active Free or expired trials" />
            <Stat label="Active trials" value={String(metrics.trialUsers)} tone="accent" hint="Within 7-day Pro trial" />
            <Stat label="Pro subscribers" value={String(metrics.proSubscribers)} tone="good" hint="Active paid Pro workspaces" />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label="Founding Members"
              value={String(metrics.foundingMembers)}
              hint={`${metrics.foundingOfferSlots.usedSlots} of ${metrics.foundingOfferSlots.maxSlots} slots used`}
            />
            <Stat
              label="Available founding slots"
              value={String(metrics.foundingOfferSlots.availableSlots)}
              tone="accent"
              hint={configRecord.config.foundingOffer.enabled ? "Founding offer enabled" : "Founding offer paused"}
            />
            <Stat
              label="Trial conversion rate"
              value={`${metrics.trialConversionRate.toFixed(1)}%`}
              hint="Trialed workspaces that paid"
            />
            <Stat
              label="Free-to-paid conversion"
              value={`${metrics.freeToPaidConversionRate.toFixed(1)}%`}
              hint="All businesses with a paid order"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label="Monthly recurring revenue"
              value={inr(metrics.monthlyRecurringRevenueInr)}
              tone="good"
              hint="Active monthly + annualized yearly (excl. GST)"
            />
            <Stat
              label="Annual subscription revenue"
              value={inr(metrics.annualSubscriptionRevenueInr)}
              hint="Active annual plans (excl. GST)"
            />
            <Stat
              label="Monthly vs annual"
              value={`${metrics.planDistribution.monthlyCount} / ${metrics.planDistribution.yearlyCount}`}
              hint={
                totalActivePaidSplit > 0
                  ? `${Math.round((metrics.planDistribution.yearlyCount / totalActivePaidSplit) * 100)}% annual share`
                  : "No active paid plans yet"
              }
            />
            <Stat
              label="Referrals"
              value={String(metrics.referralStats.totalReferrals)}
              hint={`${metrics.referralStats.qualifiedReferrals} qualified · ${metrics.referralStats.pendingReferrals} pending`}
            />
          </div>

          <Panel title="Expiring in the next 30 days">
            {metrics.expiringSubscriptions.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">No active trials or Pro subscriptions are expiring within the next 30 days.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/60 text-left text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
                      <th className="px-5 py-2.5 font-semibold">Business</th>
                      <th className="py-2.5 font-semibold">Status</th>
                      <th className="py-2.5 font-semibold">Plan cadence</th>
                      <th className="px-5 py-2.5 text-right font-semibold">Expires</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metrics.expiringSubscriptions.map((item) => (
                      <tr key={item.businessId} className="border-b border-border/70 last:border-0">
                        <td className="px-5 py-3 font-medium">{item.businessName}</td>
                        <td className="py-3 capitalize">{item.status === "trialing" ? "Trial" : "Active Pro"}</td>
                        <td className="py-3 capitalize">{item.cadence}</td>
                        <td className="num px-5 py-3 text-right">{formatDateTime(item.expiresAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}

      {tab === "config" && (
        <div className="space-y-6" data-testid="section-admin-config">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
            <span>
              Last updated: <strong className="text-foreground">{formatDateTime(configRecord.updatedAt)}</strong>
              {configRecord.updatedBy ? ` by ${configRecord.updatedBy}` : " (defaults)"}
            </span>
            <span>Paid checkout remains governed by explicit payment readiness locks.</span>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="Pro & Founding Pricing (INR, excl. GST)" className="p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-muted-foreground">Standard monthly (₹)</span>
                  <Input
                    type="number"
                    min="0"
                    value={draft.pricing.standardMonthlyInr}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        pricing: { ...draft.pricing, standardMonthlyInr: intVal(e.target.value) },
                      })
                    }
                    data-testid="input-config-standard-monthly"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-muted-foreground">Standard annual (₹)</span>
                  <Input
                    type="number"
                    min="0"
                    value={draft.pricing.standardYearlyInr}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        pricing: { ...draft.pricing, standardYearlyInr: intVal(e.target.value) },
                      })
                    }
                    data-testid="input-config-standard-yearly"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-muted-foreground">Founding monthly (₹)</span>
                  <Input
                    type="number"
                    min="0"
                    value={draft.pricing.foundingMonthlyInr}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        pricing: { ...draft.pricing, foundingMonthlyInr: intVal(e.target.value) },
                      })
                    }
                    data-testid="input-config-founding-monthly"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-muted-foreground">Founding annual (₹)</span>
                  <Input
                    type="number"
                    min="0"
                    value={draft.pricing.foundingYearlyInr}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        pricing: { ...draft.pricing, foundingYearlyInr: intVal(e.target.value) },
                      })
                    }
                    data-testid="input-config-founding-yearly"
                  />
                </label>
                <label className="space-y-1 text-xs sm:col-span-2">
                  <span className="font-medium text-muted-foreground">Configured GST rate (%)</span>
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={draft.pricing.gstRatePercent}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        pricing: { ...draft.pricing, gstRatePercent: numVal(e.target.value) },
                      })
                    }
                    data-testid="input-config-gst-rate"
                  />
                </label>
              </div>
            </Panel>

            <Panel title="Founding Member & Trial Rules" className="p-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">Founding Member Offer enabled</p>
                    <p className="text-xs text-muted-foreground">Controls eligibility for introductory first-year pricing.</p>
                  </div>
                  <Switch
                    checked={draft.foundingOffer.enabled}
                    onCheckedChange={(enabled) =>
                      setDraft({ ...draft, foundingOffer: { ...draft.foundingOffer, enabled } })
                    }
                    data-testid="switch-config-founding-enabled"
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-muted-foreground">Founding slot cap</span>
                    <Input
                      type="number"
                      min="0"
                      value={draft.foundingOffer.maxSlots}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          foundingOffer: { ...draft.foundingOffer, maxSlots: intVal(e.target.value) },
                        })
                      }
                      data-testid="input-config-founding-slots"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-muted-foreground">Trial duration (days)</span>
                    <Input
                      type="number"
                      min="1"
                      max="90"
                      value={draft.trial.durationDays}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          trial: { durationDays: Math.max(1, intVal(e.target.value, 7)) },
                        })
                      }
                      data-testid="input-config-trial-days"
                    />
                  </label>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-muted-foreground">Available during launch year only</span>
                  <Switch
                    checked={draft.foundingOffer.launchYearOnly}
                    onCheckedChange={(launchYearOnly) =>
                      setDraft({ ...draft, foundingOffer: { ...draft.foundingOffer, launchYearOnly } })
                    }
                  />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-muted-foreground">Applies to first subscription year only (no lifetime discount)</span>
                  <Switch
                    checked={draft.foundingOffer.firstSubscriptionYearOnly}
                    onCheckedChange={(firstSubscriptionYearOnly) =>
                      setDraft({ ...draft, foundingOffer: { ...draft.foundingOffer, firstSubscriptionYearOnly } })
                    }
                  />
                </div>
              </div>
            </Panel>

            <Panel title="Monthly Document Limits" className="p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-muted-foreground">Free invoices / month</span>
                  <Input
                    type="number"
                    min="1"
                    value={draft.limits.freeMonthlyInvoices}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        limits: { ...draft.limits, freeMonthlyInvoices: Math.max(1, intVal(e.target.value, 10)) },
                      })
                    }
                    data-testid="input-config-free-invoices"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-muted-foreground">Free quotations / month</span>
                  <Input
                    type="number"
                    min="1"
                    value={draft.limits.freeMonthlyQuotations}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        limits: { ...draft.limits, freeMonthlyQuotations: Math.max(1, intVal(e.target.value, 10)) },
                      })
                    }
                    data-testid="input-config-free-quotations"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-muted-foreground">Pro invoices / month</span>
                  <Input
                    type="number"
                    min="1"
                    value={draft.limits.proMonthlyInvoices}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        limits: { ...draft.limits, proMonthlyInvoices: Math.max(1, intVal(e.target.value, 200)) },
                      })
                    }
                    data-testid="input-config-pro-invoices"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-muted-foreground">Pro quotations / month</span>
                  <Input
                    type="number"
                    min="1"
                    value={draft.limits.proMonthlyQuotations}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        limits: { ...draft.limits, proMonthlyQuotations: Math.max(1, intVal(e.target.value, 200)) },
                      })
                    }
                    data-testid="input-config-pro-quotations"
                  />
                </label>
              </div>
            </Panel>

            <Panel title="Referral Programme Configuration" className="p-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">Referral tracking enabled</p>
                    <p className="text-xs text-muted-foreground">Monetary credits remain non-cash and wait for live checkout approval.</p>
                  </div>
                  <Switch
                    checked={draft.referral.enabled}
                    onCheckedChange={(enabled) =>
                      setDraft({ ...draft, referral: { ...draft.referral, enabled } })
                    }
                    data-testid="switch-config-referral-enabled"
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-muted-foreground">Referee annual discount (₹)</span>
                    <Input
                      type="number"
                      min="0"
                      value={draft.referral.refereeAnnualDiscountInr}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          referral: { ...draft.referral, refereeAnnualDiscountInr: intVal(e.target.value) },
                        })
                      }
                      data-testid="input-config-referee-discount"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-muted-foreground">Referrer renewal credit (₹)</span>
                    <Input
                      type="number"
                      min="0"
                      value={draft.referral.referrerRenewalCreditInr}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          referral: { ...draft.referral, referrerRenewalCreditInr: intVal(e.target.value) },
                        })
                      }
                      data-testid="input-config-referrer-credit"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-muted-foreground">Credit expiry (days)</span>
                    <Input
                      type="number"
                      min="1"
                      value={draft.referral.creditExpiryDays}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          referral: { ...draft.referral, creditExpiryDays: Math.max(1, intVal(e.target.value, 365)) },
                        })
                      }
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-muted-foreground">Max credits / business</span>
                    <Input
                      type="number"
                      min="0"
                      value={draft.referral.maxCreditsPerBusiness}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          referral: { ...draft.referral, maxCreditsPerBusiness: intVal(e.target.value) },
                        })
                      }
                    />
                  </label>
                </div>
              </div>
            </Panel>
          </div>

          <Panel title="Future Plan Architecture (Hidden · Inactive)">
            <p className="border-b px-5 py-3 text-xs text-muted-foreground">
              Prepare entitlements and pricing for upcoming tiers without advertising or activating them on customer-facing pages.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/60 text-left text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
                    <th className="px-5 py-2.5 font-semibold">Tier</th>
                    <th className="py-2.5 font-semibold">Status</th>
                    <th className="py-2.5 font-semibold">Monthly (₹)</th>
                    <th className="py-2.5 font-semibold">Annual (₹)</th>
                    <th className="py-2.5 font-semibold">Invoices / mo</th>
                    <th className="px-5 py-2.5 font-semibold">Planned features</th>
                  </tr>
                </thead>
                <tbody>
                  {draft.futurePlans.map((plan, idx) => (
                    <tr key={plan.id} className="border-b border-border/70 last:border-0">
                      <td className="px-5 py-3 font-medium">{plan.name}</td>
                      <td className="py-3">
                        <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                          Hidden · Inactive
                        </span>
                      </td>
                      <td className="py-2 pr-3">
                        <Input
                          type="number"
                          min="0"
                          className="h-8 w-24"
                          value={plan.monthlyPriceInr}
                          onChange={(e) => {
                            const futurePlans = [...draft.futurePlans];
                            futurePlans[idx] = { ...plan, monthlyPriceInr: intVal(e.target.value) };
                            setDraft({ ...draft, futurePlans });
                          }}
                        />
                      </td>
                      <td className="py-2 pr-3">
                        <Input
                          type="number"
                          min="0"
                          className="h-8 w-28"
                          value={plan.yearlyPriceInr}
                          onChange={(e) => {
                            const futurePlans = [...draft.futurePlans];
                            futurePlans[idx] = { ...plan, yearlyPriceInr: intVal(e.target.value) };
                            setDraft({ ...draft, futurePlans });
                          }}
                        />
                      </td>
                      <td className="py-2 pr-3">
                        <Input
                          type="number"
                          min="1"
                          className="h-8 w-24"
                          value={plan.monthlyInvoices}
                          onChange={(e) => {
                            const futurePlans = [...draft.futurePlans];
                            futurePlans[idx] = {
                              ...plan,
                              monthlyInvoices: Math.max(1, intVal(e.target.value, plan.monthlyInvoices)),
                            };
                            setDraft({ ...draft, futurePlans });
                          }}
                        />
                      </td>
                      <td className="px-5 py-3 text-xs text-muted-foreground">
                        {plan.features.map((f) => f.replace(/_/g, " ")).join(", ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          {saveError && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive" role="alert" data-testid="text-admin-config-error">
              {saveError}
            </p>
          )}

          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={resetDraft} disabled={saveConfig.isPending}>
              Reset
            </Button>
            <Button type="button" onClick={handleSave} disabled={saveConfig.isPending} data-testid="button-save-admin-config">
              <Save className="mr-1.5 h-4 w-4" />
              {saveConfig.isPending ? "Saving..." : "Save configuration"}
            </Button>
          </div>
        </div>
      )}

      {tab === "audit" && (
        <Panel title="Configuration audit log" data-testid="section-admin-audit">
          {auditLogs.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No configuration changes have been recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/60 text-left text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
                    <th className="px-5 py-2.5 font-semibold">Time</th>
                    <th className="py-2.5 font-semibold">Actor</th>
                    <th className="py-2.5 font-semibold">Action</th>
                    <th className="px-5 py-2.5 font-semibold">Summary</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((entry) => (
                    <tr key={entry.id} className="border-b border-border/70 last:border-0">
                      <td className="num px-5 py-3 text-xs text-muted-foreground">{formatDateTime(entry.createdAt)}</td>
                      <td className="font-mono text-xs py-3">{entry.actorId}</td>
                      <td className="py-3 text-xs">{entry.action}</td>
                      <td className="px-5 py-3">{entry.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}
