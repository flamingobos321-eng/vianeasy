import type { Knex } from "knex";

/** Additive, explicit migration shared by PostgreSQL preview and Hostinger MySQL. */
export async function ensureReferralSchema(db: Knex) {
  if (!(await db.schema.hasTable("bw_referral_codes"))) {
    await db.schema.createTable("bw_referral_codes", (t) => {
      t.string("business_id", 36).primary().references("id").inTable("bw_businesses");
      t.string("code", 24).notNullable().unique();
      t.string("created_at", 30).notNullable();
    });
  }
  if (!(await db.schema.hasTable("bw_referrals"))) {
    await db.schema.createTable("bw_referrals", (t) => {
      t.string("id", 36).primary();
      t.string("referrer_business_id", 36).notNullable().references("id").inTable("bw_businesses");
      t.string("referred_business_id", 36).notNullable().unique().references("id").inTable("bw_businesses");
      t.string("referrer_owner_id", 191).notNullable();
      t.string("referred_owner_id", 191).notNullable();
      t.string("referral_code", 24).notNullable();
      t.string("status", 20).notNullable().defaultTo("pending");
      t.integer("referee_discount_inr").notNullable().defaultTo(0);
      t.integer("referrer_credit_inr").notNullable().defaultTo(0);
      t.string("reward_expires_at", 30).nullable();
      t.boolean("credit_issued").notNullable().defaultTo(false);
      t.string("created_at", 30).notNullable();
      t.string("updated_at", 30).notNullable();
      t.index(["referrer_business_id", "created_at"]);
      t.index(["referred_owner_id"]);
      t.index(["status"]);
    });
  }
}
