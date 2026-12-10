import { createHash, randomUUID } from "node:crypto";
import type { Knex } from "knex";
import type { ReferralSummary } from "@workspace/api-zod";
import { sql } from "../db/connection";
import { BillingError } from "./billing-math";
import { getPlatformConfig } from "./admin-config";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

interface ReferralCodeRow {
  business_id: string;
  code: string;
  created_at: string;
}

interface ReferralRow {
  id: string;
  referrer_business_id: string;
  referred_business_id: string;
  referrer_owner_id: string;
  referred_owner_id: string;
  referral_code: string;
  status: "pending" | "qualified" | "rewarded" | "rejected";
  referee_discount_inr: number;
  referrer_credit_inr: number;
  reward_expires_at: string | null;
  credit_issued: boolean | number;
  created_at: string;
  updated_at: string;
}

export function normalizeReferralCode(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (!/^[A-Z0-9-]{4,24}$/.test(cleaned)) {
    throw new BillingError("Enter a valid referral code (letters, numbers, and hyphens only).", 400);
  }
  return cleaned;
}

function deriveCandidateCode(businessId: string, attempt: number): string {
  const digest = createHash("sha256")
    .update(`vianeasy-ref:${businessId}:${attempt}`)
    .digest();
  let chars = "";
  for (let i = 0; i < 8; i++) {
    chars += CODE_ALPHABET[digest[i] % CODE_ALPHABET.length];
  }
  return `VIAN-${chars}`;
}

/** Generates and persists one deterministic unique referral code per business. */
export async function ensureReferralCode(
  businessId: string,
  db: Knex | Knex.Transaction = sql,
  now: Date = new Date(),
): Promise<string> {
  const existing = await db<ReferralCodeRow>("bw_referral_codes")
    .where({ business_id: businessId })
    .first();
  if (existing) return existing.code;

  for (let attempt = 0; attempt < 12; attempt++) {
    const code = deriveCandidateCode(businessId, attempt);
    const conflict = await db<ReferralCodeRow>("bw_referral_codes")
      .where({ code })
      .first();
    if (conflict) continue;
    try {
      await db("bw_referral_codes").insert({
        business_id: businessId,
        code,
        created_at: now.toISOString(),
      });
      return code;
    } catch {
      const raced = await db<ReferralCodeRow>("bw_referral_codes")
        .where({ business_id: businessId })
        .first();
      if (raced) return raced.code;
    }
  }
  throw new BillingError("Could not allocate a unique referral code. Please try again.", 500);
}

/**
 * Records referral attribution with strict anti-fraud checks.
 * Never issues live monetary discounts or cash credits while paid checkout is locked.
 */
export async function claimReferral(
  referred: { id: string; owner_id: string },
  rawCode: string,
  db: Knex | Knex.Transaction = sql,
  now: Date = new Date(),
): Promise<ReferralRow> {
  const code = normalizeReferralCode(rawCode);
  const codeRow = await db<ReferralCodeRow>("bw_referral_codes")
    .where({ code })
    .first();
  if (!codeRow) {
    throw new BillingError("That referral code was not found. Check the code and try again.", 404);
  }

  if (codeRow.business_id === referred.id) {
    throw new BillingError("You cannot use your own referral code.", 400);
  }

  const referrer = (await db("bw_businesses")
    .where({ id: codeRow.business_id })
    .select("id", "owner_id")
    .first()) as { id: string; owner_id: string } | undefined;
  if (!referrer) {
    throw new BillingError("That referral code is no longer active.", 404);
  }

  if (referrer.owner_id === referred.owner_id) {
    throw new BillingError("Self-referrals from the same account are not allowed.", 400);
  }

  const existingForBusiness = await db<ReferralRow>("bw_referrals")
    .where({ referred_business_id: referred.id })
    .first();
  if (existingForBusiness) {
    throw new BillingError("A referral code has already been recorded for this business.", 409);
  }

  const existingForOwner = await db<ReferralRow>("bw_referrals")
    .where({ referred_owner_id: referred.owner_id })
    .first();
  if (existingForOwner) {
    throw new BillingError("A referral has already been recorded for this account.", 409);
  }

  const { config } = await getPlatformConfig(db);
  const rules = config.referral;

  const existingReferrerCountRow = (await db("bw_referrals")
    .where({ referrer_business_id: referrer.id })
    .whereIn("status", ["pending", "qualified", "rewarded"])
    .count({ count: "*" })
    .first()) as { count?: string | number } | undefined;
  const referrerCount = Number(existingReferrerCountRow?.count ?? 0);
  const withinCap = referrerCount < rules.maxCreditsPerBusiness;

  const timestamp = now.toISOString();
  const expiresAt = new Date(now.getTime() + rules.creditExpiryDays * 24 * 60 * 60 * 1000).toISOString();

  const record: ReferralRow = {
    id: randomUUID(),
    referrer_business_id: referrer.id,
    referred_business_id: referred.id,
    referrer_owner_id: referrer.owner_id,
    referred_owner_id: referred.owner_id,
    referral_code: code,
    status: "pending",
    referee_discount_inr: rules.refereeAnnualDiscountInr,
    referrer_credit_inr: withinCap ? rules.referrerRenewalCreditInr : 0,
    reward_expires_at: expiresAt,
    // Monetary credits are never issued while paid checkout is locked.
    credit_issued: false,
    created_at: timestamp,
    updated_at: timestamp,
  };

  await db("bw_referrals").insert(record);
  return record;
}

