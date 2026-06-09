/**
 * DocMan module schema.
 *
 * Generic document store, tenanted by organization. Other modules upload
 * documents *through* DocMan's API and tag them with a `kind` so they can
 * later be filtered without DocMan knowing about those modules' tables.
 *
 * Examples of `kind`:
 *   - "gefahrstoff_sdb"  → safety data sheet attached to a gefahrstoff row
 *   - "generic"          → uncategorised upload
 *
 * `subjectId` is a free-text reference to the owning module's record
 * (e.g. the gefahrstoff.id). DocMan does NOT FK into other modules — the
 * relationship is loose so modules stay independent.
 *
 * IMPORTANT — module isolation rules (enforced by ESLint):
 *  - YOU CAN import from "@/db/schema/core" (organization, user, member)
 *  - YOU CAN reference those tables in FKs
 *  - YOU CANNOT import from another module's schema
 */
import { index, text, timestamp, varchar } from "drizzle-orm/pg-core";

import { gfgmSchema, organization, user } from "@/db/schema/core";

export const DOCUMENT_KINDS = [
  "generic",
  "gefahrstoff_sdb",
] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export const document = gfgmSchema.table(
  "docman_document",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 32 })
      .$type<DocumentKind>()
      .notNull()
      .default("generic"),
    // Loose reference to the owning module's row (e.g. gefahrstoff.id).
    // Nullable so plain uploads without a subject are allowed.
    subjectId: text("subject_id"),
    title: text("title").notNull(),
    description: text("description"),
    // Optional ISO date string for "Stand" (e.g. SDB Ausstellungsdatum).
    documentDate: varchar("document_date", { length: 10 }),
    // Original filename as uploaded
    filename: text("filename").notNull(),
    mimeType: varchar("mime_type", { length: 128 }).notNull(),
    sizeBytes: text("size_bytes").notNull(),
    // Storage path on the prototype's local disk; swap for object-store URI later.
    storagePath: text("storage_path").notNull(),
    uploadedBy: text("uploaded_by")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("docman_document_org_idx").on(t.organizationId),
    index("docman_document_kind_idx").on(t.organizationId, t.kind),
    index("docman_document_subject_idx").on(t.organizationId, t.kind, t.subjectId),
  ],
);

export type Document = typeof document.$inferSelect;
