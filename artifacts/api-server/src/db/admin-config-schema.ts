import type { Knex } from "knex";

/** Additive, explicit migration shared by PostgreSQL preview and Hostinger MySQL. */
export async function ensureAdminConfigSchema(db: Knex) {
  if (!(await db.schema.hasTable("bw_platform_config"))) {
    await db.schema.createTable("bw_platform_config", (t) => {
      t.string("id", 36).primary();
      t.text("data").notNullable();
      t.string("updated_at", 30).notNullable();
      t.string("updated_by", 191).nullable();
    });
  }
  if (!(await db.schema.hasTable("bw_admin_audit_logs"))) {
    await db.schema.createTable("bw_admin_audit_logs", (t) => {
      t.string("id", 36).primary();
      t.string("actor_id", 191).notNullable();
      t.string("action", 64).notNullable();
      t.string("summary", 255).notNullable();
      t.text("before_data").nullable();
      t.text("after_data").nullable();
      t.string("created_at", 30).notNullable();
      t.index(["created_at"]);
    });
  }
}
