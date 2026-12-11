import app from "./app";
import { logger } from "./lib/logger";
import { startLogoUploadCleanup } from "./lib/logo-cleanup";
import { resolveServerPort } from "./lib/server-port";
import { startTrialReminderScheduler } from "./lib/trial-reminders";

const rawPort = process.env["PORT"];
const port = resolveServerPort(rawPort);

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port, portSource: rawPort === undefined ? "default" : "environment" }, "Server listening");
  startLogoUploadCleanup();
  startTrialReminderScheduler();
});
