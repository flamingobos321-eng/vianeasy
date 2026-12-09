import { sql } from "./db/connection";
import { reconcileOrder, type ProOrder } from "./lib/pro-billing";
import { cashfreeProvider } from "./lib/cashfree";
import { logger } from "./lib/logger";

// Run once on demand or with a host cron; no resident worker or second server.
// Read each row again through the business-locked transition. Continue on errors
// so one provider outage/conflict does not hide the rest. Nonzero exit alerts cron.
async function main() {
  const provider = cashfreeProvider();
  let cursor = "";
  let failures = 0, checked = 0;
  for (;;) {
    const rows = await sql<ProOrder>("bw_pro_orders").where("id", ">", cursor).orderBy("id").limit(50);
    if (!rows.length) break;
    for (const row of rows) {
      if (row.provider_name !== provider.name || row.gateway_environment !== provider.environment) {
        cursor = row.id;
        continue;
      }
      try { await reconcileOrder(row, provider); checked++; }
      catch { failures++; logger.warn({ purchaseId: row.id }, "Subscription purchase needs reconciliation"); }
      cursor = row.id;
    }
  }
  logger.info({ checked, failures }, "Subscription reconciliation finished");
  if (failures) process.exitCode = 1;
}
main().catch(() => { logger.error("Subscription reconciliation could not run"); process.exitCode = 1; })
  .finally(() => sql.destroy());
