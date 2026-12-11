import type { Knex } from "knex";

/** Additive, explicit migration shared by PostgreSQL preview and Hostinger MySQL. */
export async function ensureTrialReminderSchema(db: Knex) {
  if (!(await db.schema.hasTable("bw_trial_reminder_emails"))) {
    await db.schema.createTable("bw_trial_reminder_emails", (t) => {
      t.string("id", 36).primary();
      t.string("business_id", 36).notNullable().references("id").inTable("bw_businesses");
      t.string("reminder_kind", 20).notNullable();
      t.string("recipient_email", 255).notNullable();
      t.string("provider_message_id", 120).nullable();
      t.string("status", 20).notNullable();
      t.string("error_message", 500).nullable();
      t.string("sent_at", 30).notNullable();
      t.unique(["business_id", "reminder_kind"]);
      t.index(["status", "sent_at"]);
    });
  }
}
