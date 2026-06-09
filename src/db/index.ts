import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set");
}

/**
 * Single shared pg Pool across Next.js hot reloads in dev. In prod each
 * server instance gets its own pool.
 */
const globalForPg = globalThis as unknown as { _supportPgPool?: Pool };

export const pool =
  globalForPg._supportPgPool ?? new Pool({ connectionString, max: 10 });

if (process.env.NODE_ENV !== "production") {
  globalForPg._supportPgPool = pool;
}

export const db = drizzle(pool, { schema });
