import type { Knex } from "knex";

/** Additive, explicit migration shared by PostgreSQL preview and Hostinger MySQL. */
export async function ensureProBillingSchema(db: Knex) {
  if (!(await db.schema.hasTable("bw_pro_orders"))) {
    await db.schema.createTable("bw_pro_orders", (t) => {
      t.string("id", 36).primary();
      t.string("business_id", 36).notNullable().references("id").inTable("bw_businesses");
      t.string("provider_name", 15).notNullable().defaultTo("razorpay");
      t.string("gateway_environment", 15).notNullable().defaultTo("sandbox");
      t.string("request_key", 64).notNullable().unique();
      t.string("provider_order_id", 100).nullable().unique();
      t.string("payment_id", 100).nullable().unique();
      t.string("cadence", 10).notNullable();
      t.string("status", 15).notNullable();
      t.integer("total_paise").notNullable();
      t.integer("refunded_paise").notNullable().defaultTo(0);
      t.text("snapshot").notNullable();
      t.string("service_start", 30).nullable();
      t.string("service_end", 30).nullable();
      t.string("captured_at", 30).nullable();
      t.string("created_at", 30).notNullable();
      t.string("checked_at", 30).nullable();
      t.index(["business_id", "created_at"]);
    });
  }
  // Existing orders retain their original provider. Never relabel old purchases.
  if (!(await db.schema.hasColumn("bw_pro_orders", "provider_name"))) {
    await db.schema.alterTable("bw_pro_orders", (t) => {
      t.string("provider_name", 15).notNullable().defaultTo("razorpay");
    });
  }
  if (!(await db.schema.hasColumn("bw_pro_orders", "gateway_environment"))) {
    await db.schema.alterTable("bw_pro_orders", (t) => {
      t.string("gateway_environment", 15).notNullable().defaultTo("sandbox");
    });
  }
  if (!(await db.schema.hasTable("bw_pro_events"))) {
    await db.schema.createTable("bw_pro_events", (t) => {
      t.string("id", 100).primary();
      t.string("body_hash", 64).notNullable();
      t.string("event_type", 80).notNullable();
      t.string("processed_at", 30).notNullable();
    });
  }
}
