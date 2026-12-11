import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { clerkClient } from "@clerk/express";
import type { Knex } from "knex";
import { sql } from "../db/connection";
import { BillingError } from "./billing-math";
import { logger } from "./logger";
import { resolveEntitlement } from "./plan-entitlements";
import { getEmailSenderConfig, isResendConfigured, sendResendEmail, type EmailSender } from "./resend-email";

export type TrialReminderKind = "trial_day_5" | "trial_day_7";

export interface StoredEmailNotificationPreferences {
  trialReminderEmails?: boolean;
  updatedAt?: string;
  unsubscribedVia?: "email_link" | "settings";
}

export interface EmailNotificationPreferences {
  trialReminderEmails: boolean;
  updatedAt: string | null;
}

export interface TrialReminderCandidate {
  businessId: string;
  businessName: string;
  ownerId: string;
  kind: TrialReminderKind;
  trialEndsAt: string;
  recipientEmail: string | null;
}

export interface TrialReminderRunSummary {
  dryRun: boolean;
  checkedAt: string;
  scannedBusinesses: number;
  eligibleCount: number;
  sentCount: number;
  skippedAlreadySent: number;
  skippedOptedOut: number;
  skippedMissingEmail: number;
  failedCount: number;
  results: Array<{
    businessId: string;
    businessName: string;
    kind: TrialReminderKind;
    trialEndsAt: string;
    recipientEmail: string | null;
    outcome:
      | "sent"
      | "dry_run"
      | "skipped_already_sent"
      | "skipped_opted_out"
      | "skipped_missing_email"
      | "failed";
    messageId?: string;
    error?: string;
  }>;
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_5_MAX_HOURS = 72; // Between 24h and 72h left in the 7-day trial (Day 5–6)
const DAY_7_MAX_HOURS = 24; // Final 24h of the 7-day trial (Day 7)

export function getEmailNotificationPreferences(businessData: unknown): EmailNotificationPreferences {
  const record = businessData as { _notifications?: StoredEmailNotificationPreferences } | null | undefined;
  const prefs = record?._notifications;
  return {
    trialReminderEmails: prefs?.trialReminderEmails !== false,
    updatedAt: typeof prefs?.updatedAt === "string" && prefs.updatedAt ? prefs.updatedAt : null,
  };
}

export async function setTrialReminderEmailPreference(
  businessId: string,
  enabled: boolean,
  via: "settings" | "email_link",
  db: Knex = sql,
  now: Date = new Date(),
): Promise<EmailNotificationPreferences> {
  return db.transaction(async (trx) => {
    const row = (await trx("bw_businesses").where("id", businessId).forUpdate().first()) as
      | { id: string; data: string }
      | undefined;
    if (!row) throw new BillingError("Business not found.", 404);

    const data = JSON.parse(row.data) as Record<string, unknown>;
    const existing = (data._notifications as StoredEmailNotificationPreferences | undefined) ?? {};
    const updatedAt = now.toISOString();
    const nextPrefs: StoredEmailNotificationPreferences = {
      ...existing,
      trialReminderEmails: Boolean(enabled),
      updatedAt,
      unsubscribedVia: enabled ? undefined : via,
    };
    data._notifications = nextPrefs;

    await trx("bw_businesses").where("id", businessId).update({ data: JSON.stringify(data) });
    return {
      trialReminderEmails: Boolean(enabled),
      updatedAt,
    };
  });
}

function resolveUnsubscribeSecret(explicitSecret?: string): string | null {
  const candidate =
    explicitSecret?.trim() ||
    process.env.EMAIL_UNSUBSCRIBE_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim() ||
    "";
  return candidate.length > 0 ? candidate : null;
}

export function createTrialReminderUnsubscribeToken(businessId: string, secret?: string): string | null {
  const signingSecret = resolveUnsubscribeSecret(secret);
  if (!signingSecret || !businessId.trim()) return null;
  const payload = Buffer.from(
    JSON.stringify({ v: 1, b: businessId.trim(), k: "trial_reminders" }),
    "utf8",
  ).toString("base64url");
  const sig = createHmac("sha256", signingSecret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyTrialReminderUnsubscribeToken(
  token: string,
  secret?: string,
): { businessId: string } | null {
  const signingSecret = resolveUnsubscribeSecret(secret);
  if (!signingSecret || typeof token !== "string") return null;
  const parts = token.trim().split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  const expectedSig = createHmac("sha256", signingSecret).update(payload).digest("base64url");
  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      v?: unknown;
      b?: unknown;
      k?: unknown;
    };
    if (parsed.v !== 1 || parsed.k !== "trial_reminders" || typeof parsed.b !== "string" || !parsed.b.trim()) {
      return null;
    }
    return { businessId: parsed.b.trim() };
  } catch {
    return null;
  }
}

export function buildAppPublicBaseUrl(overrideBaseUrl?: string): string {
  const raw = overrideBaseUrl?.trim() || process.env.APP_PUBLIC_URL?.trim() || "https://vianeasy.com";
  return raw.replace(/\/+$/, "");
}

export function buildTrialReminderUnsubscribeUrl(
  businessId: string,
  options?: { appBaseUrl?: string; secret?: string },
): string | null {
  const token = createTrialReminderUnsubscribeToken(businessId, options?.secret);
  if (!token) return null;
  const baseUrl = buildAppPublicBaseUrl(options?.appBaseUrl);
  return `${baseUrl}/api/email-preferences/unsubscribe?token=${encodeURIComponent(token)}`;
}

export function determineTrialReminderKind(
  businessData: unknown,
  now = new Date(),
): { kind: TrialReminderKind; trialEndsAt: string } | null {
  const entitlement = resolveEntitlement(businessData, now);
  if (entitlement.entitlementStatus !== "trialing" || !entitlement.trialEndsAt) {
    return null;
  }
  const endMs = Date.parse(entitlement.trialEndsAt);
  if (!Number.isFinite(endMs)) return null;
  const hoursLeft = (endMs - now.getTime()) / HOUR_MS;
  if (hoursLeft <= 0 || hoursLeft > DAY_5_MAX_HOURS) return null;
  if (hoursLeft <= DAY_7_MAX_HOURS) {
    return { kind: "trial_day_7", trialEndsAt: entitlement.trialEndsAt };
  }
  return { kind: "trial_day_5", trialEndsAt: entitlement.trialEndsAt };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatTrialEndDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

export function renderTrialReminderEmail(params: {
  kind: TrialReminderKind;
  businessName: string;
  trialEndsAt: string;
  plansUrl?: string;
  settingsUrl?: string;
  unsubscribeUrl?: string | null;
}): { subject: string; html: string; text: string; headers?: Record<string, string> } {
  const baseUrl = buildAppPublicBaseUrl();
  const resolvedPlansUrl = params.plansUrl?.trim() || `${baseUrl}/plans`;
  const resolvedSettingsUrl = params.settingsUrl?.trim() || `${baseUrl}/settings`;
  const resolvedUnsubscribeUrl = params.unsubscribeUrl?.trim() || null;
  const safeName = escapeHtml(params.businessName || "your business");
  const endDateLabel = formatTrialEndDate(params.trialEndsAt);
  const isFinalDay = params.kind === "trial_day_7";

  const subject = isFinalDay
    ? "Final day of your VianEasy Pro trial"
    : "2 days left in your VianEasy Pro trial";

  const headline = isFinalDay
    ? `Your VianEasy Pro trial ends today (${endDateLabel})`
    : `2 days left in your VianEasy Pro trial`;

  const leadParagraph = isFinalDay
    ? `Your 7-day Pro trial for ${params.businessName || "your business"} ends on ${endDateLabel}. If you want to keep 200 invoices & 200 quotations per month, Classic & Compact templates, and unbranded GST documents, you can upgrade to Pro anytime on your Plans page.`
    : `Your 7-day Pro trial for ${params.businessName || "your business"} ends on ${endDateLabel}. You still have 2 days to explore Classic & Compact templates, unbranded GST documents, and the 200-document monthly Pro allowance.`;

  const footerPreferencesHtml = resolvedUnsubscribeUrl
    ? `<div style="margin-top:8px;">
        <a href="${escapeHtml(resolvedUnsubscribeUrl)}" style="color:#52667a;text-decoration:underline;">Unsubscribe from trial reminder emails</a>
        &nbsp;·&nbsp;
        <a href="${escapeHtml(resolvedSettingsUrl)}" style="color:#52667a;text-decoration:underline;">Manage notification settings</a>
      </div>`
    : `<div style="margin-top:8px;">
        <a href="${escapeHtml(resolvedSettingsUrl)}" style="color:#52667a;text-decoration:underline;">Manage email notification preferences in Settings</a>
      </div>`;

  const html = `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:0;background-color:#f4f8fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#102333;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f8fb;padding:28px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border:1px solid #d9e6f0;border-radius:12px;overflow:hidden;">
            <tr>
              <td style="background-color:#0467A4;padding:20px 28px;color:#ffffff;">
                <div style="font-size:20px;font-weight:700;letter-spacing:-0.02em;">VianEasy</div>
                <div style="font-size:12px;opacity:0.88;margin-top:2px;">GST Billing Made Simple.</div>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h1 style="margin:0 0 12px 0;font-size:22px;line-height:1.3;color:#102333;">${escapeHtml(headline)}</h1>
                <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#334e68;">
                  ${escapeHtml(leadParagraph)}
                </p>
                <div style="background-color:#f2f8fc;border:1px solid #cce2f2;border-radius:8px;padding:16px;margin:20px 0;">
                  <div style="font-size:13px;font-weight:700;color:#06375C;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:8px;">Founding Member Offer (First Year)</div>
                  <div style="font-size:14px;line-height:1.6;color:#102333;">
                    • <strong>Pro Monthly:</strong> ₹149/month + 18% GST (standard ₹199/month)<br/>
                    • <strong>Pro Annual:</strong> ₹1,499/year + 18% GST (standard ₹1,999/year)<br/>
                    • 200 invoices &amp; 200 quotations per month, Classic &amp; Compact templates, no VianEasy branding
                  </div>
                </div>
                <p style="margin:0 0 22px 0;text-align:left;">
                  <a href="${escapeHtml(resolvedPlansUrl)}" style="display:inline-block;background-color:#0467A4;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:8px;">
                    Review Pro Plans →
                  </a>
                </p>
                <p style="margin:0 0 12px 0;font-size:13px;line-height:1.6;color:#52667a;">
                  <strong>No automatic charges:</strong> When your trial ends, ${safeName} moves automatically to the Free plan (10 invoices and 10 quotations per calendar month). All existing invoices, quotations and customer records remain accessible and keep their saved appearance.
                </p>
                <p style="margin:0;font-size:13px;line-height:1.6;color:#52667a;">
                  Questions? Reply directly to this email or write to <a href="mailto:hello@viantechnovations.com" style="color:#0467A4;">hello@viantechnovations.com</a>.
                </p>
              </td>
            </tr>
            <tr>
              <td style="border-top:1px solid #e6eff6;padding:16px 28px;font-size:12px;color:#6b7c8f;">
                <div>VianEasy is operated by VIAN TECHNOVATIONS LLP · Pune, Maharashtra</div>
                ${footerPreferencesHtml}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const textLines = [
    headline,
    "",
    leadParagraph,
    "",
    "Founding Member Offer (First Year):",
    "- Pro Monthly: Rs 149/month + 18% GST (standard Rs 199/month)",
    "- Pro Annual: Rs 1,499/year + 18% GST (standard Rs 1,999/year)",
    "- 200 invoices & 200 quotations per month, Classic & Compact templates, no VianEasy branding",
    "",
    `Review Pro Plans: ${resolvedPlansUrl}`,
    "",
    "No automatic charges: when your trial ends, your workspace moves automatically to the Free plan (10 invoices and 10 quotations per calendar month). All existing documents remain accessible.",
    "",
    "Need help? Reply to this email or contact hello@viantechnovations.com.",
    "VianEasy is operated by VIAN TECHNOVATIONS LLP, Pune, Maharashtra.",
  ];

  if (resolvedUnsubscribeUrl) {
    textLines.push("", `Unsubscribe from trial reminders: ${resolvedUnsubscribeUrl}`);
  }
  textLines.push(`Manage notification preferences: ${resolvedSettingsUrl}`);

  const headers = resolvedUnsubscribeUrl
    ? {
        "List-Unsubscribe": `<${resolvedUnsubscribeUrl}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      }
    : undefined;

  return { subject, html, text: textLines.join("\n"), headers };
}

export type OwnerEmailResolver = (ownerId: string, businessData: Record<string, unknown>) => Promise<string | null>;

function cleanEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().toLowerCase();
  if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return null;
  return trimmed;
}

