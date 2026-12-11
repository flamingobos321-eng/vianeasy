import { Router } from "express";
import {
  GetAdminAccessResponse,
  GetAdminSubscriptionOverviewResponse,
  UpdateAdminSubscriptionConfigBody,
  UpdateAdminSubscriptionConfigResponse,
} from "@workspace/api-zod";
import { requireUser, type Context } from "./billing-context";
import { isPlatformAdmin, requireAdmin } from "../lib/admin-auth";
import { getPlatformConfig, listAdminAuditLogs, updatePlatformConfig } from "../lib/admin-config";
import { computeAdminSubscriptionMetrics } from "../lib/admin-metrics";
import { getEmailSenderConfig } from "../lib/resend-email";
import { processTrialReminderEmails } from "../lib/trial-reminders";

const router = Router();

router.get("/admin/access", requireUser, (req, res): void => {
  res.json(GetAdminAccessResponse.parse({ isAdmin: isPlatformAdmin(req) }));
});

router.get("/admin/subscriptions/overview", requireUser, requireAdmin, async (_req, res): Promise<void> => {
  const [metrics, configRecord, auditLogs] = await Promise.all([
    computeAdminSubscriptionMetrics(),
    getPlatformConfig(),
    listAdminAuditLogs(50),
  ]);
  res.json(GetAdminSubscriptionOverviewResponse.parse({ metrics, configRecord, auditLogs }));
});

router.put("/admin/subscriptions/config", requireUser, requireAdmin, async (req, res): Promise<void> => {
  const ctx = res.locals.billing as Context;
  const input = UpdateAdminSubscriptionConfigBody.parse(req.body);
  const record = await updatePlatformConfig(ctx.userId, input);
  res.json(UpdateAdminSubscriptionConfigResponse.parse(record));
});

router.get("/admin/trial-reminders/status", requireUser, requireAdmin, (_req, res): void => {
  res.json(getEmailSenderConfig());
});

router.post("/admin/trial-reminders/run", requireUser, requireAdmin, async (req, res): Promise<void> => {
  const dryRun = Boolean((req.body as { dryRun?: unknown } | undefined)?.dryRun);
  const summary = await processTrialReminderEmails({ dryRun });
  res.json(summary);
});

export default router;
