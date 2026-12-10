import { Router } from "express";
import {
  ClaimReferralCodeBody,
  ClaimReferralCodeResponse,
  GetReferralsResponse,
} from "@workspace/api-zod";
import { sql } from "../db/connection";
import { requireBusiness, requireUser, type Context } from "./billing-context";
import { claimReferral, getReferralSummary } from "../lib/referrals";

const router = Router();
router.use("/referrals", requireUser, requireBusiness);

router.get("/referrals", async (_req, res): Promise<void> => {
  const business = (res.locals.billing as Context).business!;
  const summary = await getReferralSummary(business);
  res.json(GetReferralsResponse.parse(summary));
});

router.post("/referrals/claim", async (req, res): Promise<void> => {
  const business = (res.locals.billing as Context).business!;
  const input = ClaimReferralCodeBody.parse(req.body);
  await sql.transaction(async (trx) => {
    await trx("bw_businesses").where({ id: business.id }).forUpdate().first();
    await claimReferral(business, input.code, trx);
  });
  const summary = await getReferralSummary(business);
  res.json(ClaimReferralCodeResponse.parse(summary));
});

export default router;
