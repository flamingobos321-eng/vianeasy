import type { Knex } from "knex";
import type {
  FoundingMemberStatus,
  FoundingOfferAvailability,
  PublicFoundingSupporters,
} from "@workspace/api-zod";
import { sql } from "../db/connection";
import { BillingError } from "./billing-math";
import { getPlatformConfig } from "./admin-config";
import type { GatewayEnvironment } from "./payment-provider";

export const PRIORITY_FEEDBACK_EMAIL = "support@vianeasy.com";

export interface StoredFoundingMember {
  active?: boolean;
  earlyAccessEnabled?: boolean;
  publicRecognitionOptIn?: boolean;
  grantedAt?: string | null;
  updatedAt?: string;
}

interface ProOrderRow {
  business_id: string;
  status: string;
  gateway_environment: string;
  snapshot: string;
  captured_at: string | null;
}

function currentEnvironment(env?: GatewayEnvironment): GatewayEnvironment {
  if (env) return env;
  return process.env.CASHFREE_ENVIRONMENT === "production" ? "production" : "sandbox";
}

function isFoundingOrderSnapshot(snapshot: string): boolean {
  try {
    const parsed = JSON.parse(snapshot) as { pricingTier?: unknown };
    return parsed?.pricingTier !== "standard";
  } catch {
    return true;
  }
}

/** Counts real Founding Members strictly from database records against admin-configured cap. */
export async function getFoundingOfferAvailability(
  db: Knex | Knex.Transaction = sql,
  environment?: GatewayEnvironment,
): Promise<FoundingOfferAvailability> {
  const env = currentEnvironment(environment);
  const { config } = await getPlatformConfig(db);
  const foundingIds = new Set<string>();

  if (await db.schema.hasTable("bw_pro_orders")) {
    const paidOrders = await db<ProOrderRow>("bw_pro_orders")
      .where({ status: "paid", gateway_environment: env })
      .select("business_id", "snapshot");
    for (const order of paidOrders) {
      if (isFoundingOrderSnapshot(order.snapshot)) {
        foundingIds.add(order.business_id);
      }
    }
  }

  if (await db.schema.hasTable("bw_businesses")) {
    const businesses = (await db("bw_businesses").select("id", "data")) as { id: string; data: string }[];
    for (const biz of businesses) {
      try {
        const parsed = JSON.parse(biz.data) as { _foundingMember?: StoredFoundingMember };
        if (parsed?._foundingMember?.active) {
          foundingIds.add(biz.id);
        }
      } catch {
        // Ignore malformed business JSON safely.
      }
    }
  }

  const maxSlots = Math.max(0, config.foundingOffer.maxSlots);
  const usedSlots = foundingIds.size;
  const availableSlots = Math.max(0, maxSlots - usedSlots);
  const enabled = Boolean(config.foundingOffer.enabled);

  return {
    enabled,
    maxSlots,
    usedSlots,
    availableSlots,
    slotsOpen: enabled && availableSlots > 0,
  };
}

/** Resolves a single business's Founding Member status and real launch-slot availability. */
export async function getFoundingMemberStatus(
  business: { id: string; data: string },
  db: Knex | Knex.Transaction = sql,
  environment?: GatewayEnvironment,
): Promise<FoundingMemberStatus> {
  const env = currentEnvironment(environment);
  const availability = await getFoundingOfferAvailability(db, env);
  let stored: StoredFoundingMember | undefined;
  try {
    const parsed = JSON.parse(business.data) as { _foundingMember?: StoredFoundingMember };
    stored = parsed?._foundingMember;
  } catch {
    stored = undefined;
  }

  let earliestFoundingOrderAt: string | null = null;
  let hasFoundingOrder = false;
  if (await db.schema.hasTable("bw_pro_orders")) {
    const orders = await db<ProOrderRow>("bw_pro_orders")
      .where({ business_id: business.id, status: "paid", gateway_environment: env })
      .orderBy("created_at", "asc")
      .select("business_id", "snapshot", "captured_at");
    for (const order of orders) {
      if (isFoundingOrderSnapshot(order.snapshot)) {
        hasFoundingOrder = true;
        earliestFoundingOrderAt = earliestFoundingOrderAt ?? order.captured_at ?? null;
      }
    }
  }

  const isFoundingMember = Boolean(stored?.active || hasFoundingOrder);
  return {
    isFoundingMember,
    earlyAccessEnabled: isFoundingMember ? (stored?.earlyAccessEnabled ?? true) : false,
    // Public supporter recognition defaults strictly to OFF until the member opts in.
    publicRecognitionOptIn: isFoundingMember ? Boolean(stored?.publicRecognitionOptIn) : false,
    grantedAt: isFoundingMember ? (stored?.grantedAt ?? earliestFoundingOrderAt) : null,
    priorityFeedbackEmail: PRIORITY_FEEDBACK_EMAIL,
    availability,
  };
}

