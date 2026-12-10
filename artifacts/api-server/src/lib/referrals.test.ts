import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { sql } from "../db/connection";
import { ensureReferralSchema } from "../db/referral-schema";
import { ensureAdminConfigSchema } from "../db/admin-config-schema";
import { claimReferral, ensureReferralCode, getReferralSummary } from "./referrals";
import { computeAdminSubscriptionMetrics } from "./admin-metrics";

test("referral codes are unique and persistent, attribution blocks self-referrals and duplicates, and no live monetary credit is issued", async () => {
  await ensureAdminConfigSchema(sql);
  await ensureReferralSchema(sql);

  const referrerBizId = randomUUID();
  const sameOwnerBizId = randomUUID();
  const referredBizId = randomUUID();
  const now = new Date("2026-12-10T12:00:00.000Z");
  const nowIso = now.toISOString();

  const metricsBefore = await computeAdminSubscriptionMetrics(sql, now);

  try {
    await sql("bw_businesses").insert([
      {
        id: referrerBizId,
        owner_id: `ref-owner-a-${referrerBizId}`,
        data: JSON.stringify({ name: "Referrer Traders", stateCode: "27" }),
        next_invoice: 1,
        next_quotation: 1,
        created_at: nowIso,
      },
      {
        id: sameOwnerBizId,
        owner_id: `ref-owner-a-${referrerBizId}-alt`,
        data: JSON.stringify({ name: "Duplicate Owner Biz", stateCode: "27" }),
        next_invoice: 1,
        next_quotation: 1,
        created_at: nowIso,
      },
      {
        id: referredBizId,
        owner_id: `ref-owner-b-${referredBizId}`,
        data: JSON.stringify({ name: "Referred Enterprises", stateCode: "27" }),
        next_invoice: 1,
        next_quotation: 1,
        created_at: nowIso,
      },
    ]);

    const code1 = await ensureReferralCode(referrerBizId, sql, now);
    const code1Again = await ensureReferralCode(referrerBizId, sql, now);
    const code2 = await ensureReferralCode(referredBizId, sql, now);
    assert.match(code1, /^VIAN-[A-Z2-9]{8}$/);
    assert.equal(code1, code1Again);
    assert.notEqual(code1, code2);

    // Invalid code rejected with 404.
    await assert.rejects(
      () => claimReferral({ id: referredBizId, owner_id: `ref-owner-b-${referredBizId}` }, "VIAN-ZZZZ9999", sql, now),
      /not found/i,
    );

    // Self-referral (same business) blocked.
    await assert.rejects(
      () => claimReferral({ id: referrerBizId, owner_id: `ref-owner-a-${referrerBizId}` }, code1, sql, now),
      /cannot use your own referral code/i,
    );

    // Self-referral (different business ID but same owner_id) blocked.
    await assert.rejects(
      () => claimReferral({ id: sameOwnerBizId, owner_id: `ref-owner-a-${referrerBizId}` }, code1, sql, now),
      /Self-referrals from the same account/i,
    );

    // Valid attribution succeeds with pending status and credit_issued = false.
    const claimed = await claimReferral(
      { id: referredBizId, owner_id: `ref-owner-b-${referredBizId}` },
      code1.toLowerCase(),
      sql,
      now,
    );
    assert.equal(claimed.status, "pending");
    assert.equal(Boolean(claimed.credit_issued), false);
    assert.equal(claimed.referral_code, code1);

    // Duplicate claim for same referred business is blocked.
    await assert.rejects(
      () => claimReferral({ id: referredBizId, owner_id: `ref-owner-b-${referredBizId}` }, code1, sql, now),
      /already been recorded for this business/i,
    );

    // Summary reflects outbound referral and non-live monetary credits.
    const summary = await getReferralSummary({ id: referrerBizId, owner_id: `ref-owner-a-${referrerBizId}` }, sql, now);
    assert.equal(summary.code, code1);
    assert.equal(summary.rules.monetaryCreditsLive, false);
    assert.equal(summary.stats.totalReferred, 1);
    assert.equal(summary.stats.pendingCount, 1);
    assert.equal(summary.referrals[0]?.referredBusinessName, "Referred Enterprises");
    assert.equal(summary.referrals[0]?.creditIssued, false);

    // Admin metrics reflect real referral counts from bw_referrals.
    const metricsAfter = await computeAdminSubscriptionMetrics(sql, now);
    assert.equal(metricsAfter.referralStats.totalReferrals - metricsBefore.referralStats.totalReferrals, 1);
    assert.equal(metricsAfter.referralStats.pendingReferrals - metricsBefore.referralStats.pendingReferrals, 1);
  } finally {
    await sql("bw_referrals").whereIn("referrer_business_id", [referrerBizId, sameOwnerBizId, referredBizId]).delete();
    await sql("bw_referral_codes").whereIn("business_id", [referrerBizId, sameOwnerBizId, referredBizId]).delete();
    await sql("bw_businesses").whereIn("id", [referrerBizId, sameOwnerBizId, referredBizId]).delete();
    await sql.destroy();
  }
});
