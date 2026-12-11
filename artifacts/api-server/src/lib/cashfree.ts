import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import Decimal from "decimal.js";
import { z } from "zod";
import { SUBSCRIPTION_LAUNCH } from "@workspace/api-zod/subscription-billing";
import { BillingError } from "./billing-math";
import type { GatewayEnvironment, PaymentProvider, ProviderOrder, ProviderPayment, ProviderRefund } from "./payment-provider";

export const CASHFREE_API_VERSION = "2026-01-01";
const id = z.union([z.string().regex(/^\d{1,40}$/), z.number().int().positive().max(Number.MAX_SAFE_INTEGER)]).transform(String);
const orderId = z.string().regex(/^[A-Za-z0-9_-]{3,45}$/);
const amount = z.number().finite().nonnegative();
const rawOrder = z.object({
  order_id: orderId, order_amount: amount, order_currency: z.literal("INR"),
  order_status: z.enum(["ACTIVE", "PAID", "EXPIRED", "TERMINATED", "TERMINATION_REQUESTED"]),
  payment_session_id: z.string().min(1).nullable().optional(),
});
const rawPayment = z.object({
  cf_payment_id: id, order_id: orderId, payment_amount: amount, payment_currency: z.literal("INR"),
  payment_status: z.enum(["SUCCESS", "FAILED", "USER_DROPPED", "PENDING", "CANCELLED", "VOID", "NOT_ATTEMPTED"]),
  is_captured: z.boolean().optional(), payment_time: z.string().min(1),
});
const rawRefund = z.object({
  cf_refund_id: id, cf_payment_id: id, order_id: orderId,
  refund_id: z.string().min(1).optional(),
  refund_amount: amount, refund_currency: z.literal("INR"),
  refund_status: z.enum(["SUCCESS", "PENDING", "PENDING_APPROVAL", "CANCELLED", "ONHOLD", "REJECTED"]),
});
export type CashfreeConfig = {
  clientId: string;
  clientSecret: string;
  environment: GatewayEnvironment;
  liveOrderCreationEnabled?: boolean;
};

/** Reject fractional paise rather than rounding a gateway discrepancy away. */
export function cashfreePaise(value: number) {
  const paise = new Decimal(value).mul(100);
  if (!paise.isInteger() || paise.gt(Number.MAX_SAFE_INTEGER) || paise.isNegative()) {
    throw new BillingError("Cashfree returned an invalid currency amount.", 502);
  }
  return paise.toNumber();
}

export function cashfreeEnvironment(): GatewayEnvironment {
  const environment = process.env.CASHFREE_ENVIRONMENT ?? "sandbox";
  if (environment !== "sandbox" && environment !== "production") {
    throw new BillingError("Set CASHFREE_ENVIRONMENT to sandbox or production.", 503);
  }
  return environment;
}

function credentials(): CashfreeConfig {
  const environment = cashfreeEnvironment();
  const clientId = (environment === "production" ? process.env.CASHFREE_LIVE_APP_ID : process.env.CASHFREE_TEST_APP_ID) ?? "";
  const clientSecret = (environment === "production" ? process.env.CASHFREE_LIVE_SECRET_KEY : process.env.CASHFREE_TEST_SECRET_KEY) ?? "";
  if (!clientId || !clientSecret || clientId !== clientId.trim() || clientSecret !== clientSecret.trim()) {
    throw new BillingError(`Cashfree ${environment} App ID and Secret Key are missing or contain surrounding whitespace.`, 503);
  }
  return {
    clientId,
    clientSecret,
    environment,
    liveOrderCreationEnabled: process.env.CASHFREE_LIVE_CHECKOUT_ENABLED === "true",
  };
}

/** Cashfree PG signs timestamp + exact raw bytes with its API client secret. */
export function verifyCashfreeSignature(raw: Buffer, signature: string, timestamp: string, secret: string) {
  if (!secret || !/^\d{10,16}$/.test(timestamp) || !/^[A-Za-z0-9+/]{43}=$/.test(signature)) return false;
  const expected = createHmac("sha256", secret).update(timestamp).update(raw).digest();
  const received = Buffer.from(signature, "base64");
  return received.length === expected.length && timingSafeEqual(expected, received);
}

