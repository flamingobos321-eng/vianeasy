import { createHash } from "node:crypto";
import { z } from "zod";
import type { Knex } from "knex";
import { sql } from "../db/connection";
import { BillingError } from "./billing-math";
import type { PaymentProvider } from "./payment-provider";
import { cashfreePaise } from "./cashfree";
import { reconcileOrder, type ProOrder } from "./pro-billing";

const orderRef = z.object({ order_id: z.string().regex(/^[A-Za-z0-9_-]{3,45}$/) });
const paymentRef = z.union([
  z.string().regex(/^\d{1,40}$/), z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
]).transform(String);
const eventSchema = z.object({
  type: z.string().min(1).max(80),
  data: z.object({
    order: orderRef.optional(), order_id: z.string().optional(),
    payment: z.object({ cf_payment_id: paymentRef }).optional(),
    refund: z.object({
      order_id: z.string().optional(), cf_payment_id: paymentRef.optional(),
      refund_status: z.string().optional(), refund_amount: z.number().nonnegative().optional(),
    }).optional(),
  }),
});
const supported = new Set([
  "PAYMENT_SUCCESS_WEBHOOK", "PAYMENT_FAILED_WEBHOOK", "PAYMENT_USER_DROPPED_WEBHOOK",
  "REFUND_STATUS_WEBHOOK", "AUTO_REFUND_STATUS_WEBHOOK",
]);

/** Cashfree signs timestamp + raw bytes, base64 encoded, using the API secret. */
export async function processCashfreeEvent(raw: Buffer, signature: string, timestamp: string, provider: PaymentProvider, db: Knex = sql) {
  if (provider.name !== "cashfree" || !provider.verifyWebhook(raw, signature, timestamp)) {
    throw new BillingError("Invalid Cashfree webhook signature.", 401);
  }
  const hash = createHash("sha256").update(raw).digest("hex");
  // Content-based identity survives provider retries with a different timestamp.
  // A reformatted event still cannot issue another invoice/period for a payment.
  const eventId = `cashfree:${provider.environment}:${hash}`;
  if (await db("bw_pro_events").where("id", eventId).first()) return;
  let json: unknown;
  try { json = JSON.parse(raw.toString("utf8")); } catch { throw new BillingError("Invalid webhook JSON."); }
  const event = eventSchema.parse(json);
  if (supported.has(event.type)) {
    const id = event.data.order?.order_id ?? event.data.refund?.order_id ?? event.data.order_id;
    if (!id) throw new BillingError("Cashfree event has no order reference.");
    const row = await db<ProOrder>("bw_pro_orders").where({
      id, provider_name: "cashfree", gateway_environment: provider.environment,
    }).first();
    // Ignore unrelated orders on the same merchant account. Never infer tenant
    // ownership from webhook customer fields or grant from the signed body alone.
    if (row) {
      const observed = await reconcileOrder(row, provider, db);
      if (event.type.startsWith("PAYMENT_")) {
        const payment = observed.find((p) => p.id === event.data.payment?.cf_payment_id);
        const expectedCaptured = event.type === "PAYMENT_SUCCESS_WEBHOOK";
        if (!payment || (expectedCaptured ? !payment.captured : !["failed", "captured", "refunded"].includes(payment.status))) {
          // Gateway replication can lag its notification. Keep the delivery
          // unacknowledged so its normal retry observes the confirmed state.
          throw new BillingError("Cashfree event is awaiting payment confirmation. Retry delivery.", 503);
        }
      }
      if (event.data.refund?.refund_status === "SUCCESS") {
        const refund = event.data.refund;
        const payment = observed.find((p) => p.id === refund.cf_payment_id);
        if (!payment || refund.refund_amount === undefined || payment.amount_refunded < cashfreePaise(refund.refund_amount)) {
          throw new BillingError("Cashfree event is awaiting refund confirmation. Retry delivery.", 503);
        }
      }
    }
  }
  await db("bw_pro_events").insert({
    id: eventId, body_hash: hash, event_type: event.type, processed_at: new Date().toISOString(),
  }).onConflict("id").ignore();
}