export async function resolveOwnerEmail(
  ownerId: string,
  businessData: Record<string, unknown>,
): Promise<string | null> {
  if (process.env.CLERK_SECRET_KEY) {
    try {
      const user = await clerkClient.users.getUser(ownerId);
      const primary = user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId)?.emailAddress
        ?? user.emailAddresses[0]?.emailAddress;
      const valid = cleanEmail(primary);
      if (valid) return valid;
    } catch (err) {
      logger.warn({ err, ownerId }, "Clerk user lookup failed for trial reminder; falling back to business email");
    }
  }
  return cleanEmail(businessData.email);
}

export async function processTrialReminderEmails(options?: {
  db?: Knex;
  now?: Date;
  dryRun?: boolean;
  sendEmail?: EmailSender;
  resolveEmail?: OwnerEmailResolver;
  plansUrl?: string;
  appBaseUrl?: string;
  unsubscribeSecret?: string;
}): Promise<TrialReminderRunSummary> {
  const db = options?.db ?? sql;
  const now = options?.now ?? new Date();
  const dryRun = Boolean(options?.dryRun);
  const sendEmail = options?.sendEmail ?? sendResendEmail;
  const resolveEmail = options?.resolveEmail ?? resolveOwnerEmail;
  const baseUrl = buildAppPublicBaseUrl(options?.appBaseUrl);

  const hasReminderTable = await db.schema.hasTable("bw_trial_reminder_emails");
  if (!hasReminderTable) {
    throw new Error("bw_trial_reminder_emails table is missing; run db:setup or apply hostinger/schema.sql first.");
  }

  const hasTrialEndsAtCol = await db.schema.hasColumn("bw_trial_reminder_emails", "trial_ends_at");
  const businesses = await db("bw_businesses").select("id", "owner_id", "data");
  const existingRows = hasTrialEndsAtCol
    ? await db("bw_trial_reminder_emails").select("id", "business_id", "trial_ends_at", "reminder_kind", "status")
    : await db("bw_trial_reminder_emails").select("id", "business_id", "reminder_kind", "status");

  const existingByKey = new Map<string, { id: string; status: string }>();
  for (const row of existingRows) {
    const trialEndsAt = hasTrialEndsAtCol ? String(row.trial_ends_at ?? "") : "";
    existingByKey.set(`${row.business_id}:${trialEndsAt}:${row.reminder_kind}`, {
      id: String(row.id),
      status: String(row.status),
    });
  }

  const summary: TrialReminderRunSummary = {
    dryRun,
    checkedAt: now.toISOString(),
    scannedBusinesses: businesses.length,
    eligibleCount: 0,
    sentCount: 0,
    skippedAlreadySent: 0,
    skippedOptedOut: 0,
    skippedMissingEmail: 0,
    failedCount: 0,
    results: [],
  };

  for (const row of businesses) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(String(row.data)) as Record<string, unknown>;
    } catch {
      continue;
    }

    const match = determineTrialReminderKind(parsed, now);
    if (!match) continue;

    summary.eligibleCount++;
    const businessId = String(row.id);
    const ownerId = String(row.owner_id);
    const businessName = typeof parsed.name === "string" && parsed.name.trim() ? parsed.name.trim() : "your business";
    const dedupeKey = hasTrialEndsAtCol
      ? `${businessId}:${match.trialEndsAt}:${match.kind}`
      : `${businessId}::${match.kind}`;
    const prior = existingByKey.get(dedupeKey);

    if (prior?.status === "sent") {
      summary.skippedAlreadySent++;
      summary.results.push({
        businessId,
        businessName,
        kind: match.kind,
        trialEndsAt: match.trialEndsAt,
        recipientEmail: null,
        outcome: "skipped_already_sent",
      });
      continue;
    }

    const notificationPrefs = getEmailNotificationPreferences(parsed);
    if (!notificationPrefs.trialReminderEmails) {
      summary.skippedOptedOut++;
      summary.results.push({
        businessId,
        businessName,
        kind: match.kind,
        trialEndsAt: match.trialEndsAt,
        recipientEmail: null,
        outcome: "skipped_opted_out",
      });
      continue;
    }

    const recipientEmail = await resolveEmail(ownerId, parsed);
    if (!recipientEmail) {
      summary.skippedMissingEmail++;
      summary.results.push({
        businessId,
        businessName,
        kind: match.kind,
        trialEndsAt: match.trialEndsAt,
        recipientEmail: null,
        outcome: "skipped_missing_email",
      });
      continue;
    }

    if (dryRun) {
      summary.results.push({
        businessId,
        businessName,
        kind: match.kind,
        trialEndsAt: match.trialEndsAt,
        recipientEmail,
        outcome: "dry_run",
      });
      continue;
    }

    const unsubscribeUrl = buildTrialReminderUnsubscribeUrl(businessId, {
      appBaseUrl: baseUrl,
      secret: options?.unsubscribeSecret,
    });
    const rendered = renderTrialReminderEmail({
      kind: match.kind,
      businessName,
      trialEndsAt: match.trialEndsAt,
      plansUrl: options?.plansUrl ?? `${baseUrl}/plans`,
      settingsUrl: `${baseUrl}/settings`,
      unsubscribeUrl,
    });

    try {
      const sent = await sendEmail({
        to: recipientEmail,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        idempotencyKey: `vianeasy-${businessId}-${match.trialEndsAt}-${match.kind}`,
        headers: rendered.headers,
      });

      const sentAt = now.toISOString();
      if (prior) {
        await db("bw_trial_reminder_emails")
          .where({ id: prior.id })
          .update({
            recipient_email: recipientEmail,
            provider_message_id: sent.id,
            status: "sent",
            error_message: null,
            sent_at: sentAt,
          });
      } else {
        const record: Record<string, unknown> = {
          id: randomUUID(),
          business_id: businessId,
          reminder_kind: match.kind,
          recipient_email: recipientEmail,
          provider_message_id: sent.id,
          status: "sent",
          error_message: null,
          sent_at: sentAt,
        };
        if (hasTrialEndsAtCol) {
          record.trial_ends_at = match.trialEndsAt;
        }
        await db("bw_trial_reminder_emails").insert(record);
      }

      existingByKey.set(dedupeKey, { id: prior?.id ?? "sent", status: "sent" });
      summary.sentCount++;
      summary.results.push({
        businessId,
        businessName,
        kind: match.kind,
        trialEndsAt: match.trialEndsAt,
        recipientEmail,
        outcome: "sent",
        messageId: sent.id,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const sentAt = now.toISOString();
      if (prior) {
        await db("bw_trial_reminder_emails")
          .where({ id: prior.id })
          .update({
            recipient_email: recipientEmail,
            status: "failed",
            error_message: message.slice(0, 500),
            sent_at: sentAt,
          });
      } else {
        const record: Record<string, unknown> = {
          id: randomUUID(),
          business_id: businessId,
          reminder_kind: match.kind,
          recipient_email: recipientEmail,
          provider_message_id: null,
          status: "failed",
          error_message: message.slice(0, 500),
          sent_at: sentAt,
        };
        if (hasTrialEndsAtCol) {
          record.trial_ends_at = match.trialEndsAt;
        }
        await db("bw_trial_reminder_emails").insert(record);
      }
      summary.failedCount++;
      summary.results.push({
        businessId,
        businessName,
        kind: match.kind,
        trialEndsAt: match.trialEndsAt,
        recipientEmail,
        outcome: "failed",
        error: message,
      });
      logger.error({ err, businessId, kind: match.kind }, "Failed to send trial reminder email");
    }
  }

  return summary;
}

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const INITIAL_DELAY_MS = 60_000;

