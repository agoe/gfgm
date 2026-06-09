import "dotenv/config";
import { inArray } from "drizzle-orm";

import { db } from "@/db";
import { member, organization, user } from "@/db/schema";

import {
  SEED_ORGS,
  SEED_USERS,
  emailOf,
  type SeedOrgSlug,
} from "./core-users";

function newId(): string {
  const chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  let out = "";
  for (let i = 0; i < 16; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export async function seedCore() {
  const slugs = SEED_ORGS.map((o) => o.slug);
  const existingOrgs = await db
    .select({ id: organization.id, slug: organization.slug })
    .from(organization)
    .where(inArray(organization.slug, slugs));

  if (existingOrgs.length > 0) {
    await db
      .delete(organization)
      .where(inArray(organization.id, existingOrgs.map((o) => o.id)));
    console.log(`  cleared ${existingOrgs.length} existing seed orgs`);
  }

  const emails = SEED_USERS.map(emailOf);
  await db.delete(user).where(inArray(user.email, emails));

  const orgIdBySlug: Record<SeedOrgSlug, string> = {} as Record<SeedOrgSlug, string>;
  for (const o of SEED_ORGS) {
    const id = newId();
    await db.insert(organization).values({ id, name: o.name, slug: o.slug });
    orgIdBySlug[o.slug] = id;
  }
  console.log(`  ${SEED_ORGS.length} orgs (${SEED_ORGS.map((o) => o.slug).join(", ")})`);

  for (const u of SEED_USERS) {
    const id = newId();
    await db.insert(user).values({
      id,
      name: u.name,
      email: emailOf(u),
      platformRole: u.platformRole,
      organizationId: orgIdBySlug[u.heimatOrg],
    });
    for (const [orgSlug, role] of u.memberships) {
      await db.insert(member).values({
        userId: id,
        organizationId: orgIdBySlug[orgSlug],
        role,
      });
    }
  }

  const userCount = await db.$count(user);
  const memberCount = await db.$count(member);
  console.log(
    `  ${SEED_USERS.length} users seeded (${userCount} total) with ${memberCount} memberships`,
  );

  return { orgIdBySlug };
}
