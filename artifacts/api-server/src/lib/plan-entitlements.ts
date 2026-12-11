import { BILLING_PLANS, PRO_TRIAL_DAYS, type DocumentTemplate } from "@workspace/api-zod/plans";
import type { DocumentPresentation } from "@workspace/api-zod";
import { BillingError } from "./billing-math";

function utcInstant(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)) return NaN;
  const timestamp = Date.parse(value);
  // Date.parse normalizes some impossible dates (e.g. February 30).
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 19) === value.slice(0, 19) ? timestamp : NaN;
}

const TRIAL_MS = PRO_TRIAL_DAYS * 24 * 60 * 60 * 1000;

/** Called only at first workspace creation, never on login, read or update. */
export function createProTrial(now = new Date()) {
  return { version: 1, startedAt: now.toISOString(), endsAt: new Date(now.getTime() + TRIAL_MS).toISOString() };
}

/** Dates are server-owned. Legacy Pro flags and client fields grant nothing. */
export function resolveEntitlement(data: unknown, now = new Date()) {
  const record = data as { _subscription?: {
    status?: unknown; plan?: unknown; currentPeriodStart?: unknown; currentPeriodEnd?: unknown;
    periods?: { currentPeriodStart?: unknown; currentPeriodEnd?: unknown }[];
    environment?: unknown;
  }; _trial?: { version?: unknown; startedAt?: unknown; endsAt?: unknown };
    _billing?: { cancelledAt?: unknown } } | null;
  const sub = record?._subscription;
  // Trusted billing ledger can contain future renewals and refunded gaps.
  // Select an active segment, then extend through contiguous purchased periods.
  const periods = Array.isArray(sub?.periods) ? sub.periods.map((p) => ({
    start: utcInstant(p.currentPeriodStart), end: utcInstant(p.currentPeriodEnd),
  })).filter((p) => Number.isFinite(p.start) && p.end > p.start).sort((a, b) => a.start - b.start) : [];
  const current = periods.find((p) => p.start <= now.getTime() && now.getTime() < p.end);
  let start = current?.start ?? (periods.length ? periods[periods.length - 1].start : utcInstant(sub?.currentPeriodStart));
  let end = current?.end ?? (periods.length ? periods[periods.length - 1].end : utcInstant(sub?.currentPeriodEnd));
  if (current) for (const period of periods) {
    if (period.start <= end && period.end > end) end = period.end;
  }
  const valid = sub?.plan === "pro" && sub.status === "active" &&
    // Earlier payment integrations were sandbox-only. Untagged legacy periods
    // must not become production entitlements merely by changing credentials.
    (sub.environment ?? "sandbox") === (process.env.CASHFREE_ENVIRONMENT ?? "sandbox") &&
    Number.isFinite(start) && Number.isFinite(end) && end > start;
  const activePaid = valid && start <= now.getTime() && end > now.getTime();
  const trial = record?._trial;
  const trialStart = utcInstant(trial?.startedAt);
  const trialEnd = utcInstant(trial?.endsAt);
  const validTrial = trial?.version === 1 && Number.isFinite(trialStart) &&
    Number.isFinite(trialEnd) && trialEnd - trialStart === TRIAL_MS;
  const activeTrial = validTrial && !Boolean(record?._billing?.cancelledAt) &&
    trialStart <= now.getTime() && trialEnd > now.getTime();
  const plan = activePaid || activeTrial ? "pro" : "free";
  const expired = (valid && end <= now.getTime()) || (validTrial && trialEnd <= now.getTime());
  const expiresAt = activePaid ? end : activeTrial ? trialEnd : valid ? end : validTrial ? trialEnd : NaN;
  return {
    plan: plan as "free" | "pro",
    limit: BILLING_PLANS[plan].monthlyLimit,
    entitlementStatus: (activePaid ? "active" : activeTrial ? "trialing" : expired ? "expired" : "free") as "active" | "trialing" | "expired" | "free",
    proExpiresAt: Number.isFinite(expiresAt) ? new Date(expiresAt).toISOString() : null,
    trialEndsAt: validTrial ? new Date(trialEnd).toISOString() : null,
  };
}

/** UTC calendar months, matching document creation timestamps, not invoice dates. */
export function usageWindow(now = new Date()) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString();
  return { start, end, period: start.slice(0, 7) };
}

export function issuancePresentation(data: unknown, template: DocumentTemplate = "standard"): DocumentPresentation {
  const entitlement = resolveEntitlement(data);
  if (template !== "standard" && entitlement.plan !== "pro") {
    throw new BillingError("This template requires an active Pro plan. Choose Standard.", 403);
  }
  return { version: 1, template, showAttribution: entitlement.plan === "free" };
}
