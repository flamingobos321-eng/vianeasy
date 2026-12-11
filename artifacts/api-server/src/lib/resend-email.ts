import { ReplitConnectors } from "@replit/connectors-sdk";

export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey?: string;
  headers?: Record<string, string>;
}

export interface EmailSendResult {
  id: string;
}

export type EmailSender = (payload: EmailPayload) => Promise<EmailSendResult>;

export type EmailTransport = "api_key" | "connector" | "unconfigured";

export interface EmailSenderConfig {
  configured: boolean;
  transport: EmailTransport;
  from: string;
  replyTo: string;
  schedulerEnabled: boolean;
}

const DEFAULT_FROM = "VianEasy <noreply@vianeasy.com>";
const DEFAULT_REPLY_TO = "hello@viantechnovations.com";
const SIMPLE_EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const NAMED_EMAIL_RE = /^[^<>\r\n]+<\s*([^\s@<>]+@[^\s@<>]+\.[^\s@<>]+)\s*>$/;

function sanitizeSenderAddress(raw: string | undefined, fallback: string, envName: string): string {
  const value = raw?.trim() || fallback;
  if (/[\r\n]/.test(value)) {
    throw new Error(`${envName} must not contain line breaks.`);
  }
  if (SIMPLE_EMAIL_RE.test(value) || NAMED_EMAIL_RE.test(value)) {
    return value;
  }
  throw new Error(`${envName} must be a valid email address or "Name <email@domain>" string.`);
}

export function isConnectorRuntimeAvailable(): boolean {
  if (process.env.RESEND_CONNECTOR_DISABLED === "true") return false;
  return Boolean(
    process.env.REPLIT_CONNECTORS_HOSTNAME?.trim() &&
      (process.env.REPL_IDENTITY?.trim() || process.env.WEB_REPL_RENEWAL?.trim()),
  );
}

export function getEmailTransport(): EmailTransport {
  if (process.env.RESEND_API_KEY?.trim()) return "api_key";
  if (isConnectorRuntimeAvailable()) return "connector";
  return "unconfigured";
}

export function isResendConfigured(): boolean {
  return getEmailTransport() !== "unconfigured";
}

export function getEmailFromAddress(): string {
  return sanitizeSenderAddress(process.env.EMAIL_FROM, DEFAULT_FROM, "EMAIL_FROM");
}

export function getEmailReplyToAddress(): string {
  return sanitizeSenderAddress(process.env.EMAIL_REPLY_TO, DEFAULT_REPLY_TO, "EMAIL_REPLY_TO");
}

export function getEmailSenderConfig(): EmailSenderConfig {
  const transport = getEmailTransport();
  return {
    configured: transport !== "unconfigured",
    transport,
    from: getEmailFromAddress(),
    replyTo: getEmailReplyToAddress(),
    schedulerEnabled: process.env.TRIAL_REMINDER_EMAILS_DISABLED !== "true",
  };
}

let cachedConnectors: ReplitConnectors | null = null;

function getConnectors(): ReplitConnectors {
  if (!cachedConnectors) {
    cachedConnectors = new ReplitConnectors();
  }
  return cachedConnectors;
}

export async function sendResendEmail(
  payload: EmailPayload,
  fetchImpl?: typeof fetch,
): Promise<EmailSendResult> {
  const from = getEmailFromAddress();
  const replyTo = getEmailReplyToAddress();
  const bodyPayload: Record<string, unknown> = {
    from,
    to: [payload.to],
    reply_to: replyTo,
    subject: payload.subject,
    html: payload.html,
    text: payload.text,
  };
  if (payload.headers && Object.keys(payload.headers).length > 0) {
    bodyPayload.headers = payload.headers;
  }

  const requestHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    "User-Agent": "VianEasy/1.0",
  };
  if (payload.idempotencyKey) {
    requestHeaders["Idempotency-Key"] = payload.idempotencyKey;
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  let response: Response;

  if (apiKey || fetchImpl) {
    if (!apiKey) {
      throw new Error("RESEND_API_KEY is not configured.");
    }
    const doFetch = fetchImpl ?? fetch;
    response = await doFetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        ...requestHeaders,
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(bodyPayload),
    });
  } else if (isConnectorRuntimeAvailable()) {
    response = await getConnectors().proxy("resend", "/emails", {
      method: "POST",
      headers: requestHeaders,
      body: JSON.stringify(bodyPayload),
    });
  } else {
    throw new Error("Email sending is not configured. Set RESEND_API_KEY or connect the Resend integration.");
  }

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
