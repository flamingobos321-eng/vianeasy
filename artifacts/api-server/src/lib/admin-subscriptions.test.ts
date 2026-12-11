import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { sql } from "../db/connection";
import { ensureAdminConfigSchema } from "../db/admin-config-schema";
import { isAdminIdentity } from "./admin-auth";
import { defaultPlatformConfig, getPlatformConfig, listAdminAuditLogs, updatePlatformConfig } from "./admin-config";
import { computeAdminSubscriptionMetrics } from "./admin-metrics";
import { createProTrial } from "./plan-entitlements";

test("admin authorization fails closed by default and accepts allowlist or admin role metadata", () => {
  assert.equal(isAdminIdentity({ userId: null, adminUserIds: "user_1" }), false);
  assert.equal(isAdminIdentity({ userId: "user_2", adminUserIds: "" }), false);
  assert.equal(isAdminIdentity({ userId: "user_2", adminUserIds: "user_1, user_3" }), false);
  assert.equal(isAdminIdentity({ userId: "user_1", adminUserIds: "user_1, user_3" }), true);
  assert.equal(isAdminIdentity({ userId: "user_9", sessionClaims: { metadata: { role: "admin" } }, adminUserIds: "" }), true);
  assert.equal(isAdminIdentity({ userId: "user_9", sessionClaims: { publicMetadata: { role: "member" } }, adminUserIds: "" }), false);
});

test("admin configuration persists validated updates, keeps future plans hidden, and records audit logs", async () => {
  await ensureAdminConfigSchema(sql);
  const existingConfig = await sql("bw_platform_config").where({ id: "default" }).first();
  const createdAuditIds: string[] = [];

  try {
    const base = defaultPlatformConfig();
    const updatedInput = {
      ...base,
      foundingOffer: { ...base.foundingOffer, maxSlots: 600 },
      trial: { durationDays: 10 },
      futurePlans: base.futurePlans.map((p) => ({ ...p, active: true, publiclyVisible: true })),
    };

    const saved = await updatePlatformConfig("admin_test_user", updatedInput, sql, new Date("2026-12-10T10:00:00.000Z"));
    assert.equal(saved.config.foundingOffer.maxSlots, 600);
    assert.equal(saved.config.trial.durationDays, 10);
    assert.equal(saved.updatedBy, "admin_test_user");
    // Future plans must remain hidden and inactive even if a caller passes true.
    for (const plan of saved.config.futurePlans) {
      assert.equal(plan.active, false);
      assert.equal(plan.publiclyVisible, false);
    }

    const loaded = await getPlatformConfig(sql);
    assert.equal(loaded.config.foundingOffer.maxSlots, 600);
    assert.equal(loaded.config.trial.durationDays, 10);

    const logs = await listAdminAuditLogs(10, sql);
    const entry = logs.find((l) => l.actorId === "admin_test_user");
    assert.ok(entry);
    createdAuditIds.push(entry.id);
    assert.equal(entry.action, "update_platform_config");
    assert.match(entry.summary, /founding offer/);
    assert.match(entry.summary, /trial settings/);

    // Invalid pricing rule: founding price higher than standard price must be rejected.
    await assert.rejects(
      () => updatePlatformConfig("admin_test_user", {
        ...base,
        pricing: { ...base.pricing, foundingMonthlyInr: 250, standardMonthlyInr: 199 },
      }, sql),
      /Founding monthly price cannot exceed/,
    );
  } finally {
    if (existingConfig) {
      await sql("bw_platform_config").where({ id: "default" }).update(existingConfig);
    } else {
      await sql("bw_platform_config").where({ id: "default" }).delete();
    }
    if (createdAuditIds.length > 0) {
      await sql("bw_admin_audit_logs").whereIn("id", createdAuditIds).delete();
    }
  }
});

