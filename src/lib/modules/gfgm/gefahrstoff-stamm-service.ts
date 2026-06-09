/**
 * Catalog (Stamm) service. GLOBAL — no organizationId filter.
 * Reads are open to any authenticated user; writes are restricted at the
 * route layer to platform admins.
 */
import { asc, eq, ilike, or, sql } from "drizzle-orm";

import { db as defaultDb } from "@/db";
import {
  gefahrstoffStamm,
  type GefahrstoffStamm,
} from "@/db/schema";

import { newGfgmId } from "./ids";
import type { GefahrstoffStammInputDto } from "./validators";

type Db = typeof defaultDb;

export async function listStamm(
  search: string | undefined,
  db: Db = defaultDb,
): Promise<GefahrstoffStamm[]> {
  if (search && search.trim()) {
    const needle = `%${search.trim()}%`;
    return db
      .select()
      .from(gefahrstoffStamm)
      .where(
        or(
          ilike(gefahrstoffStamm.bezeichnung, needle),
          ilike(gefahrstoffStamm.casNummer, needle),
        ),
      )
      .orderBy(asc(gefahrstoffStamm.bezeichnung))
      .limit(50);
  }
  return db
    .select()
    .from(gefahrstoffStamm)
    .orderBy(asc(gefahrstoffStamm.bezeichnung))
    .limit(200);
}

export async function getStamm(
  id: string,
  db: Db = defaultDb,
): Promise<GefahrstoffStamm | null> {
  const [row] = await db
    .select()
    .from(gefahrstoffStamm)
    .where(eq(gefahrstoffStamm.id, id))
    .limit(1);
  return row ?? null;
}

export async function createStamm(
  input: GefahrstoffStammInputDto,
  db: Db = defaultDb,
): Promise<GefahrstoffStamm> {
  const id = newGfgmId();
  const [row] = await db
    .insert(gefahrstoffStamm)
    .values({ id, ...input })
    .returning();
  if (!row) throw new Error("insert_failed");
  return row;
}

export async function updateStamm(
  id: string,
  input: GefahrstoffStammInputDto,
  db: Db = defaultDb,
): Promise<GefahrstoffStamm | null> {
  const [row] = await db
    .update(gefahrstoffStamm)
    .set(input)
    .where(eq(gefahrstoffStamm.id, id))
    .returning();
  return row ?? null;
}

export async function deleteStamm(
  id: string,
  db: Db = defaultDb,
): Promise<boolean> {
  const res = await db
    .delete(gefahrstoffStamm)
    .where(eq(gefahrstoffStamm.id, id))
    .returning({ id: gefahrstoffStamm.id });
  return res.length > 0;
  void sql;
}