export async function getReferralSummary(
  business: { id: string; owner_id: string },
  db: Knex = sql,
  now: Date = new Date(),
): Promise<ReferralSummary> {
  const [code, { config }, outbound, inbound] = await Promise.all([
    ensureReferralCode(business.id, db, now),
    getPlatformConfig(db),
    db<ReferralRow>("bw_referrals")
      .where({ referrer_business_id: business.id })
      .orderBy("created_at", "desc")
      .limit(100),
    db<ReferralRow>("bw_referrals")
      .where({ referred_business_id: business.id })
      .first(),
  ]);

  const referredIds = outbound.map((r) => r.referred_business_id);
  const nameMap = new Map<string, string>();
  if (referredIds.length > 0) {
    const bizRows = (await db("bw_businesses")
      .whereIn("id", referredIds)
      .select("id", "data")) as { id: string; data: string }[];
    for (const row of bizRows) {
      try {
        const parsed = JSON.parse(row.data) as { name?: string };
        nameMap.set(row.id, parsed.name?.trim() || "Referred business");
      } catch {
        nameMap.set(row.id, "Referred business");
      }
    }
  }

  let pendingCount = 0;
  let qualifiedCount = 0;
  let rewardedCount = 0;
  for (const row of outbound) {
    if (row.status === "pending") pendingCount++;
    else if (row.status === "qualified") qualifiedCount++;
    else if (row.status === "rewarded") rewardedCount++;
  }

  return {
    code,
    sharePath: `/?ref=${encodeURIComponent(code)}`,
    rules: {
      enabled: config.referral.enabled,
      refereeAnnualDiscountInr: config.referral.refereeAnnualDiscountInr,
      referrerRenewalCreditInr: config.referral.referrerRenewalCreditInr,
      creditExpiryDays: config.referral.creditExpiryDays,
      maxCreditsPerBusiness: config.referral.maxCreditsPerBusiness,
      // Live monetary credits remain disabled while checkout is locked.
      monetaryCreditsLive: false,
    },
    stats: {
      totalReferred: outbound.length,
      pendingCount,
      qualifiedCount,
      rewardedCount,
    },
    referredBy: inbound
      ? {
          code: inbound.referral_code,
          status: inbound.status,
          createdAt: inbound.created_at,
        }
      : null,
    referrals: outbound.map((row) => ({
      id: row.id,
      referredBusinessName: nameMap.get(row.referred_business_id) ?? "Referred business",
      status: row.status,
      plannedCreditInr: row.referrer_credit_inr,
      rewardExpiresAt: row.reward_expires_at,
      creditIssued: Boolean(row.credit_issued),
      createdAt: row.created_at,
    })),
  };
}
