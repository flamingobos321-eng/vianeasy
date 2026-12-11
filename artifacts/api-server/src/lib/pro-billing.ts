import { createHash, randomUUID } from "node:crypto";
import type { Knex } from "knex";
import { CreateProCheckoutBody, GetProBillingResponse, type ProCheckoutInput } from "@workspace/api-zod";
import type { ProPricingTier } from "@workspace/api-zod/plans";
import { SUBSCRIPTION_POLICY_VERSION, SUBSCRIPTION_TAX } from "@workspace/api-zod/subscription-billing";
import { sql } from "../db/connection";
import { BillingError } from "./billing-math";
import { calculateSubscriptionQuote } from "./subscription-tax";
import { issueCapturedSubscriptionInvoice } from "./subscription-invoices";
import { resolveEntitlement } from "./plan-entitlements";
import { checkoutReadiness } from "./cashfree";
import { getFoundingOfferAvailability } from "./founding-member";
import type { GatewayEnvironment, GatewayName, PaymentProvider, ProviderOrder, ProviderPayment } from "./payment-provider";

export type ProOrder = {
  id: string; business_id: string; request_key: string; provider_order_id: string | null;
  provider_name: GatewayName; gateway_environment: GatewayEnvironment;
  payment_id: string | null; cadence: "monthly" | "yearly";
  status: "creating" | "pending" | "failed" | "paid" | "refunded" | "expired";
  total_paise: number; refunded_paise: number; snapshot: string;
  service_start: string | null; service_end: string | null; captured_at: string | null;
  created_at: string; checked_at: string | null;
};

/** Calendar periods clamp the day, preserving time and handling leap years. */
export function periodEnd(start: Date, cadence: "monthly" | "yearly") {
  const month = start.getUTCMonth() + (cadence === "yearly" ? 12 : 1);
  const end = new Date(start);
  end.setUTCDate(1);
  end.setUTCMonth(month);
  const lastDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  end.setUTCDate(Math.min(start.getUTCDate(), lastDay));
  return end;
}

export async function resolvePricingTier(
  db: Knex | Knex.Transaction,
  businessId: string,
  environment: GatewayEnvironment,
): Promise<ProPricingTier> {
  const paid = await db<ProOrder>("bw_pro_orders")
    .where({ business_id: businessId, status: "paid", gateway_environment: environment })
    .select("cadence", "snapshot");
  const paidMonths = paid.reduce((sum, row) => sum + (row.cadence === "yearly" ? 12 : 1), 0);
  // First subscription year only — no lifetime discount.
  if (paidMonths >= 12) return "standard";
  if (paidMonths > 0) {
    const alreadyFounding = paid.some((row) => {
      try {
        return (JSON.parse(row.snapshot) as { pricingTier?: unknown }).pricingTier !== "standard";
      } catch {
        return true;
      }
    });
    return alreadyFounding ? "founding" : "standard";
  }
  const availability = await getFoundingOfferAvailability(db, environment);
  return availability.slotsOpen ? "founding" : "standard";
}

function normalizedInput(raw: ProCheckoutInput, provider: PaymentProvider, pricingTier: ProPricingTier) {
  const input = CreateProCheckoutBody.parse(raw);
  if (input.policyVersion !== SUBSCRIPTION_POLICY_VERSION) throw new BillingError("Review the current paid terms before continuing.", 409);
  const buyer = {
    name: input.buyer.name.trim(), address: input.buyer.address.trim(), stateCode: input.buyer.stateCode,
    gstin: input.buyer.gstin?.trim().toUpperCase() || null,
  };
  if (buyer.name.length < 2 || buyer.address.length < 5 ||
      (buyer.gstin && (!/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(buyer.gstin) ||
        !buyer.gstin.startsWith(buyer.stateCode)))) {
    throw new BillingError("Enter the billing name, full domestic address and matching GSTIN/state.");
  }
  const quote = calculateSubscriptionQuote(input.cadence, buyer.stateCode, SUBSCRIPTION_TAX, pricingTier);
  return { buyer, customerPhone: input.customerPhone, cadence: input.cadence, pricingTier, quote,
    policyVersion: input.policyVersion, provider: provider.name, mode: provider.environment };
}

