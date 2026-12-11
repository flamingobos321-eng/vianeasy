import { Router, type IRouter } from "express";
import healthRouter from "./health";
import workspaceRouter from "./workspace";
import customersRouter from "./customers";
import productsRouter from "./products";
import documentsRouter from "./documents";
import insightsRouter from "./insights";
import demoRouter from "./demo";
import businessLogosRouter from "./business-logos";
import subscriptionInvoicesRouter from "./subscription-invoices";
import proBillingRouter from "./pro-billing";
import adminRouter from "./admin";
import referralsRouter from "./referrals";
import emailPreferencesRouter from "./email-preferences";

const router: IRouter = Router();

router.use(healthRouter);
router.use(demoRouter);
router.use(emailPreferencesRouter);
router.use(workspaceRouter);
router.use(businessLogosRouter);
router.use(customersRouter);
router.use(productsRouter);
router.use(documentsRouter);
router.use(insightsRouter);
router.use(subscriptionInvoicesRouter);
router.use(proBillingRouter);
router.use(adminRouter);
router.use(referralsRouter);

export default router;
