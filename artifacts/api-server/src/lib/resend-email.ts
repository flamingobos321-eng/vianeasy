export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey?: string;
}

export interface EmailSendResult {
  id: string;
}

export type EmailSender = (payload: EmailPayload) => Promise<EmailSendResult>;

export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export function getEmailFromAddress(): string {
  return process.env.EMAIL_FROM?.trim() || "VianEasy <noreply@vianeasy.com>";
}

export function getEmailReplyToAddress(): string {
  return process.env.EMAIL_REPLY_TO?.trim() || "hello@viantechnovations.com";
}

export async function sendResendEmail(
  payload: EmailPayload,
  fetchImpl: typeof fetch = fetch,
): Promise<EmailSendResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("RESEND_API_KEY is not configured.");
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
    "User-Agent": "VianEasy/1.0",
  };
  if (payload.idempotencyKey) {
    headers["Idempotency-Key"] = payload.idempotencyKey;
  }

  const response = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers,
    body: JSON.stringify({
      from: getEmailFromAddress(),
      to: [payload.to],
      reply_to: getEmailReplyToAddress(),
      subject: payload.subject,
      html: payload.html,
      text: payload.text,
    }),
  });

  const bodyText = await response.text();
  if (!response.ok) {
    throw new Error(`Resend API error (${response.status}): ${bodyText.slice(0, 300)}`);
  }

  let parsed: { id?: unknown };
  try {
    parsed = JSON.parse(bodyText) as { id?: unknown };
  } catch {
    throw new Error("Resend API returned invalid JSON.");
  }

  if (typeof parsed.id !== "string" || !parsed.id) {
    throw new Error("Resend API response did not include an email id.");
  }

  return { id: parsed.id };
}
