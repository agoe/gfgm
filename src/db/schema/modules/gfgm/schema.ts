/**
 * GFGM module schema — Gefahrstoffverzeichnis (relational refactor).
 *
 * Model
 * -----
 *  gefahrstoff_stamm    GLOBAL substance catalog (no organizationId).
 *                       One row per substance (Aceton, Ethanol, ...). Holds
 *                       authoritative classification data: CAS, EG-Nr.,
 *                       piktogramme, H-Sätze, P-Sätze, Gefahrenklassen,
 *                       Signalwort. Write-restricted to platform admins.
 *
 *  standort             Per-org sites (Werk Nord, Werk Süd, ...). Master
 *  abteilung            Per-org departments (Logistik, Forschung, ...).
 *                       Both are normalized so renaming once renames
 *                       everywhere — no name copies anywhere else.
 *
 *  arbeitsbereich       Per-org work area, FK-linked to standort + abteilung.
 *                       (Per-tenant master data, name is local to the area.)
 *
 *  gefahrstoff          Per-tenant INVENTORY row. References a stamm entry
 *                       for classification (no overrides — if classification
 *                       differs, that's a new stamm). Carries inventory-only
 *                       fields: mengenbereich, lagerort, handelsname,
 *                       hersteller, currentSdbId, sdbStand, notizen.
 *
 *  gefahrstoff_arbeitsbereich   N:M between inventory rows and work areas.
 *
 * Why strict references (no overrides on gefahrstoff)
 * ---------------------------------------------------
 *  The .md spec says "und sollten nur darauf referenzieren" — only reference.
 *  Override soup makes data hard to keep consistent. If a tenant's product
 *  needs different classification, that's a different stamm entry.
 *
 *  Tradeoff: koordinatoren who need a new substance must request that an
 *  admin add it to the catalog. UI surfaces this as "Stoff fehlt? Admin
 *  kontaktieren." For prototype this is acceptable.
 *
 * IMPORTANT — module isolation (ESLint-enforced):
 *  - Imports from "@/db/schema/core" are allowed (organization, user).
 *  - Imports from other modules' schemas are forbidden (incl. docman).
 *    The currentSdbId column is a LOOSE reference to docman_document.id,
 *    not an FK — integrity is application-managed.
 */
import { sql } from "drizzle-orm";
import {
  index,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";

import { gfgmSchema, organization, user } from "@/db/schema/core";

// ---------------------------------------------------------------- enums

export const MENGENBEREICH_VALUES = ["lt_1", "1_to_10", "gt_10"] as const;
export type Mengenbereich = (typeof MENGENBEREICH_VALUES)[number];

export const mengenbereichEnum = gfgmSchema.enum(
  "mengenbereich",
  MENGENBEREICH_VALUES,
);

export const GHS_PIKTOGRAMME = [
  "GHS01", "GHS02", "GHS03", "GHS04", "GHS05",
  "GHS06", "GHS07", "GHS08", "GHS09",
] as const;
export type GhsPiktogramm = (typeof GHS_PIKTOGRAMME)[number];

export const SIGNALWORT_VALUES = ["Gefahr", "Achtung"] as const;
export type Signalwort = (typeof SIGNALWORT_VALUES)[number];

// ---------------------------------------------------------------- catalog

export const gefahrstoffStamm = gfgmSchema.table(
  "gefahrstoff_stamm",
  {
    id: text("id").primaryKey(),
    bezeichnung: text("bezeichnung").notNull(),
    casNummer: varchar("cas_nummer", { length: 32 }),
    egNummer: varchar("eg_nummer", { length: 32 }),
    // Arrays of code strings. text[] is the right shape: variable-length,
    // queried as a whole, never element-indexed. jsonb would add no value.
    piktogramme: text("piktogramme")
      .array()
      .$type<GhsPiktogramm[]>()
      .notNull()
      .default([] as unknown as GhsPiktogramm[]),
    hSaetze: text("h_saetze")
      .array()
      .notNull()
      .default([] as unknown as string[]),
    pSaetze: text("p_saetze")
      .array()
      .notNull()
      .default([] as unknown as string[]),
    signalwort: varchar("signalwort", { length: 16 }).$type<Signalwort | null>(),
    gefahrenklassen: text("gefahrenklassen"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    // CAS-Nummer is the natural unique key but nullable (Gemische have none).
    // Partial unique index: enforce uniqueness only where CAS is present.
    uniqueIndex("gefahrstoff_stamm_cas_uidx")
      .on(t.casNummer)
      .where(sql`${t.casNummer} IS NOT NULL`),
    index("gefahrstoff_stamm_bezeichnung_idx").on(t.bezeichnung),
  ],
);
export type GefahrstoffStamm = typeof gefahrstoffStamm.$inferSelect;

// ---------------------------------------------------------------- per-org master data

export const standort = gfgmSchema.table(
  "standort",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("standort_org_name_uidx").on(t.organizationId, t.name),
  ],
);
export type Standort = typeof standort.$inferSelect;

export const abteilung = gfgmSchema.table(
  "abteilung",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("abteilung_org_name_uidx").on(t.organizationId, t.name),
  ],
);
export type Abteilung = typeof abteilung.$inferSelect;

export const arbeitsbereich = gfgmSchema.table(
  "arbeitsbereich",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    standortId: text("standort_id").references(() => standort.id, {
      onDelete: "set null",
    }),
    abteilungId: text("abteilung_id").references(() => abteilung.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("arbeitsbereich_org_name_uidx").on(t.organizationId, t.name),
    index("arbeitsbereich_standort_idx").on(t.standortId),
    index("arbeitsbereich_abteilung_idx").on(t.abteilungId),
  ],
);
export type Arbeitsbereich = typeof arbeitsbereich.$inferSelect;

// ---------------------------------------------------------------- inventory

export const gefahrstoff = gfgmSchema.table(
  "gefahrstoff",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    // Required FK — strict referencing model.
    stammId: text("stamm_id")
      .notNull()
      .references(() => gefahrstoffStamm.id, { onDelete: "restrict" }),

    // Per-tenant inventory-only fields. No classification overrides.
    handelsname: text("handelsname"),
    hersteller: text("hersteller"),
    lagerort: text("lagerort"),
    mengenbereich: mengenbereichEnum("mengenbereich").notNull(),

    // SDB — loose reference to docman_document.id (kind = "gefahrstoff_sdb").
    currentSdbId: text("current_sdb_id"),
    sdbStand: varchar("sdb_stand", { length: 10 }), // ISO yyyy-mm-dd

    notizen: text("notizen"),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("gefahrstoff_org_idx").on(t.organizationId),
    index("gefahrstoff_stamm_idx").on(t.stammId),
    // No uniqueness on (org, stammId): a tenant can legitimately track
    // multiple grades/brands of the same substance.
  ],
);
export type Gefahrstoff = typeof gefahrstoff.$inferSelect;

export const gefahrstoffArbeitsbereich = gfgmSchema.table(
  "gefahrstoff_arbeitsbereich",
  {
    gefahrstoffId: text("gefahrstoff_id")
      .notNull()
      .references(() => gefahrstoff.id, { onDelete: "cascade" }),
    arbeitsbereichId: text("arbeitsbereich_id")
      .notNull()
      .references(() => arbeitsbereich.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.gefahrstoffId, t.arbeitsbereichId] }),
    index("gefahrstoff_arbeitsbereich_arb_idx").on(t.arbeitsbereichId),
  ],
);
export type GefahrstoffArbeitsbereich =
  typeof gefahrstoffArbeitsbereich.$inferSelect;
