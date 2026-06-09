import {
  index,
  jsonb,
  pgSchema,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";

export const gfgmSchema = pgSchema("gfgm");

export const PLATFORM_ROLES = ["admin", "support"] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

export const ORG_ROLES = [
  "owner",
  "koordinator",
  "fuehrungskraft",
  "mitarbeitervertretung",
  "auditor",
  "mitarbeiter",
] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

export type OrgRoleWire = OrgRole | "member";

export const organization = gfgmSchema.table(
  "organization",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    slug: varchar("slug", { length: 64 }).notNull(),
    logo: text("logo"),
    metadata: text("metadata"),
    createdAt: timestamp("created_at", { withTimezone: false })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("organization_slug_uidx").on(t.slug)],
);

export type Organization = typeof organization.$inferSelect;

export const user = gfgmSchema.table(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    platformRole: varchar("platform_role", { length: 16 }).$type<PlatformRole>(),
    organizationId: text("organization_id").references(() => organization.id, {
      onDelete: "set null",
    }),
    meta: jsonb("meta").default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("user_email_uidx").on(t.email),
    index("user_organization_idx").on(t.organizationId),
  ],
);

export type User = typeof user.$inferSelect;

export const member = gfgmSchema.table(
  "member",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    role: varchar("role", { length: 32 })
      .$type<OrgRoleWire>()
      .notNull()
      .default("member"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.organizationId] }),
    index("member_user_idx").on(t.userId),
    index("member_organization_idx").on(t.organizationId),
  ],
);

export type Member = typeof member.$inferSelect;
