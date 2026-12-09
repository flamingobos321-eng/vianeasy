import { Router, raw } from "express";
import { rateLimit } from "express-rate-limit";
import { processCashfreeEvent } from "../lib/pro-events";
import { cashfreeProvider } from "../lib/cashfree";
import { BillingError } from "../lib/billing-math";

const router = Router();
router.post("/api/subscription/webhook",
  rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: "draft-8", legacyHeaders: false }),
  raw({ type: "application/json", limit: "256kb" }),
  async (req, res): Promise<void> => {
    if (!Buffer.isBuffer(req.body)) throw new BillingError("Webhook requires a raw JSON body.");
    await processCashfreeEvent(req.body, req.get("x-webhook-signature") ?? "",
      req.get("x-webhook-timestamp") ?? "", cashfreeProvider());
    res.json({ success: true });
  },
);
export default router;
