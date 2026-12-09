import { createHash, randomUUID } from "node:crypto";
import type { Knex } from "knex";
import { GetSubscriptionInvoiceResponse, type SubscriptionBillingParty, type SubscriptionInvoice } from "@workspace/api-zod";
import type { ProPricingTier } from "@workspace/api-zod/plans";
import { SUBSCRIPTION_POLICY_VERSION, SUBSCRIPTION_SELLER, SUBSCRIPTION_TAX } from "@workspace/api-zod/subscription-billing";
import { sql } from "../db/connection";
import { BillingError } from "./billing-math";
import { calculateSubscriptionQuote } from "./subscription-tax";

type InvoiceRow = {
  id: string; business_id: string; number: string; payment_id: string; issued_at: string; snapshot: string;
};

/**
 * Trusted payment adapter input ONLY. The payment integration must verify the
 * captured payment, ownership, original order amount and persisted buyer/period
 * before calling. No browser-facing issuance endpoint exists.
 */
export type CapturedSubscriptionPurchase = {
  businessId: string;
  cadence: "monthly" | "yearly";
  pricingTier?: ProPricingTier;
  buyer: SubscriptionBillingParty;
  serviceStart: string;
  serviceEnd: string;
  payment: { id: string; provider?: "razorpay" | "cashfree"; status: "captured"; amountPaise: number; currency: "INR"; capturedAt: string };
};

function instant(value: string) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value) ||
      !Number.isFinite(Date.parse(value)) ||
      new Date(value).toISOString().slice(0, 19) !== value.slice(0, 19)) {
    throw new BillingError("Use valid UTC subscription and payment timestamps.");
  }
  return Date.parse(value);
}

export function subscriptionFinancialYear(issuedAt: Date) {
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(issuedAt);
  const year = Number(day.slice(0, 4)) - (Number(day.slice(5, 7)) < 4 ? 1 : 0);
  return `${String(year).slice(-2)}${String(year + 1).slice(-2)}`;
}

const view = (row: InvoiceRow): SubscriptionInvoice => GetSubscriptionInvoiceResponse.parse(JSON.parse(row.snapshot));

export async function listSubscriptionInvoices(businessId: string, db: Knex = sql) {
  return (await db<InvoiceRow>("bw_subscription_invoices").where("business_id", businessId)
    .orderBy("issued_at", "desc").orderBy("number", "desc")).map(view);
}

export async function getSubscriptionInvoice(businessId: string, id: string, db: Knex = sql) {
  const row = await db<InvoiceRow>("bw_subscription_invoices").where({ business_id: businessId, id }).first();
  if (!row) throw new BillingError("Subscription invoice not found.", 404);
  return view(row);
}

/**
 * Atomic numbering, immutable snapshots, and idempotent payment issuance.
 * This does not collect money, enable Pro, send email, or touch customer quotas.
 */
export async function issueCapturedSubscriptionInvoice(input: CapturedSubscriptionPurchase, db: Knex = sql, now = new Date()) {
  const buyer = {
    name: input.buyer.name.trim(), address: input.buyer.address.trim(),
    stateCode: input.buyer.stateCode, gstin: input.buyer.gstin?.trim().toUpperCase() || null,
  };
  if (buyer.name.length < 2 || buyer.address.length < 5 ||
      (buyer.gstin && (!/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(buyer.gstin) ||
        !buyer.gstin.startsWith(buyer.stateCode)))) {
    throw new BillingError("Subscription billing name, address and matching GSTIN/state are required.");
  }
  const start = instant(input.serviceStart), end = instant(input.serviceEnd);
  const captured = instant(input.payment.capturedAt);
  if (end <= start || captured > now.getTime() ||
      input.payment.status !== "captured" || input.payment.currency !== "INR" ||
      !(input.payment.provider === "cashfree" ? /^\d{1,40}$/ : /^pay_[A-Za-z0-9]+$/).test(input.payment.id) || input.payment.id.length > 100 ||
      !Number.isSafeInteger(input.payment.amountPaise)) {
    throw new BillingError("A verified captured INR payment and valid service period are required.");
  }
  const sourceHash = createHash("sha256").update(JSON.stringify({
    businessId: input.businessId, cadence: input.cadence, buyer,
    serviceStart: new Date(start).toISOString(), serviceEnd: new Date(end).toISOString(),
    payment: { id: input.payment.id, status: input.payment.status, amountPaise: input.payment.amountPaise,
      ...(input.payment.provider === "cashfree" ? { provider: "cashfree" } : {}),
      currency: input.payment.currency, capturedAt: new Date(captured).toISOString() },
  })).digest("hex");

  return db.transaction(async (trx) => {
    // Serialize same-business retries even at a financial-year boundary.
    const business = await trx("bw_businesses").where("id", input.businessId).forUpdate().first();
    if (!business) throw new BillingError("Business not found.", 404);
    const year = subscriptionFinancialYear(now);
    await trx("bw_subscription_sequences").insert({ financial_year: year, next_number: 1 })
      .onConflict("financial_year").ignore();
    // Global seller sequence serializes duplicate events even across tenants.
    const sequence = await trx("bw_subscription_sequences").where("financial_year", year).forUpdate().first();
    const existing = await trx<InvoiceRow>("bw_subscription_invoices").where("payment_id", input.payment.id).first();
    if (existing) {
      if (existing.business_id !== input.businessId || JSON.parse(existing.snapshot)._sourceHash !== sourceHash) {
        throw new BillingError("This payment already belongs to a different purchase.", 409);
      }
      return view(existing);
    }
    const quote = calculateSubscriptionQuote(input.cadence, buyer.stateCode, SUBSCRIPTION_TAX, input.pricingTier ?? "founding");
    if (input.payment.amountPaise !== quote.totalPaise) {
      throw new BillingError("Captured payment does not match the subscription tax total.", 409);
    }
    const next = Number(sequence.next_number);
    if (!Number.isSafeInteger(next) || next < 1 || next > 999999) {
      throw new BillingError("Subscription invoice series is exhausted.", 409);
    }
    const issuedAt = now.toISOString();
    const issuedOn = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
    }).format(now);
    const invoice = GetSubscriptionInvoiceResponse.parse({
      ...quote,
      id: randomUUID(), number: `VE${year}-${String(next).padStart(6, "0")}`,
      issuedOn, issuedAt, serviceStart: new Date(start).toISOString(), serviceEnd: new Date(end).toISOString(),
      kind: "tax_invoice", status: "paid", policyVersion: SUBSCRIPTION_POLICY_VERSION,
      seller: { name: SUBSCRIPTION_SELLER.legalName, address: SUBSCRIPTION_SELLER.registeredAddress,
        gstin: SUBSCRIPTION_SELLER.gstin, stateCode: SUBSCRIPTION_SELLER.stateCode },
      buyer, paymentId: input.payment.id, paymentCapturedAt: new Date(captured).toISOString(),
      paymentProvider: input.payment.provider ?? "razorpay", reverseCharge: false,
    });
    await trx("bw_subscription_invoices").insert({
      id: invoice.id, business_id: input.businessId, number: invoice.number, payment_id: invoice.paymentId,
      issued_at: issuedAt, snapshot: JSON.stringify({ ...invoice, _sourceHash: sourceHash }),
    });
    await trx("bw_subscription_sequences").where("financial_year", year).increment("next_number", 1);
    return invoice;
  });
}