function checkOrder(row: ProOrder, order: ProviderOrder) {
  if (order.receipt !== row.id || order.amount !== row.total_paise || order.currency !== "INR" ||
      order.provider !== row.provider_name || order.environment !== row.gateway_environment ||
      (row.provider_order_id && order.id !== row.provider_order_id)) {
    throw new BillingError("Provider order does not match the saved purchase.", 409);
  }
}

export async function ownedOrder(businessId: string, id: string, db: Knex = sql) {
  const row = await db<ProOrder>("bw_pro_orders").where({ id, business_id: businessId }).first();
  if (!row) throw new BillingError("Purchase not found.", 404);
  return row;
}

/** Commit intent before the API call; retries reuse both merchant ID and key. */
export async function createCheckout(businessId: string, raw: ProCheckoutInput, provider: PaymentProvider, db: Knex = sql, now = new Date()) {
  // Validate input early before acquiring any business row lock.
  normalizedInput(raw, provider, "founding");
  const requestKey = createHash("sha256").update(`${provider.name}:${provider.environment}:${businessId}:${raw.requestKey}`).digest("hex");
  const { row, fresh } = await db.transaction(async (trx) => {
    const business = await trx("bw_businesses").where("id", businessId).forUpdate().first();
    if (!business) throw new BillingError("Business not found.", 404);
    const existing = await trx<ProOrder>("bw_pro_orders").where("request_key", requestKey).first();
    if (existing) {
      if (existing.status === "paid" || existing.status === "refunded" || existing.status === "expired") {
        return { row: existing, fresh: false };
      }
      const existingTier: ProPricingTier = JSON.parse(existing.snapshot).pricingTier ?? "founding";
      const expectedSnapshot = JSON.stringify(normalizedInput(raw, provider, existingTier));
      if (existing.snapshot !== expectedSnapshot) throw new BillingError("A checkout retry must use the original billing details and period.", 409);
      return { row: existing, fresh: false };
    }
    const pending = await trx("bw_pro_orders").where("business_id", businessId).whereIn("status", ["creating", "pending", "failed"]).first();
    if (pending) {
      if (pending.provider_name !== provider.name || pending.gateway_environment !== provider.environment) {
        throw new BillingError("An earlier provider/environment has an unresolved order. Support must resolve it before a new purchase.", 409);
      }
      // Failed attempts may later succeed on the SAME provider order. Reopen that
      // order rather than creating another payable order for the same period.
      const pendingTier: ProPricingTier = JSON.parse(pending.snapshot).pricingTier ?? "founding";
      const expectedSnapshot = JSON.stringify(normalizedInput(raw, provider, pendingTier));
      if (pending.snapshot !== expectedSnapshot) throw new BillingError("Resolve the existing payment before changing billing period or details.", 409);
      return { row: pending as ProOrder, fresh: false };
    }
    const pricingTier = await resolvePricingTier(trx, businessId, provider.environment);
    const normalized = normalizedInput(raw, provider, pricingTier);
    const snapshot = JSON.stringify(normalized);
    const row: ProOrder = {
      id: randomUUID(), business_id: businessId, request_key: requestKey, provider_order_id: null, payment_id: null,
      provider_name: provider.name, gateway_environment: provider.environment,
      cadence: raw.cadence, status: "creating", total_paise: normalized.quote.totalPaise,
      refunded_paise: 0, snapshot, service_start: null, service_end: null, captured_at: null,
      created_at: now.toISOString(), checked_at: null,
    };
    await trx("bw_pro_orders").insert(row);
    return { row, fresh: true };
  });
  if (row.status === "paid" || row.status === "refunded" || row.status === "expired") {
    throw new BillingError("This purchase has already been processed. Refresh your account before making another purchase.", 409);
  }
  if (!row.provider_order_id) {
    const customer = {
      businessId, name: raw.buyer.name.trim(), phone: raw.customerPhone,
    };
    let orders = fresh ? [await provider.createOrder(row.id, row.total_paise, customer)] : await provider.findOrders(row.id);
    // Cashfree's UUID idempotency key plus unique merchant order ID prevent a
    // duplicate chargeable order, even when the first POST never reached it.
    if (!fresh && orders.length === 0) orders = [await provider.createOrder(row.id, row.total_paise, customer)];
    if (orders.length !== 1) throw new BillingError("Order creation is awaiting reconciliation. Do not pay again; contact support if it persists.", 409);
    checkOrder(row, orders[0]);
    await db.transaction(async (trx) => {
      await trx("bw_businesses").where("id", businessId).forUpdate().first();
      const current = await trx<ProOrder>("bw_pro_orders").where("id", row.id).forUpdate().first();
      if (current!.provider_order_id && current!.provider_order_id !== orders[0].id) throw new BillingError("Order reconciliation conflict.", 409);
      await trx("bw_pro_orders").where("id", row.id).update({
        provider_order_id: orders[0].id, status: current!.status === "creating" ? "pending" : current!.status,
      });
    });
    row.provider_order_id = orders[0].id;
  }
  const latestOrder = await provider.getOrder(row.provider_order_id!);
  checkOrder(row, latestOrder);
  if (latestOrder.state === "EXPIRED" || latestOrder.state === "TERMINATED") {
    await db("bw_pro_orders").where("id", row.id).whereNull("payment_id").update({ status: "expired" });
    throw new BillingError("This Cashfree checkout has expired. Refresh your account and start a new purchase.", 409);
  }
  if (latestOrder.state !== "ACTIVE" || !latestOrder.paymentSessionId) {
    throw new BillingError("This order must be reconciled before checkout can be reopened.", 409);
  }
  return {
    purchaseId: row.id, orderId: row.provider_order_id, paymentSessionId: latestOrder.paymentSessionId,
    amountPaise: row.total_paise, currency: "INR" as const, cadence: row.cadence, mode: provider.environment,
  };
}

