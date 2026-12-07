import { Router } from "express";
import { GetSubscriptionInvoiceParams, GetSubscriptionInvoiceResponse, ListSubscriptionInvoicesResponse } from "@workspace/api-zod";
import { businessId, requireBusiness, requireUser } from "./billing-context";
import { getSubscriptionInvoice, listSubscriptionInvoices } from "../lib/subscription-invoices";

const router = Router();
router.use("/subscription/invoices", requireUser, requireBusiness, (_req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  next();
});
router.get("/subscription/invoices", async (_req, res): Promise<void> => {
  res.json(ListSubscriptionInvoicesResponse.parse(await listSubscriptionInvoices(businessId(res.locals))));
});
router.get("/subscription/invoices/:id", async (req, res): Promise<void> => {
  const { id } = GetSubscriptionInvoiceParams.parse(req.params);
  res.json(GetSubscriptionInvoiceResponse.parse(await getSubscriptionInvoice(businessId(res.locals), id)));
});
export default router;
