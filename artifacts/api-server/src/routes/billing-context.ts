import { getAuth } from "@clerk/express";
import type { RequestHandler } from "express";
import { sql } from "../db/connection";
import type { BusinessRow } from "../lib/billing-store";
import { BillingError } from "../lib/billing-math";

export interface Context { userId: string; business?: BusinessRow }
export const requireUser: RequestHandler = (req, res, next) => {
  const userId = getAuth(req).userId;
  if (!userId) {
    res.status(401).json({ error: "Sign in to access your business." });
    return;
  }
  res.locals.billing = { userId } satisfies Context;
  next();
};
export const requireBusiness: RequestHandler = async (_req, res, next) => {
  const ctx = res.locals.billing as Context;
  ctx.business = await sql<BusinessRow>("bw_businesses").where("owner_id", ctx.userId).first();
  if (!ctx.business) throw new BillingError("Set up your business first.", 409);
  next();
};
export const businessId = (locals: Record<string, unknown>) => (locals.billing as Context).business!.id;
export function validateContact(input: { name: string; email?: string; phone?: string; gstin?: string; stateCode?: string; upiId?: string }) {
  if (input.name.trim().length < 2) throw new BillingError("Enter a name of at least 2 characters.");
  if (input.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) throw new BillingError("Enter a valid email address.");
  if (input.phone && !/^[6-9]\d{9}$/.test(input.phone)) throw new BillingError("Enter a valid 10-digit Indian mobile number.");
  if (input.stateCode && !/^(0[1-9]|[12]\d|3[0-8]|97|99)$/.test(input.stateCode)) throw new BillingError("Choose a valid Indian state or territory.");
  if (input.gstin) {
    if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(input.gstin)) throw new BillingError("Enter a valid 15-character GSTIN.");
    if (input.stateCode && input.gstin.slice(0, 2) !== input.stateCode) throw new BillingError("GSTIN state code must match the selected state.");
  }
  if (input.upiId && !/^[A-Za-z0-9._-]+@[A-Za-z][A-Za-z0-9.-]*$/.test(input.upiId)) throw new BillingError("Enter a valid UPI ID.");
}
