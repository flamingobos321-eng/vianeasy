import { cleanupHostedLogoUploads } from "./lib/logo-cleanup";
import { logger } from "./lib/logger";

try {
  const deleted = await cleanupHostedLogoUploads();
  logger.info({ deleted }, "Expired logo staging cleanup finished");
} catch (err) {
  logger.error({ err }, "Logo staging cleanup failed");
  process.exitCode = 1;
}
