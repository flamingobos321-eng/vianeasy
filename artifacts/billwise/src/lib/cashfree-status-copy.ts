export type CashfreeCheckoutMode = "sandbox" | "production";

export function cashfreeCheckoutStatusCopy(
  mode: CashfreeCheckoutMode,
  checkoutAvailable: boolean,
) {
  if (mode === "production") {
    return checkoutAvailable
      ? {
          title: "PRODUCTION CHECKOUT ENABLED",
          message: "Continuing may collect a real payment. Renewal is manual; there is no automatic debit.",
        }
      : {
          title: "LIVE CHECKOUT LOCKED",
          message: "No live payment can be started. Renewal is manual; there is no automatic debit.",
        };
  }

  return checkoutAvailable
    ? {
        title: "SANDBOX · NO REAL CHARGES",
        message: "Test checkout is enabled; sandbox payments do not collect real money. Renewal is manual.",
      }
    : {
        title: "SANDBOX CHECKOUT LOCKED",
        message: "Test checkout is disabled. No sandbox payment can be started.",
      };
}
