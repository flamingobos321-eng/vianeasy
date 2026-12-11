import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { sql } from "../db/connection";
import { ensureAdminConfigSchema } from "../db/admin-config-schema";
import { defaultPlatformConfig, updatePlatformConfig } from "./admin-config";
import {
  getFoundingMemberStatus,
  getFoundingOfferAvailability,
  listPublicFoundingSupporters,
  setFoundingRecognitionOptIn,
} from "./founding-member";
import { resolvePricingTier } from "./pro-billing";

test("Founding Member slot cap is enforced from real DB rows and no lifetime discount is granted after 12 months", async () => {
  await ensureAdminConfigSchema(sql);
  const existingConfig = await sql("bw_platform_config").where({ id: "default" }).first();
  const createdAuditIds: string[] = [];
  const env = process.env.CASHFREE_ENVIRONMENT === "production" ? "production" : "sandbox";

  const foundingBizId = randomUUID();
  const candidateBizId = randomUUID();
  const veteranBizId = randomUUID();
  const order1Id = randomUUID();
  const orderVeteranId = randomUUID();

  try {
    const baseline = await getFoundingOfferAvailability(sql, env);
    // Set slot cap to baseline.usedSlots + 1 so exactly 1 slot is open.
    const base = defaultPlatformConfig();
    await updatePlatformConfig(
      "founding_test_admin",
      { ...base, foundingOffer: { ...base.foundingOffer, enabled: true, maxSlots: baseline.usedSlots + 1 } },
      sql,
    );

    const nowIso = "2026-12-10T12:00:00.000Z";
    await sql("bw_businesses").insert([
      {
        id: foundingBizId,
        owner_id: `fm-test-1-${foundingBizId}`,
        data: JSON.stringify({ name: "Founding Alpha", stateCode: "27" }),
        next_invoice: 1,
        next_quotation: 1,
        created_at: nowIso,
      },
      {
        id: candidateBizId,
        owner_id: `fm-test-2-${candidateBizId}`,
        data: JSON.stringify({ name: "Candidate Beta", stateCode: "27" }),
        next_invoice: 1,
        next_quotation: 1,
        created_at: nowIso,
      },
      {
        id: veteranBizId,
        owner_id: `fm-test-3-${veteranBizId}`,
        data: JSON.stringify({ name: "Veteran Gamma", stateCode: "27" }),
        next_invoice: 1,
        next_quotation: 1,
        created_at: nowIso,
      },
    ]);

    // Before filling the last slot, candidate is eligible for founding pricing.
    assert.equal(await resolvePricingTier(sql, candidateBizId, env), "founding");

    // Fill the remaining slot with foundingBizId's first monthly founding order.
    await sql("bw_pro_orders").insert({
      id: order1Id,
      business_id: foundingBizId,
      provider_name: "cashfree",
      gateway_environment: env,
      request_key: `rk-${order1Id}`,
      provider_order_id: `po-${order1Id}`,
      payment_id: `pay-${order1Id}`,
      cadence: "monthly",
      status: "paid",
      total_paise: 17582,
      refunded_paise: 0,
      snapshot: JSON.stringify({ pricingTier: "founding" }),
      service_start: nowIso,
      service_end: "2027-01-10T12:00:00.000Z",
      captured_at: nowIso,
      created_at: nowIso,
      checked_at: nowIso,
    });

    const afterFilled = await getFoundingOfferAvailability(sql, env);
    assert.equal(afterFilled.availableSlots, 0);
    assert.equal(afterFilled.slotsOpen, false);

    // New buyer gets standard pricing once slots are full.
    assert.equal(await resolvePricingTier(sql, candidateBizId, env), "standard");
    // Existing founding member within first 12 months keeps founding rate for remaining months of year 1.
    assert.equal(await resolvePricingTier(sql, foundingBizId, env), "founding");

    // After 12 paid months (yearly order), renewal transitions to standard pricing (no lifetime discount).
    await sql("bw_pro_orders").insert({
      id: orderVeteranId,
      business_id: veteranBizId,
      provider_name: "cashfree",
      gateway_environment: env,
      request_key: `rk-${orderVeteranId}`,
      provider_order_id: `po-${orderVeteranId}`,
      payment_id: `pay-${orderVeteranId}`,
      cadence: "yearly",
      status: "paid",
      total_paise: 176882,
      refunded_paise: 0,
      snapshot: JSON.stringify({ pricingTier: "founding" }),
      service_start: nowIso,
      service_end: "2027-12-10T12:00:00.000Z",
      captured_at: nowIso,
      created_at: nowIso,
      checked_at: nowIso,
    });
    assert.equal(await resolvePricingTier(sql, veteranBizId, env), "standard");

    // Public supporter recognition defaults to OFF, non-members get 403, members can toggle cleanly.
    const foundingRow = await sql("bw_businesses").where("id", foundingBizId).first();
    const candidateRow = await sql("bw_businesses").where("id", candidateBizId).first();

    const foundingStatus = await getFoundingMemberStatus(foundingRow, sql, env);
    assert.equal(foundingStatus.isFoundingMember, true);
    assert.equal(foundingStatus.earlyAccessEnabled, true);
    assert.equal(foundingStatus.publicRecognitionOptIn, false);

    const nonMemberStatus = await getFoundingMemberStatus(candidateRow, sql, env);
    assert.equal(nonMemberStatus.isFoundingMember, false);
    assert.equal(nonMemberStatus.publicRecognitionOptIn, false);

    await assert.rejects(
      () => setFoundingRecognitionOptIn(candidateBizId, true, sql, new Date(nowIso), env),
      /Only Founding Members can update/,
    );

    const optedIn = await setFoundingRecognitionOptIn(foundingBizId, true, sql, new Date(nowIso), env);
    assert.equal(optedIn.publicRecognitionOptIn, true);

    // Public list includes only verified opted-in Founding Members and returns only businessName.
    const spoofedNonMemberId = randomUUID();
    await sql("bw_businesses").insert({
      id: spoofedNonMemberId,
      owner_id: `fm-test-spoof-${spoofedNonMemberId}`,
      data: JSON.stringify({
        name: "Spoofed Non-Member",
        stateCode: "27",
        gstin: "27ABCDE1234F1Z5",
        _foundingMember: { active: false, publicRecognitionOptIn: true },
      }),
      next_invoice: 1,
      next_quotation: 1,
      created_at: nowIso,
    });
    try {
      const publicWhileOptedIn = await listPublicFoundingSupporters(sql, env);
      const alphaEntry = publicWhileOptedIn.supporters.find((s) => s.businessName === "Founding Alpha");
      assert.ok(alphaEntry, "Opted-in verified Founding Member should appear in public list");
      assert.deepEqual(Object.keys(alphaEntry), ["businessName"]);
      assert.equal(
        publicWhileOptedIn.supporters.some((s) => s.businessName === "Veteran Gamma"),
        false,
        "Verified Founding Member with default opt-in OFF must not appear",
      );
      assert.equal(
        publicWhileOptedIn.supporters.some((s) => s.businessName === "Candidate Beta"),
        false,
        "Non-Founding Member must not appear",
      );
      assert.equal(
        publicWhileOptedIn.supporters.some((s) => s.businessName === "Spoofed Non-Member"),
        false,
        "Unverified business with publicRecognitionOptIn flag must not appear",
      );

      const optedOut = await setFoundingRecognitionOptIn(foundingBizId, false, sql, new Date(nowIso), env);
      assert.equal(optedOut.publicRecognitionOptIn, false);

      const publicAfterOptOut = await listPublicFoundingSupporters(sql, env);
      assert.equal(
        publicAfterOptOut.supporters.some((s) => s.businessName === "Founding Alpha"),
        false,
        "Founding Member who opted out must be removed from public list",
      );
    } finally {
      await sql("bw_businesses").where("id", spoofedNonMemberId).delete();
    }

    const auditRows = (await sql("bw_admin_audit_logs").where("actor_id", "founding_test_admin").select("id")) as { id: string }[];
    createdAuditIds.push(...auditRows.map((r) => r.id));
  } finally {
    await sql("bw_pro_orders").whereIn("id", [order1Id, orderVeteranId]).delete();
    await sql("bw_businesses").whereIn("id", [foundingBizId, candidateBizId, veteranBizId]).delete();
    if (existingConfig) {
      await sql("bw_platform_config").where({ id: "default" }).update(existingConfig);
    } else {
      await sql("bw_platform_config").where({ id: "default" }).delete();
    }
    if (createdAuditIds.length > 0) {
      await sql("bw_admin_audit_logs").whereIn("id", createdAuditIds).delete();
    }
    await sql.destroy();
  }
});