test("admin subscription metrics calculate real counts, conversion rates, revenue, and expiring subscriptions from DB rows", async () => {
  await ensureAdminConfigSchema(sql);
  const now = new Date("2026-12-10T12:00:00.000Z");
  const freeBizId = randomUUID();
  const trialBizId = randomUUID();
  const cancelledTrialBizId = randomUUID();
  const monthlyProBizId = randomUUID();
  const yearlyProBizId = randomUUID();
  const orderMonthlyId = randomUUID();
  const orderYearlyId = randomUUID();
  const env = process.env.CASHFREE_ENVIRONMENT === "production" ? "production" : "sandbox";

  const before = await computeAdminSubscriptionMetrics(sql, now);

  try {
    const trial = createProTrial(new Date("2026-12-08T12:00:00.000Z"));
    const expiredTrial = createProTrial(new Date("2026-11-20T12:00:00.000Z"));

    await sql("bw_businesses").insert([
      {
        id: freeBizId,
        owner_id: `admin-test-free-${freeBizId}`,
        data: JSON.stringify({ name: "Free Shop", stateCode: "27" }),
        next_invoice: 1,
        next_quotation: 1,
        created_at: now.toISOString(),
      },
      {
        id: trialBizId,
        owner_id: `admin-test-trial-${trialBizId}`,
        data: JSON.stringify({ name: "Trial Studio", stateCode: "27", _trial: trial }),
        next_invoice: 1,
        next_quotation: 1,
        created_at: now.toISOString(),
      },
      {
        id: cancelledTrialBizId,
        owner_id: `admin-test-cancelled-trial-${cancelledTrialBizId}`,
        data: JSON.stringify({
          name: "Cancelled Trial Shop",
          stateCode: "27",
          _trial: trial,
          _billing: { cancelledAt: now.toISOString() },
        }),
        next_invoice: 1,
        next_quotation: 1,
        created_at: now.toISOString(),
      },
      {
        id: monthlyProBizId,
        owner_id: `admin-test-monthly-${monthlyProBizId}`,
        data: JSON.stringify({
          name: "Monthly Traders",
          stateCode: "27",
          _trial: expiredTrial,
          _subscription: {
            plan: "pro",
            status: "active",
            environment: env,
            periods: [{ currentPeriodStart: "2026-12-01T00:00:00.000Z", currentPeriodEnd: "2027-01-01T00:00:00.000Z" }],
          },
        }),
        next_invoice: 1,
        next_quotation: 1,
        created_at: now.toISOString(),
      },
      {
        id: yearlyProBizId,
        owner_id: `admin-test-yearly-${yearlyProBizId}`,
        data: JSON.stringify({
          name: "Annual Enterprises",
          stateCode: "27",
          _subscription: {
            plan: "pro",
            status: "active",
            environment: env,
            periods: [{ currentPeriodStart: "2026-12-01T00:00:00.000Z", currentPeriodEnd: "2027-12-01T00:00:00.000Z" }],
          },
        }),
        next_invoice: 1,
        next_quotation: 1,
        created_at: now.toISOString(),
      },
    ]);

    await sql("bw_pro_orders").insert([
      {
        id: orderMonthlyId,
        business_id: monthlyProBizId,
        provider_name: "cashfree",
        gateway_environment: env,
        request_key: `rk-${orderMonthlyId}`,
        provider_order_id: `po-${orderMonthlyId}`,
        payment_id: `pay-${orderMonthlyId}`,
        cadence: "monthly",
        status: "paid",
        total_paise: 17582,
        refunded_paise: 0,
        snapshot: JSON.stringify({ pricingTier: "founding", quote: { taxablePaise: 14900, totalPaise: 17582 } }),
        service_start: "2026-12-01T00:00:00.000Z",
        service_end: "2027-01-01T00:00:00.000Z",
        captured_at: "2026-12-01T00:00:00.000Z",
        created_at: "2026-12-01T00:00:00.000Z",
        checked_at: "2026-12-01T00:00:00.000Z",
      },
      {
        id: orderYearlyId,
        business_id: yearlyProBizId,
        provider_name: "cashfree",
        gateway_environment: env,
        request_key: `rk-${orderYearlyId}`,
        provider_order_id: `po-${orderYearlyId}`,
        payment_id: `pay-${orderYearlyId}`,
        cadence: "yearly",
        status: "paid",
        total_paise: 235882,
        refunded_paise: 0,
        snapshot: JSON.stringify({ pricingTier: "standard", quote: { taxablePaise: 199900, totalPaise: 235882 } }),
        service_start: "2026-12-01T00:00:00.000Z",
        service_end: "2027-12-01T00:00:00.000Z",
        captured_at: "2026-12-01T00:00:00.000Z",
        created_at: "2026-12-01T00:00:00.000Z",
        checked_at: "2026-12-01T00:00:00.000Z",
      },
    ]);

    const after = await computeAdminSubscriptionMetrics(sql, now);
    assert.equal(after.totalRegisteredBusinesses - before.totalRegisteredBusinesses, 5);
    assert.equal(after.freeUsers - before.freeUsers, 2);
    assert.equal(after.trialUsers - before.trialUsers, 1);
    assert.equal(after.proSubscribers - before.proSubscribers, 2);
    assert.equal(after.foundingMembers - before.foundingMembers, 1);
    assert.equal(after.planDistribution.monthlyCount - before.planDistribution.monthlyCount, 1);
    assert.equal(after.planDistribution.yearlyCount - before.planDistribution.yearlyCount, 1);
    assert.equal(Math.round((after.annualSubscriptionRevenueInr - before.annualSubscriptionRevenueInr) * 100), 199900);
    // MRR delta: 149 + 1999/12 = 315.58
    const expectedMrrDelta = Math.round((149 + 1999 / 12) * 100) / 100;
    assert.ok(Math.abs((after.monthlyRecurringRevenueInr - before.monthlyRecurringRevenueInr) - expectedMrrDelta) < 0.02);
    assert.equal(after.foundingOfferSlots.availableSlots, Math.max(0, after.foundingOfferSlots.maxSlots - after.foundingOfferSlots.usedSlots));

    const expiringIds = new Set(after.expiringSubscriptions.map((item) => item.businessId));
    assert.equal(expiringIds.has(trialBizId), true);
    assert.equal(expiringIds.has(cancelledTrialBizId), false);
    assert.equal(expiringIds.has(monthlyProBizId), true);
    assert.equal(expiringIds.has(yearlyProBizId), false);
  } finally {
    await sql("bw_pro_orders").whereIn("id", [orderMonthlyId, orderYearlyId]).delete();
    await sql("bw_businesses").whereIn("id", [freeBizId, trialBizId, cancelledTrialBizId, monthlyProBizId, yearlyProBizId]).delete();
    await sql.destroy();
  }
});
