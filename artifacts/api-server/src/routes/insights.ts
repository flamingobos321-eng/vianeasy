import { Router } from "express";
import {
  GetDashboardResponse, GetActivityResponse, GetReportsQueryParams, GetReportsResponse, GetSubscriptionResponse,
} from "@workspace/api-zod";
import { sql } from "../db/connection";
import { allDocuments, customerViews } from "../lib/billing-store";
import { activeInvoices, dashboardSummary, monthlySeries, sumMoney } from "../lib/billing-summary";
import { today, BillingError } from "../lib/billing-math";
import { requireUser, requireBusiness, businessId, type Context } from "./billing-context";
import { resolveEntitlement, usageWindow } from "../lib/plan-entitlements";

const router = Router();
router.use(["/dashboard", "/activity", "/reports", "/subscription"], requireUser, requireBusiness);
router.get("/dashboard", async (_req, res): Promise<void> => {
  const b = businessId(res.locals);
  const docs = await allDocuments(b);
  res.json(GetDashboardResponse.parse(dashboardSummary(docs, await customerViews(b, docs))));
});
router.get("/activity", async (_req, res): Promise<void> => {
  const rows = await sql("bw_activity").where("business_id", businessId(res.locals)).orderBy("date", "desc").limit(20);
  res.json(GetActivityResponse.parse(rows));
});
router.get("/reports", async (req, res): Promise<void> => {
  const { month = today().slice(0, 7) } = GetReportsQueryParams.parse(req.query);
  if (Number(month.slice(5)) < 1 || Number(month.slice(5)) > 12) throw new BillingError("Choose a valid month.");
  const docs = await allDocuments(businessId(res.locals));
  const active = activeInvoices(docs);
  const period = active.filter((d) => d.date.startsWith(month));
  res.json(GetReportsResponse.parse({
    month, invoiced: sumMoney(period, (d) => d.total),
    collected: sumMoney(active.flatMap((d) => d.payments).filter((p) => p.date.startsWith(month)), (p) => p.amount),
    taxable: sumMoney(period, (d) => d.subtotal), tax: sumMoney(period, (d) => d.reverseCharge ? 0 : d.cgst + d.sgst + d.igst),
    outstanding: sumMoney(active, (d) => d.balance),
    overdue: sumMoney(active.filter((d) => d.status === "overdue"), (d) => d.balance),
    documents: period, monthly: monthlySeries(docs),
  }));
});
router.get("/subscription", async (_req, res): Promise<void> => {
  const ctx = res.locals.billing as Context;
  const window = usageWindow();
  const entitlement = resolveEntitlement(JSON.parse(ctx.business!.data));
  const usage = await sql("bw_documents").where("business_id", ctx.business!.id)
    .where("created_at", ">=", window.start).where("created_at", "<", window.end).select("kind").count({ count: "*" }).groupBy("kind") as { kind: string; count: string | number }[];
  res.json(GetSubscriptionResponse.parse({
    ...entitlement, period: window.period,
    invoiceUsage: Number(usage.find((u) => u.kind === "invoice")?.count ?? 0),
    quotationUsage: Number(usage.find((u) => u.kind === "quotation")?.count ?? 0),
    checkoutAvailable: false,
  }));
});
export default router;