export function checkoutReadiness() {
  let mode: GatewayEnvironment = "sandbox", disabledReason: string | null = null;
  try { mode = cashfreeEnvironment(); credentials(); }
  catch (error) { disabledReason = error instanceof BillingError ? error.message : "Cashfree is not configured."; }
  if (!SUBSCRIPTION_LAUNCH.taxTreatmentConfirmed || !SUBSCRIPTION_LAUNCH.paidPoliciesApproved ||
      !SUBSCRIPTION_LAUNCH.subscriptionDocumentsReady || process.env.SUBSCRIPTION_SELLER_READY !== "true") {
    disabledReason = "Seller tax, subscription invoices and paid policies must be confirmed before checkout.";
  }
  const checkoutOptIn = mode === "production"
    ? process.env.CASHFREE_LIVE_CHECKOUT_ENABLED === "true"
    : process.env.CASHFREE_SANDBOX_CHECKOUT_ENABLED === "true";
  if (!checkoutOptIn) {
    disabledReason = mode === "production"
      ? "Cashfree live checkout is disabled. No live payment will be collected."
      : "Cashfree sandbox checkout is disabled. No test payment will be collected.";
  }
  return { checkoutAvailable: disabledReason === null, mode, disabledReason };
}

export function requireCashfreeCheckoutReady() {
  const ready = checkoutReadiness();
  if (!ready.checkoutAvailable) throw new BillingError(ready.disabledReason!, 503);
}

class MissingCashfreeOrder extends BillingError {}

