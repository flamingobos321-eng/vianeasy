import { sql } from "./connection";
import { logger } from "../lib/logger";
import { ensureSubscriptionBillingSchema } from "./subscription-billing-schema";
import { ensureProBillingSchema } from "./pro-billing-schema";
import { ensureAdminConfigSchema } from "./admin-config-schema";
import { ensureReferralSchema } from "./referral-schema";
import { ensureTrialReminderSchema } from "./trial-reminder-schema";

// Explicit operator command, never run automatically at application startup.
async function migrate() {
  if (!(await sql.schema.hasTable("bw_businesses"))) {
    await sql.schema.createTable("bw_businesses", (t) => {
      t.string("id", 36).primary();
      t.string("owner_id", 191).notNullable().unique();
      t.text("data").notNullable();
      t.integer("next_invoice").notNullable().defaultTo(1);
      t.integer("next_quotation").notNullable().defaultTo(1);
      t.string("created_at", 30).notNullable();
    });
  }
  if (!(await sql.schema.hasTable("bw_customers"))) {
    await sql.schema.createTable("bw_customers", (t) => {
      t.string("id", 36).primary();
      t.string("business_id", 36).notNullable().references("id").inTable("bw_businesses");
      t.string("name", 120).notNullable();
      t.text("data").notNullable();
      t.index(["business_id"]);
    });
  }
  if (!(await sql.schema.hasTable("bw_products"))) {
    await sql.schema.createTable("bw_products", (t) => {
      t.string("id", 36).primary();
      t.string("business_id", 36).notNullable().references("id").inTable("bw_businesses");
      t.string("name", 180).notNullable();
      t.text("data").notNullable();
      t.string("archived_at", 30).nullable();
      t.string("created_at", 30).notNullable();
      t.string("updated_at", 30).notNullable();
      t.index(["business_id", "name"]);
      t.index(["business_id", "archived_at"]);
    });
  }
  if (!(await sql.schema.hasTable("bw_documents"))) {
    await sql.schema.createTable("bw_documents", (t) => {
      t.string("id", 36).primary();
      t.string("business_id", 36).notNullable().references("id").inTable("bw_businesses");
      t.string("customer_id", 36).notNullable().references("id").inTable("bw_customers");
      t.string("kind", 15).notNullable();
      t.string("number", 40).notNullable();
      t.string("date", 10).notNullable();
      t.string("due_date", 10).notNullable();
      t.string("state", 20).notNullable().defaultTo("active");
      t.bigInteger("total_paise").notNullable();
      t.bigInteger("paid_paise").notNullable().defaultTo(0);
      t.string("token", 64).notNullable().unique();
      t.string("converted_id", 36).nullable();
      t.string("sent_at", 30).nullable();
      t.text("data").notNullable();
      t.string("created_at", 30).notNullable();
      t.unique(["business_id", "number"]);
      t.index(["business_id", "date"]);
      t.index(["business_id", "customer_id"]);
      t.index(["business_id", "created_at"]);
    });
  }
  if (!(await sql.schema.hasTable("bw_document_drafts"))) {
    await sql.schema.createTable("bw_document_drafts", (t) => {
      t.string("id", 36).primary();
      t.string("business_id", 36).notNullable().references("id").inTable("bw_businesses");
      t.string("kind", 15).notNullable();
      t.text("data", "medium").notNullable();
      t.string("created_at", 30).notNullable();
      t.string("updated_at", 30).notNullable();
      t.index(["business_id", "updated_at"]);
    });
  }
  if (!(await sql.schema.hasTable("bw_payments"))) {
    await sql.schema.createTable("bw_payments", (t) => {
      t.string("id", 36).primary();
      t.string("business_id", 36).notNullable().references("id").inTable("bw_businesses");
      t.string("document_id", 36).notNullable().references("id").inTable("bw_documents");
      t.bigInteger("amount_paise").notNullable();
      t.string("date", 10).notNullable();
      t.text("data").notNullable();
      t.index(["business_id", "document_id"]);
      t.index(["business_id", "date"]);
    });
  }
  if (!(await sql.schema.hasTable("bw_activity"))) {
    await sql.schema.createTable("bw_activity", (t) => {
      t.string("id", 36).primary();
      t.string("business_id", 36).notNullable().references("id").inTable("bw_businesses");
      t.string("text", 250).notNullable();
      t.string("type", 30).notNullable();
      t.string("date", 30).notNullable();
      t.index(["business_id", "date"]);
    });
  }
  await ensureSubscriptionBillingSchema(sql);
  await ensureProBillingSchema(sql);
  await ensureAdminConfigSchema(sql);
  await ensureReferralSchema(sql);
  await ensureTrialReminderSchema(sql);
}

migrate()
  .then(() => logger.info("Billwise schema is ready"))
  .catch((err) => {
    logger.error({ err }, "Schema setup failed");
    process.exitCode = 1;
  })
  .finally(() => sql.destroy());
