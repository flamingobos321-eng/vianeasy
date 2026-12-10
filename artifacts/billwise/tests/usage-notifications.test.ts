import assert from "node:assert/strict";
import test from "node:test";
import {
  dismissNotice,
  evaluateAllUsageNotices,
  evaluateTrialNotice,
  evaluateUsageNotice,
  isNoticeDismissed,
  trialDismissalKey,
  usageDismissalKey,
  type StorageLike,
  type SubscriptionSnapshot,
} from "../src/lib/usage-notifications";

function memoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

function freeSub(overrides: Partial<SubscriptionSnapshot> = {}): SubscriptionSnapshot {
  return {
    plan: "free",
    entitlementStatus: "free",
    invoiceUsage: 0,
    quotationUsage: 0,
    limit: 10,
    period: "2026-12",
    checkoutAvailable: false,
    ...overrides,
  };
}

test("usage notifications trigger at 80%, 90%, and 100% thresholds separately for invoices and quotations", () => {
  assert.equal(evaluateUsageNotice(freeSub({ invoiceUsage: 7 }), "invoice"), null);

  const info = evaluateUsageNotice(freeSub({ invoiceUsage: 8, quotationUsage: 2 }), "invoice");
  assert.ok(info);
  assert.equal(info.severity, "info");
  assert.equal(info.dismissible, true);
  assert.equal(info.percent, 80);
  assert.match(info.message, /8 of your 10 free invoices/i);
  assert.equal(evaluateUsageNotice(freeSub({ invoiceUsage: 8, quotationUsage: 2 }), "quotation"), null);

  const warn = evaluateUsageNotice(freeSub({ quotationUsage: 9 }), "quotation");
  assert.ok(warn);
  assert.equal(warn.severity, "warning");
  assert.equal(warn.dismissible, true);
  assert.equal(warn.remaining, 1);
  assert.match(warn.message, /9 of your 10 free quotations/i);

  const limit = evaluateUsageNotice(freeSub({ invoiceUsage: 10 }), "invoice");
  assert.ok(limit);
  assert.equal(limit.severity, "limit");
  assert.equal(limit.dismissible, false);
  assert.equal(limit.remaining, 0);
  assert.match(limit.message, /existing records remain accessible/i);

  const both = evaluateAllUsageNotices(freeSub({ invoiceUsage: 8, quotationUsage: 10 }));
  assert.deepEqual(
    both.map((n) => [n.kind, n.severity]),
    [["invoice", "info"], ["quotation", "limit"]],
  );
});

test("Pro active and trialing businesses do not receive Free-plan usage alerts", () => {
  const proActive: SubscriptionSnapshot = {
    plan: "pro",
    entitlementStatus: "active",
    invoiceUsage: 190,
    quotationUsage: 200,
    limit: 200,
    period: "2026-12",
  };
  assert.deepEqual(evaluateAllUsageNotices(proActive), []);

  const trialing: SubscriptionSnapshot = {
    plan: "pro",
    entitlementStatus: "trialing",
    trialEndsAt: "2026-12-17T00:00:00.000Z",
    invoiceUsage: 180,
    quotationUsage: 180,
    limit: 200,
    period: "2026-12",
  };
  assert.deepEqual(evaluateAllUsageNotices(trialing), []);
});

test("usage notification dismissals are scoped by business, calendar month, kind, and severity", () => {
  const storage = memoryStorage();
  const decInfoKey = usageDismissalKey({ businessId: "biz-1", period: "2026-12", kind: "invoice", severity: "info" });
  const decWarnKey = usageDismissalKey({ businessId: "biz-1", period: "2026-12", kind: "invoice", severity: "warning" });
  const janInfoKey = usageDismissalKey({ businessId: "biz-1", period: "2027-01", kind: "invoice", severity: "info" });
  const otherBizKey = usageDismissalKey({ businessId: "biz-2", period: "2026-12", kind: "invoice", severity: "info" });

  assert.equal(isNoticeDismissed(decInfoKey, storage), false);
  dismissNotice(decInfoKey, storage);

  assert.equal(isNoticeDismissed(decInfoKey, storage), true);
  assert.equal(isNoticeDismissed(decWarnKey, storage), false);
  assert.equal(isNoticeDismissed(janInfoKey, storage), false);
  assert.equal(isNoticeDismissed(otherBizKey, storage), false);
});

test("trial expiry reminders distinguish early trial, day 5, day 7, and expired states", () => {
  const endsAt = "2026-12-17T12:00:00.000Z";
  const sub: SubscriptionSnapshot = {
    plan: "pro",
    entitlementStatus: "trialing",
    trialEndsAt: endsAt,
    proExpiresAt: endsAt,
    invoiceUsage: 0,
    quotationUsage: 0,
    limit: 200,
    period: "2026-12",
  };

  // Day 2 (5.5 days remaining)
  const day2 = evaluateTrialNotice(sub, new Date("2026-12-12T00:00:00.000Z"));
  assert.ok(day2);
  assert.equal(day2.stage, "active");
  assert.equal(day2.dismissible, true);
  assert.equal(day2.endsAt, endsAt);

  // Day 5 (2.5 days remaining)
  const day5 = evaluateTrialNotice(sub, new Date("2026-12-15T00:00:00.000Z"));
  assert.ok(day5);
  assert.equal(day5.stage, "day_5");
  assert.equal(day5.dayNumber, 5);
  assert.equal(day5.dismissible, true);

  // Day 7 (10 hours remaining)
  const day7 = evaluateTrialNotice(sub, new Date("2026-12-17T02:00:00.000Z"));
  assert.ok(day7);
  assert.equal(day7.stage, "day_7");
  assert.equal(day7.dayNumber, 7);
  assert.equal(day7.hoursRemaining, 10);
  assert.equal(day7.dismissible, false);

  // Expired
  assert.equal(evaluateTrialNotice(sub, new Date("2026-12-17T12:00:01.000Z")), null);
  assert.equal(evaluateTrialNotice({ ...sub, entitlementStatus: "expired", plan: "free" }, new Date("2026-12-15T00:00:00.000Z")), null);

  // Dismissing day_5 does not suppress day_7
  const storage = memoryStorage();
  const day5Key = trialDismissalKey({ businessId: "biz-1", endsAt, stage: "day_5" });
  const day7Key = trialDismissalKey({ businessId: "biz-1", endsAt, stage: "day_7" });
  dismissNotice(day5Key, storage);
  assert.equal(isNoticeDismissed(day5Key, storage), true);
  assert.equal(isNoticeDismissed(day7Key, storage), false);
});
