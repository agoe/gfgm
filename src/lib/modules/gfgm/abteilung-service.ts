import { and, asc, eq } from "drizzle-orm";

import { db as defaultDb } from "@/db";
import { abteilung, type Abteilung } from "@/db/schema";

import { newGfgmId } from "./ids";

type Db = typeof defaultDb;

export async function listAbteilungen(
  organizationId: string,
  db: Db = defaultDb,
): Promise<Abteilung[]> {
  return db
    .select()
    .from(abteilung)
    .where(eq(abteilung.organizationId, organizationId))
    .orderBy(asc(abteilung.name));
}

export async function createAbteilung(
  organizationId: string,
  name: string,
  db: Db = defaultDb,
): Promise<Abteilung> {
  const id = newGfgmId();
  const [row] = await db
    .insert(abteilung)
    .values({ id, organizationId, name })
    .returning();
  if (!row) throw new Error("insert_failed");
  return row;
}

export async function deleteAbteilung(
  organizationId: string,
  id: string,
  db: Db = defaultDb,
): Promise<boolean> {
  const res = await db
    .delete(abteilung)
    .where(and(eq(abteilung.id, id), eq(abteilung.organizationId, organizationId)))
    .returning({ id: abteilung.id });
  return res.length > 0;
}