async function projectEntitlements(trx: Knex.Transaction, business: { id: string; data: string }, environment: GatewayEnvironment) {
  const paid = await trx<ProOrder>("bw_pro_orders").where({
    business_id: business.id, status: "paid", gateway_environment: environment,
  }).orderBy("service_start");
  const data = JSON.parse(business.data);
  const periods = paid.map((p) => ({
    currentPeriodStart: p.service_start, currentPeriodEnd: p.service_end,
  }));
  // The ledger owns access; a full refund removes ONLY its own purchased period.
  data._subscription = { plan: "pro", status: "active", environment, periods };
  const hasPaidFounding = paid.some((p) => {
    try {
      return (JSON.parse(p.snapshot) as { pricingTier?: unknown }).pricingTier !== "standard";
    } catch {
      return true;
    }
  });
  if (data._foundingMember?.active && !hasPaidFounding) {
    data._foundingMember = { ...data._foundingMember, active: false };
  }
  await trx("bw_businesses").where("id", business.id).update({ data: JSON.stringify(data) });
}

/**
 * Called ONLY with a fresh authenticated provider response. Serialize every
 * transition on the business row; invoice, period and projection commit together.
 */
export async function applyProviderPayment(businessId: string, purchaseId: string, order: ProviderOrder, payment: ProviderPayment, db: Knex = sql, now = new Date()) {
  return db.transaction(async (trx) => {
    const business = await trx("bw_businesses").where("id", businessId).forUpdate().first();
    if (!business) throw new BillingError("Business not found.", 404);
    const row = await ownedOrder(businessId, purchaseId, trx);
    checkOrder(row, order);
    if (payment.captured && order.state !== "PAID") {
      throw new BillingError("Cashfree has not confirmed this order as paid. Reconcile again shortly.", 409);
    }
    if (payment.order_id !== order.id || payment.currency !== "INR" || payment.amount !== row.total_paise ||
        payment.provider !== row.provider_name || payment.environment !== row.gateway_environment ||
        payment.amount_refunded > payment.amount || payment.created_at * 1000 > now.getTime() ||
        payment.created_at * 1000 < Date.parse(row.created_at) - 60_000) {
      throw new BillingError("Payment does not match this purchase.", 409);
    }
    if (row.payment_id && row.payment_id !== payment.id && (payment.status === "captured" || payment.status === "refunded")) {
      // Do not sell a second period for an accidental duplicate capture.
      throw new BillingError("A second captured payment needs duplicate-charge investigation and refund.", 409);
    }
    const checked_at = now.toISOString();
    if (!["captured", "refunded"].includes(payment.status)) {
      if (!row.payment_id) await trx("bw_pro_orders").where("id", row.id).update({
        provider_order_id: order.id, checked_at, status: payment.status === "failed" ? "failed" : "pending",
      });
      return;
    }
    if (!payment.captured) throw new BillingError("Authorisation alone does not activate Pro.", 409);
    if (!row.payment_id) {
      const latest = await trx<ProOrder>("bw_pro_orders").where({
        business_id: businessId, status: "paid", gateway_environment: row.gateway_environment,
      }).orderBy("service_end", "desc").first();
      const start = new Date(Math.max(now.getTime(), latest?.service_end ? Date.parse(latest.service_end) : 0));
      const end = periodEnd(start, row.cadence);
      // Calendar periods are fixed exactly once, not recomputed on retries.
      row.service_start = start.toISOString(); row.service_end = end.toISOString();
      row.captured_at = checked_at; row.payment_id = payment.id;
      const snapshot = JSON.parse(row.snapshot);
      await issueCapturedSubscriptionInvoice({
        businessId, cadence: row.cadence, pricingTier: snapshot.pricingTier ?? "founding", buyer: snapshot.buyer,
        serviceStart: row.service_start, serviceEnd: row.service_end,
        payment: { id: payment.id, provider: row.provider_name, status: "captured", amountPaise: payment.amount, currency: "INR", capturedAt: row.captured_at },
      }, trx, now);
      const data = JSON.parse(business.data);
      data._billing = { ...data._billing, cancelledAt: null };
      if ((snapshot.pricingTier ?? "founding") === "founding") {
        const existingFounding = data._foundingMember ?? {};
        data._foundingMember = {
          ...existingFounding,
          active: true,
          earlyAccessEnabled: existingFounding.earlyAccessEnabled ?? true,
          publicRecognitionOptIn: existingFounding.publicRecognitionOptIn ?? false,
          grantedAt: existingFounding.grantedAt ?? row.captured_at,
        };
      }
      business.data = JSON.stringify(data);
    }
    // Never regress an observed refund on a stale/out-of-order provider response.
    const refunded = Math.max(row.refunded_paise, payment.amount_refunded);
    await trx("bw_pro_orders").where("id", row.id).update({
      provider_order_id: order.id, payment_id: row.payment_id, service_start: row.service_start,
      service_end: row.service_end, captured_at: row.captured_at, checked_at,
      refunded_paise: refunded, status: refunded === row.total_paise ? "refunded" : "paid",
    });
    await projectEntitlements(trx, business, row.gateway_environment);
  });
}

