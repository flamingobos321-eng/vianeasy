import { BILLING_PLANS, type DocumentTemplate } from "@workspace/api-zod/plans";
import type { DocumentPresentation } from "@workspace/api-zod";
import { BillingError } from "./billing-math";

function utcInstant(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)) return NaN;
  const timestamp = Date.parse(value);
  // Date.parse normalizes some impossible dates (e.g. February 30).
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 19) === value.slice(0, 19) ? timestamp : NaN;
}

/**
 * Stored only by trusted server-side billing code. No HTTP writer exists in this
 * foundation. Legacy `plan: pro` flags and client-supplied fields grant nothing.
 */
export function resolveEntitlement(data: unknown, now = new Date()) {
  const record = data as { _subscription?: {
    status?: unknown; plan?: unknown; currentPeriodStart?: unknown; currentPeriodEnd?: unknown;
  } } | null;
  const sub = record?._subscription;
  const start = utcInstant(sub?.currentPeriodStart);
  const end = utcInstant(sub?.currentPeriodEnd);
  const valid = sub?.plan === "pro" && sub.status === "active" &&
    Number.isFinite(start) && Number.isFinite(end) && end > start;
  const active = valid && start <= now.getTime() && end > now.getTime();
  const plan = active ? "pro" : "free";
  return {
    plan: plan as "free" | "pro",
    limit: BILLING_PLANS[plan].monthlyLimit,
    entitlementStatus: (active ? "active" : valid && end <= now.getTime() ? "expired" : "free") as "active" | "expired" | "free",
    proExpiresAt: valid ? new Date(end).toISOString() : null,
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
