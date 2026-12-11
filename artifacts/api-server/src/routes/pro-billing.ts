import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { CreateProCheckoutBody, CreateProCheckoutResponse, VerifyProPaymentBody } from "@workspace/api-zod";
import { businessId, requireBusiness, requireUser } from "./billing-context";
import { billingStatus, cancelRenewal, createCheckout, ownedOrder, reconcileBusiness, reconcileOrder } from "../lib/pro-billing";
import { cashfreeProvider, requireCashfreeCheckoutReady } from "../lib/cashfree";

const router = Router();
router.use(["/subscription/billing", "/subscription/checkout", "/subscription/verify", "/subscription/reconcile", "/subscription/cancel"], requireUser, requireBusiness);
router.use(["/subscription/checkout", "/subscription/verify", "/subscription/reconcile"], rateLimit({
  windowMs: 60_000, limit: 12, keyGenerator: (_req, res) => businessId(res.locals),
  standardHeaders: "draft-8", legacyHeaders: false,
  message: { error: "Please wait a minute before checking or retrying this payment." },
}));
router.get("/subscription/billing", async (_req, res): Promise<void> => {
  res.json(await billingStatus(businessId(res.locals)));
});
router.post("/subscription/checkout", async (req, res): Promise<void> => {
  requireCashfreeCheckoutReady();
  const input = CreateProCheckoutBody.strict().parse(req.body);
  res.json(CreateProCheckoutResponse.parse(await createCheckout(businessId(res.locals), input, cashfreeProvider())));
});
router.post("/subscription/verify", async (req, res): Promise<void> => {
  const input = VerifyProPaymentBody.strict().parse(req.body);
  const id = businessId(res.locals);
  const purchase = await ownedOrder(id, input.purchaseId);
  // The browser may ask for a status check, but it supplies no payment amount,
  // success flag or plan. Fresh authenticated gateway reads determine access.
  await reconcileOrder(purchase, cashfreeProvider());
  res.json(await billingStatus(id));
});
router.post("/subscription/reconcile", async (_req, res): Promise<void> => {
  const id = businessId(res.locals);
  await reconcileBusiness(id, cashfreeProvider());
  res.json(await billingStatus(id));
});
router.post("/subscription/cancel", async (_req, res): Promise<void> => {
  const id = businessId(res.locals);
  let provider = null;
  try {
    provider = cashfreeProvider();
  } catch {
    provider = null;
  }
  await cancelRenewal(id, provider);
  res.json(await billingStatus(id));
});
export default router;
