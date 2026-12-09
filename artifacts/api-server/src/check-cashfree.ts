import { cashfreeProvider } from "./lib/cashfree";
import { logger } from "./lib/logger";
import { BillingError } from "./lib/billing-math";

async function main() {
  const provider = cashfreeProvider();
  await provider.checkConnection();
  logger.info({ environment: provider.environment }, "Cashfree API authentication succeeded; no order or payment was created");
}
main().catch((error) => {
  logger.error({ reason: error instanceof BillingError ? error.message : "Unexpected Cashfree response" },
    "Cashfree connection check failed; no payment was created");
  process.exitCode = 1;
});
