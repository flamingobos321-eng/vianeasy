import { randomUUID } from "node:crypto";
import type { Knex } from "knex";
import {
  UpdateAdminSubscriptionConfigBody,
  type AdminAuditEntry,
  type AdminConfigRecord,
  type PlatformPlanConfig,
} from "@workspace/api-zod";
import { BILLING_PLANS, PRO_PRICING, PRO_TRIAL_DAYS } from "@workspace/api-zod/plans";
import { sql } from "../db/connection";
import { BillingError } from "./billing-math";

export const PLATFORM_CONFIG_ID = "default";

interface PlatformConfigRow {
  id: string;
  data: string;
  updated_at: string;
  updated_by: string | null;
}

interface AdminAuditRow {
  id: string;
  actor_id: string;
  action: string;
  summary: string;
  before_data: string | null;
  after_data: string | null;
  created_at: string;
}

export function defaultPlatformConfig(): PlatformPlanConfig {
  return {
    pricing: {
      standardMonthlyInr: PRO_PRICING.standardMonthly,
      standardYearlyInr: PRO_PRICING.standardYearly,
      foundingMonthlyInr: PRO_PRICING.monthly,
      foundingYearlyInr: PRO_PRICING.yearly,
      gstRatePercent: 18,
    },
    foundingOffer: {
      enabled: true,
      maxSlots: 500,
      launchYearOnly: true,
      firstSubscriptionYearOnly: true,
    },
    trial: {
      durationDays: PRO_TRIAL_DAYS,
    },
    limits: {
      freeMonthlyInvoices: BILLING_PLANS.free.monthlyLimit,
      freeMonthlyQuotations: BILLING_PLANS.free.monthlyLimit,
      proMonthlyInvoices: BILLING_PLANS.pro.monthlyLimit,
      proMonthlyQuotations: BILLING_PLANS.pro.monthlyLimit,
    },
    referral: {
      enabled: false,
      refereeAnnualDiscountInr: 100,
      referrerRenewalCreditInr: 100,
      creditExpiryDays: 365,
      maxCreditsPerBusiness: 10,
    },
    futurePlans: [
      {
        id: "business",
        name: "Business",
        active: false,
        publiclyVisible: false,
        monthlyPriceInr: 499,
        yearlyPriceInr: 4999,
        monthlyInvoices: 1000,
        monthlyQuotations: 1000,
        features: [
          "inventory_management",
          "purchase_management",
          "expense_management",
          "multi_staff_accounts",
        ],
      },
      {
        id: "business_plus",
        name: "Business Plus",
        active: false,
        publiclyVisible: false,
        monthlyPriceInr: 999,
        yearlyPriceInr: 9999,
        monthlyInvoices: 5000,
        monthlyQuotations: 5000,
        features: [
          "inventory_management",
          "purchase_management",
          "expense_management",
          "multi_staff_accounts",
          "role_permissions",
          "advanced_reporting",
        ],
      },
      {
        id: "enterprise",
        name: "Enterprise",
        active: false,
        publiclyVisible: false,
        monthlyPriceInr: 2499,
        yearlyPriceInr: 24999,
        monthlyInvoices: 25000,
        monthlyQuotations: 25000,
        features: [
          "inventory_management",
          "purchase_management",
          "expense_management",
          "multi_staff_accounts",
          "role_permissions",
          "advanced_reporting",
          "multi_business_workspaces",
        ],
      },
    ],
  };
}

function sanitizeFuturePlans(config: PlatformPlanConfig): PlatformPlanConfig {
  const seen = new Set<string>();
  const futurePlans = config.futurePlans.map((plan) => {
    if (seen.has(plan.id)) {
      throw new BillingError(`Duplicate future plan definition: ${plan.id}.`, 400);
    }
    seen.add(plan.id);
    // Future plans remain hidden and inactive until a separate launch is approved.
    return {
      ...plan,
      name: plan.name.trim(),
      active: false,
      publiclyVisible: false,
      features: plan.features.map((f) => f.trim()).filter(Boolean),
    };
  });
  return { ...config, futurePlans };
}

function validateBusinessRules(config: PlatformPlanConfig) {
  if (config.pricing.foundingMonthlyInr > config.pricing.standardMonthlyInr) {
    throw new BillingError("Founding monthly price cannot exceed the standard monthly price.", 400);
  }
  if (config.pricing.foundingYearlyInr > config.pricing.standardYearlyInr) {
    throw new BillingError("Founding yearly price cannot exceed the standard yearly price.", 400);
  }
  if (config.limits.proMonthlyInvoices < config.limits.freeMonthlyInvoices) {
    throw new BillingError("Pro invoice limit must be at least the Free invoice limit.", 400);
  }
  if (config.limits.proMonthlyQuotations < config.limits.freeMonthlyQuotations) {
    throw new BillingError("Pro quotation limit must be at least the Free quotation limit.", 400);
  }
}