export function startTrialReminderScheduler(): void {
  if (process.env.TRIAL_REMINDER_EMAILS_DISABLED === "true") {
    logger.info("Trial reminder email scheduler is disabled by configuration");
    return;
  }
  if (!isResendConfigured()) {
    logger.info("Email transport not configured; trial reminder email scheduler is standing by");
    return;
  }

  try {
    const senderConfig = getEmailSenderConfig();
    logger.info(
      { transport: senderConfig.transport, from: senderConfig.from, replyTo: senderConfig.replyTo },
      "Trial reminder email scheduler armed",
    );
  } catch (err) {
    logger.error({ err }, "Invalid email sender configuration; trial reminder email scheduler is standing by");
    return;
  }

  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      const summary = await processTrialReminderEmails();
      logger.info(
        {
          eligibleCount: summary.eligibleCount,
          sentCount: summary.sentCount,
          skippedAlreadySent: summary.skippedAlreadySent,
          skippedOptedOut: summary.skippedOptedOut,
          failedCount: summary.failedCount,
        },
        "Trial reminder email pass finished",
      );
    } catch (err) {
      logger.error({ err }, "Trial reminder email pass failed; will retry on next interval");
    } finally {
      running = false;
    }
  };

  setTimeout(() => void run(), INITIAL_DELAY_MS).unref();
  setInterval(() => void run(), SIX_HOURS_MS).unref();
}