export async function reconcileOrder(row: ProOrder, provider: PaymentProvider, db: Knex = sql, now = new Date()) {
  if (row.provider_name !== provider.name || row.gateway_environment !== provider.environment) {
    throw new BillingError("This purchase belongs to a different payment provider or environment.", 409);
  }
  let order: ProviderOrder;
  if (row.provider_order_id) order = await provider.getOrder(row.provider_order_id);
  else {
    const found = await provider.findOrders(row.id);
    if (found.length !== 1) throw new BillingError("Order creation is unresolved; support must check the original receipt before retrying.", 409);
    order = found[0];
  }
  checkOrder(row, order);
  const payments = await provider.payments(order.id);
  // Process failures first so a later capture is the final state.
  payments.sort((a, b) => Number(["captured", "refunded"].includes(a.status)) - Number(["captured", "refunded"].includes(b.status)));
  for (const payment of payments) await applyProviderPayment(row.business_id, row.id, order, payment, db, now);
  if (["EXPIRED", "TERMINATED"].includes(order.state)) {
    await db("bw_pro_orders").where("id", row.id).whereNull("payment_id").update({
      status: "expired", checked_at: now.toISOString(),
    });
  }
  if (!payments.length) {
    await db.transaction(async (trx) => {
      await trx("bw_businesses").where("id", row.business_id).forUpdate().first();
      const current = await trx<ProOrder>("bw_pro_orders").where("id", row.id).first();
      if (!current!.payment_id) await trx("bw_pro_orders").where("id", row.id).update({
        provider_order_id: order.id,
        status: ["EXPIRED", "TERMINATED"].includes(order.state) ? "expired" : "pending",
        checked_at: now.toISOString(),
      });
    });
  }
  return payments;
}

