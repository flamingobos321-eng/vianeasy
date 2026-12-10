import type { Knex } from "knex";
import type { AdminSubscriptionMetrics, ExpiringSubscriptionItem } from "@workspace/api-zod";
import { sql } from "../db/connection";
import { resolveEntitlement } from "./plan-entitlements";
import { getPlatformConfig } from "./admin-config";
import type { ProOrder } from "./pro-billing";

interface BusinessRecord {
  id: string;
  owner_id: string;
  data: string;
  created_at: string;
}

interface ParsedBusinessData {
  name?: string;
  _trial?: { version?: unknown; startedAt?: unknown; endsAt?: unknown };
  _foundingMember?: { active?: boolean };
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function orderNetInr(order: ProOrder): number {
  try {
    const snap = JSON.parse(order.snapshot) as { quote?: { taxablePaise?: number } };
    if (typeof snap?.quote?.taxablePaise === "number" && Number.isFinite(snap.quote.taxablePaise)) {
      return snap.quote.taxablePaise / 100;
    }
  } catch {
    // Fall back to total_paise when snapshot JSON is unavailable.
  }
  return order.total_paise / 100;
}

function orderPricingTier(order: ProOrder): "founding" | "standard" {
  try {
    const snap = JSON.parse(order.snapshot) as { pricingTier?: unknown };
    if (snap?.pricingTier === "standard") return "standard";
  } catch {
    // Default legacy orders to founding tier.
  }
  return "founding";
}

function isActivePeriod(order: ProOrder, nowMs: number): boolean {
  if (!order.service_start || !order.service_end) return false;
  const start = Date.parse(order.service_start);
  const end = Date.parse(order.service_end);
  return Number.isFinite(start) && Number.isFinite(end) && start <= nowMs && nowMs < end;
}

export async function computeAdminSubscriptionMetrics(
  db: Knex = sql,
  now: Date = new Date(),
): Promise<AdminSubscriptionMetrics> {
  const environment = (process.env.CASHFREE_ENVIRONMENT === "production" ? "production" : "sandbox") as
    | "sandbox"
    | "production";
  const nowMs = now.getTime();
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

  const [{ config }, businesses, paidOrders] = await Promise.all([
    getPlatformConfig(db),
    db<BusinessRecord>("bw_businesses").select("id", "owner_id", "data", "created_at"),
    (await db.schema.hasTable("bw_pro_orders"))
      ? db<ProOrder>("bw_pro_orders")
          .where({ status: "paid", gateway_environment: environment })
          .select("*")
      : Promise.resolve([] as ProOrder[]),
  ]);

  const paidByBusiness = new Map<string, ProOrder[]>();
  const foundingBusinessIds = new Set<string>();
  for (const order of paidOrders) {
    const list = paidByBusiness.get(order.business_id) ?? [];
    list.push(order);
    paidByBusiness.set(order.business_id, list);
    if (orderPricingTier(order) === "founding") {
      foundingBusinessIds.add(order.business_id);
    }
  }

  let freeUsers = 0;
  let trialUsers = 0;
  let proSubscribers = 0;
  let everTrialed = 0;
  let trialedAndConverted = 0;
  let paidBusinessCount = 0;
  let monthlyCount = 0;
  let yearlyCount = 0;
  let monthlyRecurringRevenueInr = 0;
  let annualSubscriptionRevenueInr = 0;
  const expiringSubscriptions: ExpiringSubscriptionItem[] = [];

  for (const row of businesses) {
    let parsed: ParsedBusinessData = {};
    try {
      parsed = JSON.parse(row.data) as ParsedBusinessData;
    } catch {
      parsed = {};
    }
    const entitlement = resolveEntitlement(parsed, now);
    const bizPaidOrders = paidByBusiness.get(row.id) ?? [];
    const hasPaid = bizPaidOrders.length > 0;
    const hadTrial = Boolean(parsed._trial?.startedAt && parsed._trial?.endsAt);

    if (parsed._foundingMember?.active) {
      foundingBusinessIds.add(row.id);
    }
    if (hasPaid) paidBusinessCount++;
    if (hadTrial) {
      everTrialed++;
      if (hasPaid) trialedAndConverted++;
    }

    if (entitlement.entitlementStatus === "active") {
      proSubscribers++;
      const activeOrder =
        bizPaidOrders.find((order) => isActivePeriod(order, nowMs)) ??
        bizPaidOrders[bizPaidOrders.length - 1];
      if (activeOrder) {
        const net = orderNetInr(activeOrder);
        if (activeOrder.cadence === "yearly") {
          yearlyCount++;
          annualSubscriptionRevenueInr += net;
          monthlyRecurringRevenueInr += net / 12;
        } else {
          monthlyCount++;
          monthlyRecurringRevenueInr += net;
        }
      }
      if (entitlement.proExpiresAt) {
        const expMs = Date.parse(entitlement.proExpiresAt);
        if (Number.isFinite(expMs) && expMs > nowMs && expMs - nowMs <= thirtyDaysMs) {
          expiringSubscriptions.push({
            businessId: row.id,
            businessName: parsed.name?.trim() || "Unnamed business",
            status: "active",
            cadence: activeOrder?.cadence === "yearly" ? "yearly" : "monthly",
            expiresAt: entitlement.proExpiresAt,
          });
        }
      }
    } else if (entitlement.entitlementStatus === "trialing") {
      trialUsers++;
      const exp = entitlement.trialEndsAt ?? entitlement.proExpiresAt;
      if (exp) {
        const expMs = Date.parse(exp);
        if (Number.isFinite(expMs) && expMs > nowMs && expMs - nowMs <= thirtyDaysMs) {
          expiringSubscriptions.push({
            businessId: row.id,
            businessName: parsed.name?.trim() || "Unnamed business",
            status: "trialing",
            cadence: "trial",
            expiresAt: exp,
          });
        }
      }
    } else {
      freeUsers++;
    }
  }

  expiringSubscriptions.sort((a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt));

  // Real referral counts if the referral table has been installed; otherwise 0.
  let totalReferrals = 0;
  let qualifiedReferrals = 0;
  let pendingReferrals = 0;
  if (await db.schema.hasTable("bw_referrals")) {
    const referralRows = (await db("bw_referrals")
      .select("status")
      .count({ count: "*" })
      .groupBy("status")) as { status: string; count: string | number }[];
    for (const r of referralRows) {
      const count = Number(r.count) || 0;
      totalReferrals += count;
      if (r.status === "qualified" || r.status === "rewarded") qualifiedReferrals += count;
      else if (r.status === "pending") pendingReferrals += count;
    }
  }

  const totalRegisteredBusinesses = businesses.length;
  const usedSlots = foundingBusinessIds.size;
  const maxSlots = config.foundingOffer.maxSlots;

  return {
    environment,
    totalRegisteredBusinesses,
    freeUsers,
    trialUsers,
    proSubscribers,
    foundingMembers: usedSlots,
    trialConversionRate: everTrialed > 0 ? round1((trialedAndConverted / everTrialed) * 100) : 0,
    freeToPaidConversionRate:
      totalRegisteredBusinesses > 0 ? round1((paidBusinessCount / totalRegisteredBusinesses) * 100) : 0,
    monthlyRecurringRevenueInr: round2(monthlyRecurringRevenueInr),
    annualSubscriptionRevenueInr: round2(annualSubscriptionRevenueInr),
    planDistribution: {
      monthlyCount,
      yearlyCount,
    },
    referralStats: {
      totalReferrals,
      qualifiedReferrals,
      pendingReferrals,
    },
    foundingOfferSlots: {
      maxSlots,
      usedSlots,
      availableSlots: Math.max(0, maxSlots - usedSlots),
    },
    expiringSubscriptions: expiringSubscriptions.slice(0, 20),
  };
}
