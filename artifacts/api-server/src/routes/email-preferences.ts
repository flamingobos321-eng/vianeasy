import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import {
  buildAppPublicBaseUrl,
  setTrialReminderEmailPreference,
  verifyTrialReminderUnsubscribeToken,
} from "../lib/trial-reminders";

const router = Router();

const unsubscribeLimiter = rateLimit({
  windowMs: 60_000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many requests. Please try again shortly." },
});

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderUnsubscribeHtml(params: { ok: boolean; title: string; message: string }): string {
  const settingsUrl = `${buildAppPublicBaseUrl()}/settings`;
  const badgeColor = params.ok ? "#0c6b4d" : "#9b1c1c";
  const badgeBg = params.ok ? "#e8f7f1" : "#fde8e8";
  const badgeLabel = params.ok ? "Preference updated" : "Invalid link";

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(params.title)} · VianEasy</title>
  </head>
  <body style="margin:0;padding:32px 16px;background-color:#f4f8fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#102333;">
    <main style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #d9e6f0;border-radius:12px;overflow:hidden;">
      <header style="background:#0467A4;color:#ffffff;padding:18px 24px;">
        <div style="font-size:18px;font-weight:700;">VianEasy</div>
        <div style="font-size:12px;opacity:0.88;">GST Billing Made Simple.</div>
      </header>
      <section style="padding:24px;">
        <span style="display:inline-block;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:600;color:${badgeColor};background:${badgeBg};">
          ${badgeLabel}
        </span>
        <h1 style="margin:14px 0 8px 0;font-size:20px;line-height:1.3;">${escapeHtml(params.title)}</h1>
        <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:#486581;">${escapeHtml(params.message)}</p>
        <a href="${escapeHtml(settingsUrl)}" style="display:inline-block;background:#0467A4;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:10px 18px;border-radius:8px;">
          Open Business Settings
        </a>
      </section>
    </main>
  </body>
</html>`;
}

function extractToken(queryToken: unknown, bodyToken: unknown): string {
  if (typeof queryToken === "string" && queryToken.trim()) return queryToken.trim();
  if (typeof bodyToken === "string" && bodyToken.trim()) return bodyToken.trim();
  return "";
}

router.get("/email-preferences/unsubscribe", unsubscribeLimiter, async (req, res): Promise<void> => {
  const token = extractToken(req.query.token, undefined);
  const verified = verifyTrialReminderUnsubscribeToken(token);
  res.setHeader("Cache-Control", "no-store");
  if (!verified) {
    res
      .status(400)
      .type("html")
      .send(
        renderUnsubscribeHtml({
          ok: false,
          title: "We could not verify this unsubscribe link",
          message:
            "This link may be incomplete or invalid. You can still update your email notification preferences anytime in VianEasy Business Settings.",
        }),
      );
    return;
  }

  try {
    await setTrialReminderEmailPreference(verified.businessId, false, "email_link");
    res
      .status(200)
      .type("html")
      .send(
        renderUnsubscribeHtml({
          ok: true,
          title: "You are unsubscribed from trial reminder emails",
          message:
            "Your workspace will no longer receive automated Pro trial expiry reminder emails. Essential account and billing notices are unaffected, and you can re-enable trial reminders anytime in Business Settings.",
        }),
      );
  } catch {
    res
      .status(404)
      .type("html")
      .send(
        renderUnsubscribeHtml({
          ok: false,
          title: "Workspace not found",
          message:
            "We could not find the business workspace associated with this link. Manage your preferences anytime in VianEasy Business Settings.",
        }),
      );
  }
});

// Supports RFC 8058 one-click unsubscribe from email clients (List-Unsubscribe-Post).
router.post("/email-preferences/unsubscribe", unsubscribeLimiter, async (req, res): Promise<void> => {
  const body = (req.body ?? {}) as { token?: unknown };
  const token = extractToken(req.query.token, body.token);
  const verified = verifyTrialReminderUnsubscribeToken(token);
  res.setHeader("Cache-Control", "no-store");
  if (!verified) {
    res.status(400).json({ error: "Invalid unsubscribe token." });
    return;
  }

  await setTrialReminderEmailPreference(verified.businessId, false, "email_link");
  res.status(200).json({ unsubscribed: true });
});

export default router;
