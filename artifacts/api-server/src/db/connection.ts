import knex from "knex";

// MySQL is the intended Hostinger database. PostgreSQL is used only for this
// development preview; all application queries and migrations support both.
const mysql = process.env.DB_CLIENT === "mysql2";
if (!mysql && !process.env.DATABASE_URL) {
  throw new Error("Database configuration is missing.");
}

export const sql = knex({
  client: mysql ? "mysql2" : "pg",
  connection: mysql
    ? {
        host: process.env.MYSQL_HOST,
        port: Number(process.env.MYSQL_PORT || 3306),
        user: process.env.MYSQL_USER,
        password: process.env.MYSQL_PASSWORD,
        database: process.env.MYSQL_DATABASE,
        charset: "utf8mb4",
        supportBigNumbers: true,
        bigNumberStrings: true,
      }
    : process.env.DATABASE_URL,
  pool: { min: 0, max: 5, idleTimeoutMillis: 30000 },
  acquireConnectionTimeout: 10000,
});
