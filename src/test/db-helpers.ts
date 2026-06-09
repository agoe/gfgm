import "dotenv/config";
import { eq, inArray } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import { db } from "@/db";
import * as schema from "@/db/schema";
import { user } from "@/db/schema";

export type DbOrTx = NodePgDatabase<typeof schema>;

export async function withRollback<T>(fn: (tx: DbOrTx) => Promise<T>): Promise<T> {
  let captured: T;
  try {
    await db.transaction(async (tx) => {
      captured = await fn(tx);
      throw new RollbackSentinel();
    });
  } catch (e) {
    if (!(e instanceof RollbackSentinel)) throw e;
  }
  // @ts-expect-error captured is assigned inside the transaction
  return captured;
}

class RollbackSentinel extends Error {
  constructor() {
    super("intentional rollback");
  }
}

export async function getSeedUser(email: string) {
  const [row] = await db
    .select({
      id: user.id,
      email: user.email,
      name: user.name,
      platformRole: user.platformRole,
      organizationId: user.organizationId,
    })
    .from(user)
    .where(eq(user.email, email))
    .limit(1);
  if (!row) throw new Error(`seed user not found: ${email}`);
  return row;
}

export async function getSeedUsers(...emails: string[]) {
  const rows = await db
    .select({
      id: user.id,
      email: user.email,
      name: user.name,
      platformRole: user.platformRole,
      organizationId: user.organizationId,
    })
    .from(user)
    .where(inArray(user.email, emails));
  const m: Record<string, (typeof rows)[number]> = {};
  for (const r of rows) m[r.email] = r;
  return m;
}
