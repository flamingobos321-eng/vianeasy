import { Router } from "express";
import {
  GetDashboardResponse, GetActivityResponse, GetReportsQueryParams, GetReportsResponse, GetSubscriptionResponse,
  GetGstReturnReportQueryParams, GetGstReturnReportResponse,
  GetPublicFoundingSupportersResponse,
  UpdateFoundingMemberPreferencesBody, UpdateFoundingMemberPreferencesResponse,
} from "@workspace/api-zod";
import { sql } from "../db/connection";
import { allDocuments, businessView, customerViews, type DocumentRow } from "../lib/billing-store";
import { activeCreditNotes, activeInvoices, dashboardSummary, monthlySeries, netMoney, sumMoney } from "../lib/billing-summary";
import { today, BillingError } from "../lib/billing-math";
import { requireUser, requireBusiness, businessId, type Context } from "./billing-context";
import { resolveEntitlement, usageWindow } from "../lib/plan-entitlements";
import { buildGstReturnReport } from "../lib/gst-return-report";
import { buildProReports } from "../lib/pro-reports";
import { checkoutReadiness } from "../lib/cashfree";
import { getFoundingMemberStatus, listPublicFoundingSupporters, setFoundingRecognitionOptIn } from "../lib/founding-member";

const router = Router();
router.get("/public/founding-supporters", async (_req, res): Promise<void> => {
  const result = await listPublicFoundingSupporters();
  res.json(GetPublicFoundingSupportersResponse.parse(result));
});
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
  const creditNotes = activeCreditNotes(docs);
  const periodInvoices = active.filter((d) => d.date.startsWith(month));
  const periodCreditNotes = creditNotes.filter((d) => d.date.startsWith(month));
  const period = [...periodInvoices, ...periodCreditNotes].sort((a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number));
  const ctx = res.locals.billing as Context;
  const proReports = resolveEntitlement(JSON.parse(ctx.business!.data)).plan === "pro"
    ? buildProReports(docs, month)
    : {};
  res.json(GetReportsResponse.parse({
    month, invoiced: netMoney(periodInvoices, periodCreditNotes, (d) => d.total),
    collected: sumMoney(active.flatMap((d) => d.payments).filter((p) => p.date.startsWith(month)), (p) => p.amount),
    taxable: netMoney(periodInvoices, periodCreditNotes, (d) => d.subtotal),
    tax: netMoney(periodInvoices, periodCreditNotes, (d) => d.reverseCharge ? 0 : d.cgst + d.sgst + d.igst),
    outstanding: sumMoney(active, (d) => d.balance),
    overdue: sumMoney(active.filter((d) => d.status === "overdue"), (d) => d.balance),
    documents: period, monthly: monthlySeries(docs), ...proReports,
  }));
});
router.get("/reports/gst-returns", async (req, res): Promise<void> => {
  const { month } = GetGstReturnReportQueryParams.parse(req.query);
  const ctx = res.locals.billing as Context;
  const business = ctx.business!;
  const rows = await sql<DocumentRow>("bw_documents")
    .where("business_id", business.id)
    .orderBy("date", "asc")
    .orderBy("number", "asc");
  const report = buildGstReturnReport(
    month,
    businessView(business),
    rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      date: row.date,
      number: row.number,
      state: row.state,
      totalPaise: row.total_paise,
      data: row.data,
    })),
  );
  res.json(GetGstReturnReportResponse.parse(report));
});
router.get("/subscription", async (_req, res): Promise<void> => {
  const ctx = res.locals.billing as Context;
  const window = usageWindow();
  const entitlement = resolveEntitlement(JSON.parse(ctx.business!.data));
  const [usage, foundingMember] = await Promise.all([
    sql("bw_documents").where("business_id", ctx.business!.id)
      .where("created_at", ">=", window.start).where("created_at", "<", window.end).select("kind").count({ count: "*" }).groupBy("kind") as Promise<{ kind: string; count: string | number }[]>,
    getFoundingMemberStatus(ctx.business!),
  ]);
  res.json(GetSubscriptionResponse.parse({
    ...entitlement, period: window.period,
    invoiceUsage: Number(usage.find((u) => u.kind === "invoice")?.count ?? 0),
    quotationUsage: Number(usage.find((u) => u.kind === "quotation")?.count ?? 0),
    checkoutAvailable: checkoutReadiness().checkoutAvailable,
    foundingMember,
  }));
});
router.patch("/subscription/founding-member", async (req, res): Promise<void> => {
  const ctx = res.locals.billing as Context;
  const input = UpdateFoundingMemberPreferencesBody.parse(req.body);
  const status = await setFoundingRecognitionOptIn(ctx.business!.id, input.publicRecognitionOptIn);
  res.json(UpdateFoundingMemberPreferencesResponse.parse(status));
});
export default router;
