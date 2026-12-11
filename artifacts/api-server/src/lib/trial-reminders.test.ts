import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { sql } from "../db/connection";
import { ensureTrialReminderSchema } from "../db/trial-reminder-schema";
import { createProTrial } from "./plan-entitlements";
import { getEmailSenderConfig } from "./resend-email";
import {
  buildTrialReminderUnsubscribeUrl,
  createTrialReminderUnsubscribeToken,
  determineTrialReminderKind,
  getEmailNotificationPreferences,
  processTrialReminderEmails,
  renderTrialReminderEmail,
  setTrialReminderEmailPreference,
  verifyTrialReminderUnsubscribeToken,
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

test("renderTrialReminderEmail escapes business names, includes expiry date, Plans link, and unsubscribe headers", () => {
  const unsubscribeUrl = "https://vianeasy.com/api/email-preferences/unsubscribe?token=abc.def";
  const day5 = renderTrialReminderEmail({
    kind: "trial_day_5",
    businessName: 'A & B <script>alert(1)</script> Traders',
    trialEndsAt: "2026-12-08T00:00:00.000Z",
    plansUrl: "https://vianeasy.com/plans",
    settingsUrl: "https://vianeasy.com/settings",
    unsubscribeUrl,
  });
  assert.match(day5.subject, /2 days left/);
  assert.ok(!day5.html.includes("<script>"));
  assert.ok(day5.html.includes("&lt;script&gt;"));
  assert.match(day5.html, /8 December 2026/);
  assert.match(day5.html, /₹149\/month/);
  assert.match(day5.html, /No automatic charges/);
  assert.ok(day5.html.includes(unsubscribeUrl));
  assert.ok(day5.text.includes(unsubscribeUrl));
  assert.equal(day5.headers?.["List-Unsubscribe"], `<${unsubscribeUrl}>`);
  assert.equal(day5.headers?.["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");

  const day7 = renderTrialReminderEmail({
    kind: "trial_day_7",
    businessName: "Sunrise Hardware",
    trialEndsAt: "2026-12-08T00:00:00.000Z",
    plansUrl: "https://vianeasy.com/plans",
    settingsUrl: "https://vianeasy.com/settings",
    unsubscribeUrl: null,
  });
  assert.match(day7.subject, /Final day/);
  assert.match(day7.html, /8 December 2026/);
  assert.match(day7.text, /https:\/\/vianeasy\.com\/plans/);
  assert.match(day7.text, /https:\/\/vianeasy\.com\/settings/);
  assert.equal(day7.headers, undefined);
});

test("signed unsubscribe tokens verify cleanly and reject tampering or wrong secrets", () => {
  const secret = "test-unsubscribe-secret-value";
  const businessId = randomUUID();
  const token = createTrialReminderUnsubscribeToken(businessId, secret);
  assert.ok(token);
  assert.deepEqual(verifyTrialReminderUnsubscribeToken(token, secret), { businessId });
  assert.equal(verifyTrialReminderUnsubscribeToken(token, "different-secret"), null);
  assert.equal(verifyTrialReminderUnsubscribeToken(`${token}x`, secret), null);
  assert.equal(verifyTrialReminderUnsubscribeToken("not-a-valid-token", secret), null);

  const url = buildTrialReminderUnsubscribeUrl(businessId, {
    appBaseUrl: "https://vianeasy.com/",
    secret,
  });
  assert.ok(url?.startsWith("https://vianeasy.com/api/email-preferences/unsubscribe?token="));
});

test("getEmailSenderConfig validates sender addresses and rejects header injection", () => {
  const prevFrom = process.env.EMAIL_FROM;
  const prevReplyTo = process.env.EMAIL_REPLY_TO;
  try {
    process.env.EMAIL_FROM = "VianEasy Billing <billing@vianeasy.com>";
    process.env.EMAIL_REPLY_TO = "support@vianeasy.com";
    const cfg = getEmailSenderConfig();
    assert.equal(cfg.from, "VianEasy Billing <billing@vianeasy.com>");
    assert.equal(cfg.replyTo, "support@vianeasy.com");

    process.env.EMAIL_FROM = "bad@example.com\r\nBcc: evil@example.com";
    assert.throws(() => getEmailSenderConfig(), /line breaks/);

    process.env.EMAIL_FROM = "not-an-email";
    assert.throws(() => getEmailSenderConfig(), /valid email address/);
  } finally {
    if (prevFrom === undefined) delete process.env.EMAIL_FROM;
    else process.env.EMAIL_FROM = prevFrom;
    if (prevReplyTo === undefined) delete process.env.EMAIL_REPLY_TO;
    else process.env.EMAIL_REPLY_TO = prevReplyTo;
  }
});

test("processTrialReminderEmails deduplicates per business & trial period, honors opt-out, and retries after failure", async () => {
  await ensureTrialReminderSchema(sql);
  const start = new Date("2026-12-01T00:00:00.000Z");
  const day5Now = new Date(start.getTime() + 120 * HOUR_MS);
  const day7Now = new Date(start.getTime() + 156 * HOUR_MS);
  const bizId = randomUUID();
  const ownerId = `test-owner-${bizId}`;
  const trialPeriod1 = createProTrial(start);
  const unsubscribeSecret = "unit-test-secret";

  await sql("bw_businesses").insert({
    id: bizId,
    owner_id: ownerId,
    data: JSON.stringify({
      name: "Reminder Test Business",
      email: "owner@example.com",
      _trial: trialPeriod1,
    }),
    next_invoice: 1,
    next_quotation: 1,
    created_at: start.toISOString(),
  });

  try {
    const sentPayloads: Array<{
      to: string;
      subject: string;
      idempotencyKey?: string;
      headers?: Record<string, string>;
    }> = [];
    const resolveEmail = async (oid: string) => (oid === ownerId ? "owner@example.com" : null);

    // 1. Dry-run reports eligible without sending
    const dry = await processTrialReminderEmails({
      now: day5Now,
      dryRun: true,
      resolveEmail,
      unsubscribeSecret,
      sendEmail: async () => {
        throw new Error("sendEmail must not be called in dryRun");
      },
    });
    const dryHit = dry.results.find((r) => r.businessId === bizId);
    assert.equal(dryHit?.outcome, "dry_run");
    assert.equal(dryHit?.kind, "trial_day_5");
    assert.equal(dryHit?.trialEndsAt, trialPeriod1.endsAt);

    // 2. Transient failure is recorded as failed so the next pass retries
    const failed = await processTrialReminderEmails({
      now: day5Now,
      resolveEmail,
      unsubscribeSecret,
      sendEmail: async () => {
        throw new Error("Simulated Resend 503");
      },
    });
    const failedHit = failed.results.find((r) => r.businessId === bizId);
    assert.equal(failedHit?.outcome, "failed");

    // 3. Retry succeeds, records status=sent with trial_ends_at and sends unsubscribe headers
    const sent = await processTrialReminderEmails({
      now: day5Now,
      resolveEmail,
      unsubscribeSecret,
      sendEmail: async (payload) => {
        sentPayloads.push({
          to: payload.to,
          subject: payload.subject,
          idempotencyKey: payload.idempotencyKey,
          headers: payload.headers,
        });
        return { id: "re_test_day5_001" };
      },
    });
    const sentHit = sent.results.find((r) => r.businessId === bizId);
    assert.equal(sentHit?.outcome, "sent");
    assert.equal(sentHit?.messageId, "re_test_day5_001");
    assert.equal(sentPayloads.length, 1);
    assert.equal(sentPayloads[0]?.idempotencyKey, `vianeasy-${bizId}-${trialPeriod1.endsAt}-trial_day_5`);
    assert.ok(sentPayloads[0]?.headers?.["List-Unsubscribe"]?.includes("/api/email-preferences/unsubscribe?token="));

    // 4. Repeat run on day 5 skips already-sent business for the same trial period
    const repeat = await processTrialReminderEmails({
      now: day5Now,
      resolveEmail,
      unsubscribeSecret,
      sendEmail: async () => {
        throw new Error("Should not resend day 5");
      },
    });
    const repeatHit = repeat.results.find((r) => r.businessId === bizId);
    assert.equal(repeatHit?.outcome, "skipped_already_sent");

    // 5. Unsubscribing suppresses day 7 reminder cleanly
    const unsubPrefs = await setTrialReminderEmailPreference(bizId, false, "email_link", sql, day7Now);
    assert.equal(unsubPrefs.trialReminderEmails, false);

    const optedOutRun = await processTrialReminderEmails({
      now: day7Now,
      resolveEmail,
      unsubscribeSecret,
      sendEmail: async () => {
        throw new Error("Should not send to opted-out business");
      },
    });
    const optedOutHit = optedOutRun.results.find((r) => r.businessId === bizId);
    assert.equal(optedOutHit?.outcome, "skipped_opted_out");
    assert.ok(optedOutRun.skippedOptedOut >= 1);

    // 6. Re-enabling in Settings allows day 7 reminder to be sent once
    const reenabled = await setTrialReminderEmailPreference(bizId, true, "settings", sql, day7Now);
    assert.equal(reenabled.trialReminderEmails, true);
    const reloadedRow = await sql("bw_businesses").where({ id: bizId }).first();
    assert.equal(getEmailNotificationPreferences(JSON.parse(reloadedRow.data)).trialReminderEmails, true);

    const day7 = await processTrialReminderEmails({
      now: day7Now,
      resolveEmail,
      unsubscribeSecret,
      sendEmail: async (payload) => {
        sentPayloads.push({
          to: payload.to,
          subject: payload.subject,
          idempotencyKey: payload.idempotencyKey,
          headers: payload.headers,
        });
        return { id: "re_test_day7_001" };
      },
    });
    const day7Hit = day7.results.find((r) => r.businessId === bizId);
    assert.equal(day7Hit?.outcome, "sent");
    assert.equal(day7Hit?.kind, "trial_day_7");
    assert.equal(sentPayloads.length, 2);

    // 7. A distinct trial period for the same business is tracked independently
    const start2 = new Date("2027-01-01T00:00:00.000Z");
    const trialPeriod2 = createProTrial(start2);
    const day5Now2 = new Date(start2.getTime() + 120 * HOUR_MS);
    const currentBiz = await sql("bw_businesses").where({ id: bizId }).first();
    const updatedData = { ...JSON.parse(currentBiz.data), _trial: trialPeriod2 };
    await sql("bw_businesses").where({ id: bizId }).update({ data: JSON.stringify(updatedData) });

    const period2Run = await processTrialReminderEmails({
      now: day5Now2,
      resolveEmail,
      unsubscribeSecret,
      sendEmail: async (payload) => {
        sentPayloads.push({
          to: payload.to,
          subject: payload.subject,
          idempotencyKey: payload.idempotencyKey,
          headers: payload.headers,
        });
        return { id: "re_test_period2_day5" };
      },
    });
    const period2Hit = period2Run.results.find((r) => r.businessId === bizId);
    assert.equal(period2Hit?.outcome, "sent");
    assert.equal(period2Hit?.trialEndsAt, trialPeriod2.endsAt);
    assert.equal(sentPayloads.length, 3);
  } finally {
    await sql("bw_trial_reminder_emails").where({ business_id: bizId }).del();
    await sql("bw_businesses").where({ id: bizId }).del();
  }
});
