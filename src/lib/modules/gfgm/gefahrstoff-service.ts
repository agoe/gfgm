import { and, asc, eq, inArray, sql } from "drizzle-orm";

import { db as defaultDb } from "@/db";
import {
  arbeitsbereich,
  gefahrstoff,
  gefahrstoffArbeitsbereich,
  gefahrstoffStamm,
  type Gefahrstoff,
  type GefahrstoffStamm,
} from "@/db/schema";

import { newGfgmId } from "./ids";
import type { GefahrstoffInputDto } from "./validators";

type Db = typeof defaultDb;

/**
 * Gefahrstoff row with classification merged in from its stamm, and the
 * list of attached Arbeitsbereiche. This is the shape every UI consumer
 * works with — the stamm join is invisible from the outside.
 */
export type GefahrstoffRow = Gefahrstoff & {
  stamm: GefahrstoffStamm;
  arbeitsbereiche: Array<{ id: string; name: string }>;
};

export async function listGefahrstoffe(
  organizationId: string,
  db: Db = defaultDb,
): Promise<GefahrstoffRow[]> {
  const baseRows = await db
    .select({
      g: gefahrstoff,
      s: gefahrstoffStamm,
    })
    .from(gefahrstoff)
    .innerJoin(gefahrstoffStamm, eq(gefahrstoffStamm.id, gefahrstoff.stammId))
    .where(eq(gefahrstoff.organizationId, organizationId))
    .orderBy(asc(gefahrstoffStamm.bezeichnung));

  if (baseRows.length === 0) return [];

  const ids = baseRows.map((r) => r.g.id);
  const joins = await db
    .select({
      gefahrstoffId: gefahrstoffArbeitsbereich.gefahrstoffId,
      arbId: arbeitsbereich.id,
      arbName: arbeitsbereich.name,
    })
    .from(gefahrstoffArbeitsbereich)
    .innerJoin(
      arbeitsbereich,
      eq(arbeitsbereich.id, gefahrstoffArbeitsbereich.arbeitsbereichId),
    )
    .where(inArray(gefahrstoffArbeitsbereich.gefahrstoffId, ids));

  const byGs = new Map<string, Array<{ id: string; name: string }>>();
  for (const j of joins) {
    const arr = byGs.get(j.gefahrstoffId) ?? [];
    arr.push({ id: j.arbId, name: j.arbName });
    byGs.set(j.gefahrstoffId, arr);
  }

  return baseRows.map((r) => ({
    ...r.g,
    stamm: r.s,
    arbeitsbereiche: byGs.get(r.g.id) ?? [],
  }));
}

export async function getGefahrstoff(
  organizationId: string,
  id: string,
  db: Db = defaultDb,
): Promise<GefahrstoffRow | null> {
  const [base] = await db
    .select({ g: gefahrstoff, s: gefahrstoffStamm })
    .from(gefahrstoff)
    .innerJoin(gefahrstoffStamm, eq(gefahrstoffStamm.id, gefahrstoff.stammId))
    .where(
      and(eq(gefahrstoff.id, id), eq(gefahrstoff.organizationId, organizationId)),
    )
    .limit(1);
  if (!base) return null;

  const joins = await db
    .select({ id: arbeitsbereich.id, name: arbeitsbereich.name })
    .from(gefahrstoffArbeitsbereich)
    .innerJoin(
      arbeitsbereich,
      eq(arbeitsbereich.id, gefahrstoffArbeitsbereich.arbeitsbereichId),
    )
    .where(eq(gefahrstoffArbeitsbereich.gefahrstoffId, id));

  return { ...base.g, stamm: base.s, arbeitsbereiche: joins };
}

async function assertStammExists(stammId: string, db: Db): Promise<void> {
  const [s] = await db
    .select({ id: gefahrstoffStamm.id })
    .from(gefahrstoffStamm)
    .where(eq(gefahrstoffStamm.id, stammId))
    .limit(1);
  if (!s) throw new Error("invalid_stamm_id");
}

async function attachArbeitsbereiche(
  tx: Db,
  organizationId: string,
  gefahrstoffId: string,
  arbeitsbereichIds: string[],
): Promise<void> {
  if (arbeitsbereichIds.length === 0) return;
  // Filter to org-owned arbeitsbereiche to prevent cross-tenant link.
  const valid = await tx
    .select({ id: arbeitsbereich.id })
    .from(arbeitsbereich)
    .where(
      and(
        eq(arbeitsbereich.organizationId, organizationId),
        inArray(arbeitsbereich.id, arbeitsbereichIds),
      ),
    );
  if (valid.length === 0) return;
  await tx.insert(gefahrstoffArbeitsbereich).values(
    valid.map((v) => ({ gefahrstoffId, arbeitsbereichId: v.id })),
  );
}

export async function createGefahrstoff(
  organizationId: string,
  createdBy: string,
  input: GefahrstoffInputDto,
  db: Db = defaultDb,
): Promise<GefahrstoffRow> {
  const id = newGfgmId();
  return db.transaction(async (tx) => {
    await assertStammExists(input.stammId, tx as unknown as Db);
    await tx.insert(gefahrstoff).values({
      id,
      organizationId,
      stammId: input.stammId,
      handelsname: input.handelsname,
      hersteller: input.hersteller,
      lagerort: input.lagerort,
      mengenbereich: input.mengenbereich,
      currentSdbId: input.currentSdbId,
      sdbStand: input.sdbStand,
      notizen: input.notizen,
      createdBy,
    });
    await attachArbeitsbereiche(
      tx as unknown as Db,
      organizationId,
      id,
      input.arbeitsbereichIds,
    );
    const row = await getGefahrstoff(organizationId, id, tx as unknown as Db);
    if (!row) throw new Error("insert_then_read_failed");
    return row;
  });
}

export async function updateGefahrstoff(
  organizationId: string,
  id: string,
  input: GefahrstoffInputDto,
  db: Db = defaultDb,
): Promise<GefahrstoffRow | null> {
  return db.transaction(async (tx) => {
    await assertStammExists(input.stammId, tx as unknown as Db);
    const res = await tx
      .update(gefahrstoff)
      .set({
        stammId: input.stammId,
        handelsname: input.handelsname,
        hersteller: input.hersteller,
        lagerort: input.lagerort,
        mengenbereich: input.mengenbereich,
        currentSdbId: input.currentSdbId,
        sdbStand: input.sdbStand,
        notizen: input.notizen,
        updatedAt: sql`now()`,
      })
      .where(
        and(
          eq(gefahrstoff.id, id),
          eq(gefahrstoff.organizationId, organizationId),
        ),
      )
      .returning({ id: gefahrstoff.id });
    if (res.length === 0) return null;

    await tx
      .delete(gefahrstoffArbeitsbereich)
      .where(eq(gefahrstoffArbeitsbereich.gefahrstoffId, id));
    await attachArbeitsbereiche(
      tx as unknown as Db,
      organizationId,
      id,
      input.arbeitsbereichIds,
    );
    return getGefahrstoff(organizationId, id, tx as unknown as Db);
  });
}

export async function deleteGefahrstoff(
  organizationId: string,
  id: string,
  db: Db = defaultDb,
): Promise<boolean> {
  const res = await db
    .delete(gefahrstoff)
    .where(
      and(
        eq(gefahrstoff.id, id),
        eq(gefahrstoff.organizationId, organizationId),
      ),
    )
    .returning({ id: gefahrstoff.id });
  return res.length > 0;
}
