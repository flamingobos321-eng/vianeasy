import type { Knex } from "knex";

/** Additive, explicit migration shared by PostgreSQL preview and Hostinger MySQL. */
export async function ensureTrialReminderSchema(db: Knex) {
  if (!(await db.schema.hasTable("bw_trial_reminder_emails"))) {
    await db.schema.createTable("bw_trial_reminder_emails", (t) => {
      t.string("id", 36).primary();
      t.string("business_id", 36).notNullable().references("id").inTable("bw_businesses");
      t.string("trial_ends_at", 30).notNullable().defaultTo("");
      t.string("reminder_kind", 20).notNullable();
      t.string("recipient_email", 255).notNullable();
      t.string("provider_message_id", 120).nullable();
      t.string("status", 20).notNullable();
      t.string("error_message", 500).nullable();
      t.string("sent_at", 30).notNullable();
      t.unique(["business_id", "trial_ends_at", "reminder_kind"], {
        indexName: "bw_trial_reminder_unique_period",
      });
      t.index(["status", "sent_at"]);
    });
    return;
  }

  const hasTrialEndsAt = await db.schema.hasColumn("bw_trial_reminder_emails", "trial_ends_at");
  if (!hasTrialEndsAt) {
    await db.schema.alterTable("bw_trial_reminder_emails", (t) => {
      t.string("trial_ends_at", 30).notNullable().defaultTo("");
    });

    // Drop legacy (business_id, reminder_kind) unique constraint so deduplication is scoped per trial period.
    for (const legacyIndexName of [
      "bw_trial_reminder_emails_business_id_reminder_kind_unique",
      "bw_trial_reminder_unique",
    ]) {
      try {
        await db.schema.alterTable("bw_trial_reminder_emails", (t) => {
          t.dropUnique(["business_id", "reminder_kind"], legacyIndexName);
        });
      } catch {
        // Constraint name differs between PostgreSQL and MySQL or may already be dropped.
      }
    }

    try {
      await db.schema.alterTable("bw_trial_reminder_emails", (t) => {
        t.unique(["business_id", "trial_ends_at", "reminder_kind"], {
          indexName: "bw_trial_reminder_unique_period",
        });
      });
    } catch {
      // Unique index already exists.
    }
  }
}
