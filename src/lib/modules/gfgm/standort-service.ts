import { and, asc, eq } from "drizzle-orm";

import { db as defaultDb } from "@/db";
import { standort, type Standort } from "@/db/schema";

import { newGfgmId } from "./ids";

type Db = typeof defaultDb;

export async function listStandorte(
  organizationId: string,
  db: Db = defaultDb,
): Promise<Standort[]> {
  return db
    .select()
    .from(standort)
    .where(eq(standort.organizationId, organizationId))
    .orderBy(asc(standort.name));
}

export async function createStandort(
  organizationId: string,
  name: string,
  db: Db = defaultDb,
): Promise<Standort> {
  const id = newGfgmId();
  const [row] = await db
    .insert(standort)
    .values({ id, organizationId, name })
    .returning();
  if (!row) throw new Error("insert_failed");
  return row;
}

export async function deleteStandort(
  organizationId: string,
  id: string,
  db: Db = defaultDb,
): Promise<boolean> {
  const res = await db
    .delete(standort)
    .where(and(eq(standort.id, id), eq(standort.organizationId, organizationId)))
    .returning({ id: standort.id });
  return res.length > 0;
}
