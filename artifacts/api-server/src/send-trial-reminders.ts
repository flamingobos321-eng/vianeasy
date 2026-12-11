import { sql } from "./db/connection";
import { logger } from "./lib/logger";
import { processTrialReminderEmails } from "./lib/trial-reminders";

const dryRun = process.argv.includes("--dry-run");

processTrialReminderEmails({ dryRun })
  .then((summary) => {
    logger.info(summary, dryRun ? "Trial reminder dry-run complete" : "Trial reminder run complete");
  })
  .catch((err) => {
    logger.error({ err }, "Trial reminder run failed");
    process.exitCode = 1;
  })
  .finally(() => sql.destroy());
