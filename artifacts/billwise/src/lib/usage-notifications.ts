import { BILLING_PLANS, PRO_TRIAL_DAYS } from "@workspace/api-zod/plans";

export type UsageDocumentKind = "invoice" | "quotation";
export type UsageNoticeSeverity = "info" | "warning" | "limit";
export type TrialReminderStage = "active" | "day_5" | "day_7";

export interface SubscriptionSnapshot {
  plan: "free" | "pro";
  entitlementStatus?: "free" | "active" | "trialing" | "expired";
  proExpiresAt?: string | null;
  trialEndsAt?: string | null;
  invoiceUsage: number;
  quotationUsage: number;
  limit: number;
  period: string;
  checkoutAvailable?: boolean;
}

export interface UsageNotice {
  kind: UsageDocumentKind;
  severity: UsageNoticeSeverity;
  used: number;
  limit: number;
  remaining: number;
  percent: number;
  period: string;
  dismissible: boolean;
  title: string;
  message: string;
  ctaLabel: string;
}

export interface TrialNotice {
  stage: TrialReminderStage;
  dayNumber: number;
  totalDays: number;
  daysRemaining: number;
  hoursRemaining: number;
  endsAt: string;
  dismissible: boolean;
  title: string;
  message: string;
  ctaLabel: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

function pluralKind(kind: UsageDocumentKind, count: number): string {
  if (kind === "invoice") return count === 1 ? "invoice" : "invoices";
  return count === 1 ? "quotation" : "quotations";
}

function formatPeriodLabel(period: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(period);
  if (!match) return "this month";
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  return date.toLocaleString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
}

export function evaluateUsageNotice(
  subscription: SubscriptionSnapshot | null | undefined,
  kind: UsageDocumentKind,
): UsageNotice | null {
  if (!subscription || subscription.plan !== "free") return null;
  const limit = Math.max(1, subscription.limit);
  const used = Math.max(0, kind === "invoice" ? subscription.invoiceUsage : subscription.quotationUsage);
  const rawPercent = (used / limit) * 100;
  if (rawPercent < 80) return null;

  const remaining = Math.max(0, limit - used);
  const proLimit = BILLING_PLANS.pro.monthlyLimit;
  const plural = pluralKind(kind, 2);
  const periodLabel = formatPeriodLabel(subscription.period);

  if (used >= limit) {
    return {
      kind,
      severity: "limit",
      used,
      limit,
      remaining: 0,
      percent: 100,
      period: subscription.period,
      dismissible: false,
      title: `Monthly ${kind} limit reached`,
      message: `You've used all ${limit} of your free ${plural} for ${periodLabel}. Existing records remain accessible, and counts reset next calendar month. Upgrade to VianEasy Pro for up to ${proLimit} ${plural} every month.`,
      ctaLabel: "Upgrade to Pro",
    };
  }

  if (rawPercent >= 90) {
    return {
      kind,
      severity: "warning",
      used,
      limit,
      remaining,
      percent: Math.floor(rawPercent),
      period: subscription.period,
      dismissible: true,
      title: `Almost at your monthly ${kind} limit`,
      message: `You've used ${used} of your ${limit} free ${plural} this month (${remaining} ${pluralKind(kind, remaining)} left). Upgrade to VianEasy Pro for up to ${proLimit} ${plural} every month.`,
      ctaLabel: "Upgrade to Pro",
    };
  }

  return {
    kind,
    severity: "info",
    used,
    limit,
    remaining,
    percent: Math.floor(rawPercent),
    period: subscription.period,
    dismissible: true,
    title: "You're growing!",
    message: `You've used ${used} of your ${limit} free ${plural} this month. Upgrade to VianEasy Pro for up to ${proLimit} ${plural} every month.`,
    ctaLabel: "View Pro plans",
  };
}

export function evaluateAllUsageNotices(
  subscription: SubscriptionSnapshot | null | undefined,
): UsageNotice[] {
  const notices: UsageNotice[] = [];
  for (const kind of ["invoice", "quotation"] as const) {
    const notice = evaluateUsageNotice(subscription, kind);
    if (notice) notices.push(notice);
  }
  return notices;
}

export function evaluateTrialNotice(
  subscription: SubscriptionSnapshot | null | undefined,
  now: Date = new Date(),
  totalDays: number = PRO_TRIAL_DAYS,
): TrialNotice | null {
  if (!subscription || subscription.entitlementStatus !== "trialing") return null;
  const endsAt = subscription.trialEndsAt ?? subscription.proExpiresAt;
  if (!endsAt) return null;
  const endMs = Date.parse(endsAt);
  if (!Number.isFinite(endMs)) return null;

  const msRemaining = endMs - now.getTime();
  if (msRemaining <= 0) return null;

  const durationMs = Math.max(1, totalDays) * DAY_MS;
  const startMs = endMs - durationMs;
  const elapsedMs = Math.max(0, now.getTime() - startMs);
  const dayNumber = Math.min(totalDays, Math.max(1, Math.floor(elapsedMs / DAY_MS) + 1));
  const daysRemaining = Math.max(1, Math.ceil(msRemaining / DAY_MS));
  const hoursRemaining = Math.max(1, Math.ceil(msRemaining / HOUR_MS));

  if (dayNumber >= totalDays || msRemaining <= DAY_MS) {
    return {
      stage: "day_7",
      dayNumber: totalDays,
      totalDays,
      daysRemaining: 1,
      hoursRemaining,
      endsAt,
      dismissible: false,
      title: `Final day of your ${totalDays}-day Pro trial`,
      message: `Your Pro trial ends in ${hoursRemaining} ${hoursRemaining === 1 ? "hour" : "hours"}. After expiry you'll return to Free automatically with all customers, products, invoices, quotations, and payments preserved.`,
      ctaLabel: "Review Pro plans",
    };
  }

  if (dayNumber >= 5) {
    return {
      stage: "day_5",
      dayNumber,
      totalDays,
      daysRemaining,
      hoursRemaining,
      endsAt,
      dismissible: true,
      title: `Day ${dayNumber} of your ${totalDays}-day Pro trial`,
      message: `${daysRemaining} ${daysRemaining === 1 ? "day" : "days"} left with full Pro templates and monthly allowances. After expiry you'll return to Free automatically without losing any existing records.`,
      ctaLabel: "Review Pro plans",
    };
  }

  return {
    stage: "active",
    dayNumber,
    totalDays,
    daysRemaining,
    hoursRemaining,
    endsAt,
    dismissible: true,
    title: `Pro trial active · ${daysRemaining} ${daysRemaining === 1 ? "day" : "days"} left`,
    message: "You have full access to Pro templates and higher monthly allowances. No card is required and all existing records stay safe after expiry.",
    ctaLabel: "View trial details",
  };
}

export function usageDismissalKey(params: {
  businessId?: string;
  period: string;
  kind: UsageDocumentKind;
  severity: UsageNoticeSeverity;
}): string {
  return `vianeasy:usage-notice:${params.businessId ?? "default"}:${params.period}:${params.kind}:${params.severity}`;
}

export function trialDismissalKey(params: {
  businessId?: string;
  endsAt: string;
  stage: TrialReminderStage;
}): string {
  return `vianeasy:trial-notice:${params.businessId ?? "default"}:${params.endsAt}:${params.stage}`;
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function isNoticeDismissed(key: string, storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(key) === "1";
  } catch {
    return false;
  }
}

export function dismissNotice(key: string, storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(key, "1");
  } catch {
    // Ignore storage quota or private-mode errors cleanly.
  }
}