/** Direct documented REST API; no worker, SDK dependency or hosting change. */
export function cashfreeProvider(config: CashfreeConfig = credentials(), http: typeof fetch = fetch): PaymentProvider {
  const base = config.environment === "production" ? "https://api.cashfree.com/pg" : "https://sandbox.cashfree.com/pg";
  async function request(path: string, body?: object, idempotencyKey?: string): Promise<unknown> {
    let response: globalThis.Response;
    try {
      response = await http(`${base}${path}`, {
        method: body ? "POST" : "GET", signal: AbortSignal.timeout(12_000),
        headers: {
          Accept: "application/json", "x-api-version": CASHFREE_API_VERSION,
          "x-client-id": config.clientId, "x-client-secret": config.clientSecret,
          ...(body ? { "Content-Type": "application/json" } : {}),
          ...(idempotencyKey ? { "x-idempotency-key": idempotencyKey } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    } catch {
      throw new BillingError("Cashfree could not be reached. Recheck the existing payment before retrying.", 503);
    }
    if (!response.ok) {
      // Never expose response bodies: they can contain merchant/customer data.
      const error = z.object({ code: z.string().optional(), type: z.string().optional() })
        .safeParse(await response.json().catch(() => null));
      if (response.status === 404 && error.success && error.data.code === "order_not_found") {
        throw new MissingCashfreeOrder("Cashfree order not found.", 404);
      }
      if (response.status === 401 || response.status === 403 ||
          (error.success && error.data.type === "authentication_error")) {
        throw new BillingError("Cashfree rejected API authentication or access. Check matching App ID/Secret Key and the selected environment.", 503);
      }
      throw new BillingError(`Cashfree rejected the API request (HTTP ${response.status}). Review the merchant dashboard API logs.`, 502);
    }
    return response.json();
  }
  function normalizeOrder(value: unknown): ProviderOrder {
    const order = rawOrder.parse(value);
    return {
      id: order.order_id, receipt: order.order_id, amount: cashfreePaise(order.order_amount),
      currency: order.order_currency, provider: "cashfree", environment: config.environment,
      paymentSessionId: order.payment_session_id ?? "", state: order.order_status,
    };
  }
  const provider: PaymentProvider = {
    name: "cashfree", environment: config.environment,
    verifyWebhook: (raw, signature, timestamp) => verifyCashfreeSignature(raw, signature, timestamp, config.clientSecret),
    checkConnection: async () => {
      // An authenticated entity-specific order_not_found is expected. A generic
      // 404, login page, bad URL or authentication error is NOT a passing probe.
      try { await provider.getOrder(`ve_check_${randomUUID().replaceAll("-", "")}`); }
      catch (error) { if (error instanceof MissingCashfreeOrder) return; throw error; }
    },
    createOrder: async (receipt, totalPaise, customer) => {
      if (config.environment === "production" && config.liveOrderCreationEnabled !== true) {
        throw new BillingError("Cashfree live order creation is disabled. Explicit live checkout approval is required.", 503);
      }
      return normalizeOrder(await request("/orders", {
        order_id: receipt, order_amount: new Decimal(totalPaise).div(100).toNumber(), order_currency: "INR",
        customer_details: {
          customer_id: customer.businessId, customer_name: customer.name, customer_phone: customer.phone,
        },
        order_note: "VianEasy Pro manual renewal",
      }, receipt));
    },
    getOrder: async (order) => normalizeOrder(await request(`/orders/${encodeURIComponent(orderId.parse(order))}`)),
    findOrders: async (receipt) => {
      try { return [await provider.getOrder(receipt)]; }
      catch (error) { if (error instanceof MissingCashfreeOrder) return []; throw error; }
    },
    payments: async (order) => {
      orderId.parse(order);
      const [paymentResponse, refundResponse] = await Promise.all([
        request(`/orders/${encodeURIComponent(order)}/payments`),
        request(`/orders/${encodeURIComponent(order)}/refunds`),
      ]);
      const payments = z.array(rawPayment).parse(paymentResponse);
      const refunds = z.array(rawRefund).parse(refundResponse);
      const refunded = new Map<string, number>(), seen = new Map<string, string>();
      for (const refund of refunds) {
        if (refund.order_id !== order) throw new BillingError("Cashfree refund belongs to another order.", 409);
        const encoded = JSON.stringify(refund), previous = seen.get(refund.cf_refund_id);
        if (previous) {
          if (previous !== encoded) throw new BillingError("Cashfree returned conflicting refund records.", 502);
          continue;
        }
        seen.set(refund.cf_refund_id, encoded);
        if (refund.refund_status === "SUCCESS") {
          const sum = (refunded.get(refund.cf_payment_id) ?? 0) + cashfreePaise(refund.refund_amount);
          if (!Number.isSafeInteger(sum)) throw new BillingError("Cashfree returned an invalid refund total.", 502);
          refunded.set(refund.cf_payment_id, sum);
        }
      }
      return payments.map((payment): ProviderPayment => {
        if (payment.order_id !== order) throw new BillingError("Cashfree payment belongs to another order.", 409);
        const captured = payment.payment_status === "SUCCESS" && payment.is_captured === true;
        const timestamp = Date.parse(payment.payment_time);
        if (!Number.isFinite(timestamp)) throw new BillingError("Cashfree returned an invalid payment timestamp.", 502);
        return {
          id: payment.cf_payment_id, order_id: payment.order_id, provider: "cashfree", environment: config.environment,
          amount: cashfreePaise(payment.payment_amount), currency: payment.payment_currency,
          status: captured ? "captured" : payment.payment_status === "SUCCESS" ? "authorized" :
            ["FAILED", "USER_DROPPED", "CANCELLED", "VOID"].includes(payment.payment_status) ? "failed" : "created",
          captured, created_at: Math.floor(timestamp / 1000), amount_refunded: refunded.get(payment.cf_payment_id) ?? 0,
        };
      });
    },
    createRefund: async (order, refundId, amountPaise, note): Promise<ProviderRefund> => {
      orderId.parse(order);
      if (!/^[A-Za-z0-9_-]{3,40}$/.test(refundId)) {
        throw new BillingError("Invalid Cashfree refund reference.", 400);
      }
      if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
        throw new BillingError("Refund amount must be positive.", 400);
      }
      const normalizeRefund = (value: unknown): ProviderRefund => {
        const refund = rawRefund.parse(value);
        if (refund.order_id !== order) throw new BillingError("Cashfree refund belongs to another order.", 409);
        return {
          id: refund.cf_refund_id,
          refundId: refund.refund_id ?? refundId,
          orderId: refund.order_id,
          paymentId: refund.cf_payment_id,
          amount: cashfreePaise(refund.refund_amount),
          currency: refund.refund_currency,
          status: refund.refund_status,
        };
      };
      // Check existing refunds first so retries never trigger a duplicate refund.
      const existingRaw = z.array(rawRefund).parse(await request(`/orders/${encodeURIComponent(order)}/refunds`));
      const existing = existingRaw.find((r) => r.refund_id === refundId || r.refund_status === "SUCCESS" || r.refund_status === "PENDING" || r.refund_status === "PENDING_APPROVAL");
      if (existing) {
        return normalizeRefund(existing);
      }
      const created = await request(`/orders/${encodeURIComponent(order)}/refunds`, {
        refund_amount: new Decimal(amountPaise).div(100).toNumber(),
        refund_id: refundId,
        refund_note: note.slice(0, 100),
      }, refundId);
      return normalizeRefund(created);
    },
  };
  return provider;
}