/** Bounded request-time work; CLI can reconcile the entire ledger without workers. */
export async function reconcileBusiness(businessId: string, provider: PaymentProvider, db: Knex = sql) {
  const rows = await db<ProOrder>("bw_pro_orders").where({
    business_id: businessId, provider_name: provider.name, gateway_environment: provider.environment,
  }).orderBy("created_at", "desc").limit(20);
  for (const row of rows) await reconcileOrder(row, provider, db);
}

export const AUTO_REFUND_WINDOW_DAYS = 7;
const AUTO_REFUND_WINDOW_MS = AUTO_REFUND_WINDOW_DAYS * 24 * 60 * 60 * 1000;

/**
 * Policy rule: a business may receive an automatic full refund on cancellation
 * ONLY within 7 calendar days of its FIRST successful Pro purchase in the
 * active gateway environment. Renewal purchases never restart the window.
 */
export function findAutoRefundEligiblePurchase(
  orders: ProOrder[],
  environment: GatewayEnvironment,
  now = new Date(),
): ProOrder | null {
  const capturedInEnv = orders.filter(
    (row) => row.gateway_environment === environment && Boolean(row.captured_at),
  );
  if (capturedInEnv.length !== 1) return null;
  const first = capturedInEnv[0];
  if (
    first.status !== "paid" ||
    first.refunded_paise > 0 ||
    first.provider_name !== "cashfree" ||
    !first.provider_order_id ||
    !first.captured_at
  ) {
    return null;
  }
  const capturedMs = Date.parse(first.captured_at);
  if (!Number.isFinite(capturedMs)) return null;
  const elapsed = now.getTime() - capturedMs;
  if (elapsed < 0 || elapsed > AUTO_REFUND_WINDOW_MS) return null;
  return first;
}