function summarizeConfigDiff(before: PlatformPlanConfig, after: PlatformPlanConfig): string {
  const sections: [keyof PlatformPlanConfig, string][] = [
    ["pricing", "pricing"],
    ["foundingOffer", "founding offer"],
    ["trial", "trial settings"],
    ["limits", "document limits"],
    ["referral", "referral rules"],
    ["futurePlans", "future plans"],
  ];
  const changed = sections
    .filter(([key]) => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
    .map(([, label]) => label);
  if (changed.length === 0) return "Saved platform configuration with no changes";
  return `Updated ${changed.join(", ")}`;
}

export async function getPlatformConfig(db: Knex = sql): Promise<AdminConfigRecord> {
  const fallback = defaultPlatformConfig();
  if (!(await db.schema.hasTable("bw_platform_config"))) {
    return { config: fallback, updatedAt: null, updatedBy: null };
  }
  const row = await db<PlatformConfigRow>("bw_platform_config")
    .where({ id: PLATFORM_CONFIG_ID })
    .first();
  if (!row) {
    return { config: fallback, updatedAt: null, updatedBy: null };
  }
  try {
    const parsed = JSON.parse(row.data) as Partial<PlatformPlanConfig>;
    const merged = UpdateAdminSubscriptionConfigBody.parse({
      pricing: { ...fallback.pricing, ...parsed.pricing },
      foundingOffer: { ...fallback.foundingOffer, ...parsed.foundingOffer },
      trial: { ...fallback.trial, ...parsed.trial },
      limits: { ...fallback.limits, ...parsed.limits },
      referral: { ...fallback.referral, ...parsed.referral },
      futurePlans: Array.isArray(parsed.futurePlans) && parsed.futurePlans.length > 0
        ? parsed.futurePlans
        : fallback.futurePlans,
    });
    return {
      config: sanitizeFuturePlans(merged),
      updatedAt: row.updated_at,
      updatedBy: row.updated_by,
    };
  } catch {
    return { config: fallback, updatedAt: row.updated_at, updatedBy: row.updated_by };
  }
}

export async function updatePlatformConfig(
  actorId: string,
  raw: PlatformPlanConfig,
  db: Knex = sql,
  now: Date = new Date(),
): Promise<AdminConfigRecord> {
  if (!actorId.trim()) {
    throw new BillingError("Administrator identity is required.", 403);
  }
  const parsed = UpdateAdminSubscriptionConfigBody.parse(raw);
  const next = sanitizeFuturePlans(parsed);
  validateBusinessRules(next);

  const timestamp = now.toISOString();
  await db.transaction(async (trx) => {
    const existing = await trx<PlatformConfigRow>("bw_platform_config")
      .where({ id: PLATFORM_CONFIG_ID })
      .first();
    const before = existing
      ? (await getPlatformConfig(trx)).config
      : defaultPlatformConfig();
    const summary = summarizeConfigDiff(before, next);
    const serialized = JSON.stringify(next);

    if (existing) {
      await trx("bw_platform_config")
        .where({ id: PLATFORM_CONFIG_ID })
        .update({ data: serialized, updated_at: timestamp, updated_by: actorId });
    } else {
      await trx("bw_platform_config").insert({
        id: PLATFORM_CONFIG_ID,
        data: serialized,
        updated_at: timestamp,
        updated_by: actorId,
      });
    }

    await trx("bw_admin_audit_logs").insert({
      id: randomUUID(),
      actor_id: actorId,
      action: "update_platform_config",
      summary,
      before_data: JSON.stringify(before),
      after_data: serialized,
      created_at: timestamp,
    });
  });

  return { config: next, updatedAt: timestamp, updatedBy: actorId };
}

export async function listAdminAuditLogs(limit = 50, db: Knex = sql): Promise<AdminAuditEntry[]> {
  if (!(await db.schema.hasTable("bw_admin_audit_logs"))) return [];
  const rows = await db<AdminAuditRow>("bw_admin_audit_logs")
    .orderBy("created_at", "desc")
    .limit(Math.max(1, Math.min(200, limit)));
  return rows.map((row) => ({
    id: row.id,
    actorId: row.actor_id,
    action: row.action,
    summary: row.summary,
    createdAt: row.created_at,
  }));
}
