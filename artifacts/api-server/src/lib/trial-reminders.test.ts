import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { sql } from "../db/connection";
import { ensureTrialReminderSchema } from "../db/trial-reminder-schema";
import { createProTrial } from "./plan-entitlements";
import {
  determineTrialReminderKind,
  processTrialReminderEmails,
  renderTrialReminderEmail,
} from "./trial-reminders";

const HOUR_MS = 60 * 60 * 1000;

test("determineTrialReminderKind triggers day 5 (24-72h left) and day 7 (0-24h left) only for active trials", () => {
  const start = new Date("2026-12-01T00:00:00.000Z");
  const trial = createProTrial(start);
  const trialData = { name: "Acme Traders", _trial: trial };

  // Day 1 (144h left): too early
  assert.equal(determineTrialReminderKind(trialData, new Date(start.getTime() + 24 * HOUR_MS)), null);
  // Day 3 (96h left): too early
  assert.equal(determineTrialReminderKind(trialData, new Date(start.getTime() + 72 * HOUR_MS)), null);
  // Day 5 (48h left): trial_day_5
  assert.equal(
    determineTrialReminderKind(trialData, new Date(start.getTime() + 120 * HOUR_MS))?.kind,
    "trial_day_5",
  );
  // Day 7 (12h left): trial_day_7
  assert.equal(
    determineTrialReminderKind(trialData, new Date(start.getTime() + 156 * HOUR_MS))?.kind,
    "trial_day_7",
  );
  // Expired (after 7 days): null
  assert.equal(determineTrialReminderKind(trialData, new Date(start.getTime() + 169 * HOUR_MS)), null);

  // Paid Pro active during trial window must NOT receive trial reminders
  const paidProData = {
    ...trialData,
    _subscription: {
      status: "active",
      plan: "pro",
      environment: process.env.CASHFREE_ENVIRONMENT ?? "sandbox",
      currentPeriodStart: "2026-12-01T00:00:00.000Z",
      currentPeriodEnd: "2027-01-01T00:00:00.000Z",
    },
  };
  assert.equal(
    determineTrialReminderKind(paidProData, new Date(start.getTime() + 156 * HOUR_MS)),
    null,
  );
  assert.equal(
    determineTrialReminderKind(
      { ...trialData, _billing: { cancelledAt: new Date(start.getTime() + 24 * HOUR_MS).toISOString() } },
      new Date(start.getTime() + 120 * HOUR_MS),
    ),
    null,
  );
});

test("renderTrialReminderEmail escapes business names and includes accurate Founding Member and no-auto-charge copy", () => {
  const day5 = renderTrialReminderEmail({
    kind: "trial_day_5",
    businessName: 'A & B <script>alert(1)</script> Traders',
    trialEndsAt: "2026-12-08T00:00:00.000Z",
    plansUrl: "https://vianeasy.com/plans",
  });
  assert.match(day5.subject, /2 days left/);
  assert.ok(!day5.html.includes("<script>"));
  assert.ok(day5.html.includes("&lt;script&gt;"));
  assert.match(day5.html, /₹149\/month/);
  assert.match(day5.html, /No automatic charges/);

  const day7 = renderTrialReminderEmail({
    kind: "trial_day_7",
    businessName: "Sunrise Hardware",
    trialEndsAt: "2026-12-08T00:00:00.000Z",
    plansUrl: "https://vianeasy.com/plans",
  });
  assert.match(day7.subject, /Final day/);
  assert.match(day7.text, /https:\/\/vianeasy\.com\/plans/);
});

test("processTrialReminderEmails sends once per business/kind, supports dryRun, and retries after transient failure", async () => {
  await ensureTrialReminderSchema(sql);
  const start = new Date("2026-12-01T00:00:00.000Z");
  const day5Now = new Date(start.getTime() + 120 * HOUR_MS);
  const day7Now = new Date(start.getTime() + 156 * HOUR_MS);
  const bizId = randomUUID();
  const ownerId = `test-owner-${bizId}`;

  await sql("bw_businesses").insert({
    id: bizId,
    owner_id: ownerId,
    data: JSON.stringify({
      name: "Reminder Test Business",
      email: "owner@example.com",
      _trial: createProTrial(start),
    }),
    next_invoice: 1,
    next_quotation: 1,
    created_at: start.toISOString(),
  });

  try {
    const sentPayloads: Array<{ to: string; subject: string }> = [];
    const resolveEmail = async (oid: string) => (oid === ownerId ? "owner@example.com" : null);

    // 1. Dry-run reports eligible without sending
    const dry = await processTrialReminderEmails({
      now: day5Now,
      dryRun: true,
      resolveEmail,
      sendEmail: async () => {
        throw new Error("sendEmail must not be called in dryRun");
      },
    });
    const dryHit = dry.results.find((r) => r.businessId === bizId);
    assert.equal(dryHit?.outcome, "dry_run");
    assert.equal(dryHit?.kind, "trial_day_5");

    // 2. Transient failure is recorded as failed so the next pass retries
    const failed = await processTrialReminderEmails({
      now: day5Now,
      resolveEmail,
      sendEmail: async () => {
        throw new Error("Simulated Resend 503");
      },
    });
    const failedHit = failed.results.find((r) => r.businessId === bizId);
    assert.equal(failedHit?.outcome, "failed");

    // 3. Retry succeeds and records status=sent
    const sent = await processTrialReminderEmails({
      now: day5Now,
      resolveEmail,
      sendEmail: async (payload) => {
        sentPayloads.push({ to: payload.to, subject: payload.subject });
        return { id: "re_test_day5_001" };
      },
    });
    const sentHit = sent.results.find((r) => r.businessId === bizId);
    assert.equal(sentHit?.outcome, "sent");
    assert.equal(sentHit?.messageId, "re_test_day5_001");
    assert.equal(sentPayloads.length, 1);

    // 4. Repeat run on day 5 skips already-sent business
    const repeat = await processTrialReminderEmails({
      now: day5Now,
      resolveEmail,
      sendEmail: async () => {
        throw new Error("Should not resend day 5");
      },
    });
    const repeatHit = repeat.results.find((r) => r.businessId === bizId);
    assert.equal(repeatHit?.outcome, "skipped_already_sent");

    // 5. Day 7 sends the final-day reminder once
    const day7 = await processTrialReminderEmails({
      now: day7Now,
      resolveEmail,
      sendEmail: async (payload) => {
        sentPayloads.push({ to: payload.to, subject: payload.subject });
        return { id: "re_test_day7_001" };
      },
    });
    const day7Hit = day7.results.find((r) => r.businessId === bizId);
    assert.equal(day7Hit?.outcome, "sent");
    assert.equal(day7Hit?.kind, "trial_day_7");
    assert.equal(sentPayloads.length, 2);
  } finally {
    await sql("bw_trial_reminder_emails").where({ business_id: bizId }).del();
    await sql("bw_businesses").where({ id: bizId }).del();
  }
});
