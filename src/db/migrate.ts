/**
 * Applies all SQL migrations under ./drizzle to the configured database.
 *
 * Mirrors docMan's migration pattern. Drizzle's generated SQL includes
 * `CREATE SCHEMA "support"` as the first statement of 0000_*.sql, so we
 * do NOT pre-create the schema here (that would race with drizzle on a
 * fresh DB).
 *
 * If migrations don't exist yet, points the user at `pnpm db:generate`
 * instead of failing with a cryptic "_journal.json not found" error.
 *
 * Usage:  pnpm db:migrate     (or `db:reset` to also re-seed)
 */
import "dotenv/config";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set");

  const migrationsFolder = "./drizzle";
  const journalPath = resolve(migrationsFolder, "meta", "_journal.json");
  if (!existsSync(journalPath)) {
    console.error(
      `\nNo migrations found at ${journalPath}.\n\n` +
        `Run \`pnpm db:generate\` first to create the initial migration\n` +
        `from src/db/schema.ts, then commit drizzle/ and re-run db:migrate.\n`,
    );
    process.exit(1);
  }

  const pool = new Pool({ connectionString });

  const db = drizzle(pool);
  await migrate(db, { migrationsFolder });
  console.log("✓ migrations applied");

  await pool.end();
}

main().catch((err) => {
  console.error("Migrate failed:", err);
  process.exit(1);
});
