export type CashfreeCheckout = (options: {
  paymentSessionId: string; redirectTarget: "_modal";
}) => Promise<{ error?: unknown } | undefined>;

/** Every SDK outcome checks the server-owned purchase; none activates Pro here. */
export async function runCashfreeCheckout(
  checkout: CashfreeCheckout,
  order: { paymentSessionId: string; purchaseId: string },
  verify: (purchaseId: string) => Promise<void>,
) {
  try {
    return await checkout({ paymentSessionId: order.paymentSessionId, redirectTarget: "_modal" });
  } finally {
    await verify(order.purchaseId);
  }
}
