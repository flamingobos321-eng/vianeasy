import { randomUUID } from "node:crypto";
import { clerkClient } from "@clerk/express";
import type { Knex } from "knex";
import { sql } from "../db/connection";
import { logger } from "./logger";
import { resolveEntitlement } from "./plan-entitlements";
import { isResendConfigured, sendResendEmail, type EmailSender } from "./resend-email";

export type TrialReminderKind = "trial_day_5" | "trial_day_7";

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
  skippedMissingEmail: number;
  failedCount: number;
  results: Array<{
    businessId: string;
    businessName: string;
    kind: TrialReminderKind;
    recipientEmail: string | null;
    outcome: "sent" | "dry_run" | "skipped_already_sent" | "skipped_missing_email" | "failed";
    messageId?: string;
    error?: string;
  }>;
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_5_MAX_HOURS = 72; // Between 24h and 72h left in the 7-day trial (Day 5–6)
const DAY_7_MAX_HOURS = 24; // Final 24h of the 7-day trial (Day 7)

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
}): { subject: string; html: string; text: string } {
  const plansUrl = params.plansUrl || process.env.APP_PUBLIC_URL?.replace(/\/$/, "") + "/plans" || "https://vianeasy.com/plans";
  const resolvedPlansUrl = params.plansUrl || (process.env.APP_PUBLIC_URL ? `${process.env.APP_PUBLIC_URL.replace(/\/$/, "")}/plans` : "https://vianeasy.com/plans");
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
                VianEasy is operated by VIAN TECHNOVATIONS LLP · Pune, Maharashtra
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    headline,
    "",
    leadParagraph,
    "",
    "Founding Member Offer (First Year):",
    "- Pro Monthly: Rs 149/month + 18% GST (standard Rs 199/month)",
    "- Pro Annual: Rs 1,499/year + 18% GST (standard Rs 1,999/year)",
    "- 200 invoices & 200 quotations per month, Classic & Compact templates, no VianEasy branding",
    "",
    `Review Pro Plans: ${resolvedPlansUrl || plansUrl}`,
    "",
    "No automatic charges: when your trial ends, your workspace moves automatically to the Free plan (10 invoices and 10 quotations per calendar month). All existing documents remain accessible.",
    "",
    "Need help? Reply to this email or contact hello@viantechnovations.com.",
    "VianEasy is operated by VIAN TECHNOVATIONS LLP, Pune, Maharashtra.",
  ].join("\n");

  return { subject, html, text };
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
}): Promise<TrialReminderRunSummary> {
  const db = options?.db ?? sql;
  const now = options?.now ?? new Date();
  const dryRun = Boolean(options?.dryRun);
  const sendEmail = options?.sendEmail ?? sendResendEmail;
  const resolveEmail = options?.resolveEmail ?? resolveOwnerEmail;

  const hasReminderTable = await db.schema.hasTable("bw_trial_reminder_emails");
  if (!hasReminderTable) {
    throw new Error("bw_trial_reminder_emails table is missing; run db:setup or apply hostinger/schema.sql first.");
  }

  const businesses = await db("bw_businesses").select("id", "owner_id", "data");
  const existingRows = await db("bw_trial_reminder_emails").select("id", "business_id", "reminder_kind", "status");
  const existingByKey = new Map<string, { id: string; status: string }>();
  for (const row of existingRows) {
    existingByKey.set(`${row.business_id}:${row.reminder_kind}`, {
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
    const dedupeKey = `${businessId}:${match.kind}`;
    const prior = existingByKey.get(dedupeKey);

    if (prior?.status === "sent") {
      summary.skippedAlreadySent++;
      summary.results.push({
        businessId,
        businessName,
        kind: match.kind,
        recipientEmail: null,
        outcome: "skipped_already_sent",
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
        recipientEmail,
        outcome: "dry_run",
      });
      continue;
    }

    const rendered = renderTrialReminderEmail({
      kind: match.kind,
      businessName,
      trialEndsAt: match.trialEndsAt,
      plansUrl: options?.plansUrl,
    });

    try {
      const sent = await sendEmail({
        to: recipientEmail,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        idempotencyKey: `vianeasy-${businessId}-${match.kind}`,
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
        await db("bw_trial_reminder_emails").insert({
          id: randomUUID(),
          business_id: businessId,
          reminder_kind: match.kind,
          recipient_email: recipientEmail,
          provider_message_id: sent.id,
          status: "sent",
          error_message: null,
          sent_at: sentAt,
        });
      }

      existingByKey.set(dedupeKey, { id: prior?.id ?? "sent", status: "sent" });
      summary.sentCount++;
      summary.results.push({
        businessId,
        businessName,
        kind: match.kind,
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
        await db("bw_trial_reminder_emails").insert({
          id: randomUUID(),
          business_id: businessId,
          reminder_kind: match.kind,
          recipient_email: recipientEmail,
          provider_message_id: null,
          status: "failed",
          error_message: message.slice(0, 500),
          sent_at: sentAt,
        });
      }
      summary.failedCount++;
      summary.results.push({
        businessId,
        businessName,
        kind: match.kind,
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
    logger.info("RESEND_API_KEY not set; trial reminder email scheduler is standing by");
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
