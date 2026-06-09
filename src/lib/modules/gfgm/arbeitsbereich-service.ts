import { and, asc, eq } from "drizzle-orm";

import { db as defaultDb } from "@/db";
import {
  abteilung,
  arbeitsbereich,
  standort,
  type Arbeitsbereich,
} from "@/db/schema";

import { newGfgmId } from "./ids";

type Db = typeof defaultDb;

/** Arbeitsbereich joined with Standort/Abteilung names for display. */
export type ArbeitsbereichRow = Arbeitsbereich & {
  standortName: string | null;
  abteilungName: string | null;
};

export async function listArbeitsbereiche(
  organizationId: string,
  db: Db = defaultDb,
): Promise<ArbeitsbereichRow[]> {
  const rows = await db
    .select({
      id: arbeitsbereich.id,
      organizationId: arbeitsbereich.organizationId,
      name: arbeitsbereich.name,
      standortId: arbeitsbereich.standortId,
      abteilungId: arbeitsbereich.abteilungId,
      createdAt: arbeitsbereich.createdAt,
      standortName: standort.name,
      abteilungName: abteilung.name,
    })
    .from(arbeitsbereich)
    .leftJoin(standort, eq(standort.id, arbeitsbereich.standortId))
    .leftJoin(abteilung, eq(abteilung.id, arbeitsbereich.abteilungId))
    .where(eq(arbeitsbereich.organizationId, organizationId))
    .orderBy(asc(arbeitsbereich.name));
  return rows;
}

export type CreateArbeitsbereichInput = {
  organizationId: string;
  name: string;
  standortId: string | null;
  abteilungId: string | null;
};

export async function createArbeitsbereich(
  input: CreateArbeitsbereichInput,
  db: Db = defaultDb,
): Promise<Arbeitsbereich> {
  const id = newGfgmId();
  // Guard: cross-org FKs would silently corrupt the tenant boundary.
  if (input.standortId) {
    const [s] = await db
      .select({ id: standort.id })
      .from(standort)
      .where(and(eq(standort.id, input.standortId), eq(standort.organizationId, input.organizationId)))
      .limit(1);
    if (!s) throw new Error("invalid_standort_id");
  }
  if (input.abteilungId) {
    const [a] = await db
      .select({ id: abteilung.id })
      .from(abteilung)
      .where(and(eq(abteilung.id, input.abteilungId), eq(abteilung.organizationId, input.organizationId)))
      .limit(1);
    if (!a) throw new Error("invalid_abteilung_id");
  }
  const [row] = await db
    .insert(arbeitsbereich)
    .values({ id, ...input })
    .returning();
  if (!row) throw new Error("insert_failed");
  return row;
}

export async function deleteArbeitsbereich(
  organizationId: string,
  id: string,
  db: Db = defaultDb,
): Promise<boolean> {
  const res = await db
    .delete(arbeitsbereich)
    .where(
      and(
        eq(arbeitsbereich.id, id),
        eq(arbeitsbereich.organizationId, organizationId),
      ),
    )
    .returning({ id: arbeitsbereich.id });
  return res.length > 0;
}
