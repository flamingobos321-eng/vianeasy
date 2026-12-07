import type { Knex } from "knex";

/** Explicit additive migration; compatible with PostgreSQL and MySQL. */
export async function ensureSubscriptionBillingSchema(db: Knex) {
  if (!(await db.schema.hasTable("bw_subscription_sequences"))) {
    await db.schema.createTable("bw_subscription_sequences", (t) => {
      t.string("financial_year", 4).primary();
      t.integer("next_number").notNullable().defaultTo(1);
    });
  }
  if (!(await db.schema.hasTable("bw_subscription_invoices"))) {
    await db.schema.createTable("bw_subscription_invoices", (t) => {
      t.string("id", 36).primary();
      t.string("business_id", 36).notNullable().references("id").inTable("bw_businesses");
      t.string("number", 16).notNullable().unique();
      // A captured Razorpay payment can issue at most one seller invoice.
      t.string("payment_id", 100).notNullable().unique();
      t.string("issued_at", 30).notNullable();
      t.text("snapshot").notNullable();
      t.index(["business_id", "issued_at"]);
    });
  }
}