export async function cancelRenewal(
  businessId: string,
  provider?: PaymentProvider | null,
  db: Knex = sql,
  now = new Date(),
): Promise<{
  refunded: boolean;
  refundStatus: string | null;
  refundId: string | null;
  purchaseId: string | null;
}> {
  let eligible: ProOrder | null = null;
  if (provider?.createRefund) {
    const orders = await db<ProOrder>("bw_pro_orders")
      .where({ business_id: businessId, gateway_environment: provider.environment })
      .orderBy("created_at", "asc");
    eligible = findAutoRefundEligiblePurchase(orders, provider.environment, now);
  }

  let refundStatus: string | null = null;
  let refundId: string | null = null;
  let refundedAmountPaise = 0;

  if (eligible && provider?.createRefund && eligible.provider_order_id) {
    refundId = `ve_ref_${eligible.id.replaceAll("-", "").slice(0, 32)}`;
    const refund = await provider.createRefund(
      eligible.provider_order_id,
      refundId,
      eligible.total_paise,
      "VianEasy 7-day first-purchase cancellation refund",
    );
    refundStatus = refund.status;
    if (refund.status === "REJECTED" || refund.status === "CANCELLED") {
      throw new BillingError(
        "Cashfree could not process the automatic refund right now. Please email hello@viantechnovations.com with your payment reference.",
        502,
      );
    }
    if (refund.status === "SUCCESS" || refund.status === "PENDING" || refund.status === "PENDING_APPROVAL") {
      refundedAmountPaise = Math.min(eligible.total_paise, refund.amount);
    }
  }

  await db.transaction(async (trx) => {
    const business = await trx("bw_businesses").where("id", businessId).forUpdate().first();
    if (!business) throw new BillingError("Business not found.", 404);
    const data = JSON.parse(business.data);
    data._billing = { ...data._billing, cancelledAt: data._billing?.cancelledAt ?? now.toISOString() };
    await trx("bw_businesses").where("id", businessId).update({ data: JSON.stringify(data) });

    if (eligible && refundedAmountPaise === eligible.total_paise) {
      await trx("bw_pro_orders").where("id", eligible.id).update({
        refunded_paise: refundedAmountPaise,
        status: "refunded",
        checked_at: now.toISOString(),
      });
      await projectEntitlements(trx, { id: business.id, data: JSON.stringify(data) }, eligible.gateway_environment);
    }
  });

  return {
    refunded: Boolean(eligible && refundStatus),
    refundStatus,
    refundId,
    purchaseId: eligible?.id ?? null,
  };
}

export async function billingStatus(businessId: string, db: Knex = sql, now = new Date()) {
  const business = await db("bw_businesses").where("id", businessId).first();
  if (!business) throw new BillingError("Business not found.", 404);
  const data = JSON.parse(business.data), entitlement = resolveEntitlement(data, now);
  const rows = await db<ProOrder>("bw_pro_orders").where("business_id", businessId).orderBy("created_at", "desc").limit(100);
  const readiness = checkoutReadiness();
  const latest = rows.find((row) => row.gateway_environment === readiness.mode);
  const cancelledAt = data._billing?.cancelledAt ?? null;
  const unresolved = rows.find((row) => row.provider_name === "cashfree" && row.gateway_environment === readiness.mode &&
    ["creating", "pending", "failed"].includes(row.status));
  const status =
    latest && ["creating", "pending", "failed", "expired"].includes(latest.status)
      ? latest.status === "creating" ? "pending" : latest.status
      : entitlement.entitlementStatus !== "active" && latest?.status === "refunded"
        ? "refunded"
        : cancelledAt && entitlement.entitlementStatus === "active"
          ? "cancelled"
          : entitlement.entitlementStatus === "active"
            ? "paid"
            : entitlement.entitlementStatus;
  const pricingTier = await resolvePricingTier(db, businessId, readiness.mode);
  return GetProBillingResponse.parse({
    ...readiness, status, cancelledAt, policyVersion: SUBSCRIPTION_POLICY_VERSION, pricingTier,
    ...(unresolved ? { resumeInput: {
      cadence: unresolved.cadence, buyer: JSON.parse(unresolved.snapshot).buyer,
      customerPhone: JSON.parse(unresolved.snapshot).customerPhone,
      policyVersion: JSON.parse(unresolved.snapshot).policyVersion, requestKey: unresolved.id,
    } } : {}),
    purchases: rows.map((r) => ({
      id: r.id, provider: r.provider_name, mode: r.gateway_environment, cadence: r.cadence, status: r.status, totalPaise: r.total_paise,
      createdAt: r.created_at, serviceStart: r.service_start, serviceEnd: r.service_end,
      paymentId: r.payment_id, refundedPaise: r.refunded_paise,
    })),
  });
}