export async function setFoundingRecognitionOptIn(
  businessId: string,
  publicRecognitionOptIn: boolean,
  db: Knex = sql,
  now: Date = new Date(),
  environment?: GatewayEnvironment,
): Promise<FoundingMemberStatus> {
  const env = currentEnvironment(environment);
  return db.transaction(async (trx) => {
    const business = (await trx("bw_businesses").where("id", businessId).forUpdate().first()) as
      | { id: string; data: string }
      | undefined;
    if (!business) throw new BillingError("Business not found.", 404);

    const currentStatus = await getFoundingMemberStatus(business, trx, env);
    if (!currentStatus.isFoundingMember) {
      throw new BillingError("Only Founding Members can update supporter recognition preferences.", 403);
    }

    const data = JSON.parse(business.data) as Record<string, unknown>;
    const existing = (data._foundingMember as StoredFoundingMember | undefined) ?? {};
    data._foundingMember = {
      ...existing,
      active: true,
      earlyAccessEnabled: existing.earlyAccessEnabled ?? true,
      publicRecognitionOptIn: Boolean(publicRecognitionOptIn),
      grantedAt: existing.grantedAt ?? currentStatus.grantedAt ?? now.toISOString(),
      updatedAt: now.toISOString(),
    } satisfies StoredFoundingMember;

    const updatedJson = JSON.stringify(data);
    await trx("bw_businesses").where("id", businessId).update({ data: updatedJson });
    return getFoundingMemberStatus({ id: business.id, data: updatedJson }, trx, env);
  });
}

/** Lists only business names for verified Founding Members who explicitly opted in to public recognition. */
export async function listPublicFoundingSupporters(
  db: Knex | Knex.Transaction = sql,
  environment?: GatewayEnvironment,
): Promise<PublicFoundingSupporters> {
  const env = currentEnvironment(environment);
  const paidFoundingIds = new Set<string>();

  if (await db.schema.hasTable("bw_pro_orders")) {
    const paidOrders = await db<ProOrderRow>("bw_pro_orders")
      .where({ status: "paid", gateway_environment: env })
      .select("business_id", "snapshot");
    for (const order of paidOrders) {
      if (isFoundingOrderSnapshot(order.snapshot)) {
        paidFoundingIds.add(order.business_id);
      }
    }
  }

  const supporters: PublicFoundingSupporters["supporters"] = [];
  if (await db.schema.hasTable("bw_businesses")) {
    const businesses = (await db("bw_businesses").select("id", "data")) as { id: string; data: string }[];
    for (const biz of businesses) {
      try {
        const parsed = JSON.parse(biz.data) as {
          name?: unknown;
          _foundingMember?: StoredFoundingMember;
        };
        const stored = parsed?._foundingMember;
        const isVerifiedFoundingMember = Boolean(stored?.active || paidFoundingIds.has(biz.id));
        if (!isVerifiedFoundingMember || stored?.publicRecognitionOptIn !== true) {
          continue;
        }
        const businessName = typeof parsed?.name === "string" ? parsed.name.trim() : "";
        if (!businessName) continue;
        supporters.push({ businessName });
      } catch {
        // Ignore malformed business JSON safely.
      }
    }
  }

  supporters.sort((a, b) => a.businessName.localeCompare(b.businessName, "en", { sensitivity: "base" }));
  return { supporters };
}
