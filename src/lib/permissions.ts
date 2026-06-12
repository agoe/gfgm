import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import { member, organization, type OrgRole, type PlatformRole } from "@/db/schema";

export type Actor = {
  id: string;
  email: string;
  platformRole: PlatformRole | null;
  activeOrg: {
    id: string;
    slug: string;
    role: OrgRole;
  } | null;
};

export function isPlatformUser(actor: Actor): boolean {
  return actor.platformRole !== null;
}

export function isSuperAdmin(actor: Actor): boolean {
  return actor.platformRole === "admin";
}

export function isSupportStaff(actor: Actor): boolean {
  return actor.platformRole === "support";
}

export function isInActiveOrg(actor: Actor, orgSlug: string): boolean {
  return actor.activeOrg?.slug === orgSlug;
}

export function isOrgHandler(actor: Actor): boolean {
  return actor.activeOrg?.role === "owner" || actor.activeOrg?.role === "koordinator";
}

export function canActIn(actor: Actor, orgSlug: string): boolean {
  if (isPlatformUser(actor)) return true;
  return isInActiveOrg(actor, orgSlug);
}

export async function getMembership(
  userId: string,
  orgSlug: string,
): Promise<{ role: OrgRole; orgId: string } | null> {
  const [row] = await db
    .select({ role: member.role, orgId: organization.id })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(and(eq(member.userId, userId), eq(organization.slug, orgSlug)))
    .limit(1);
  if (!row) return null;
  const normalizedRole = (row.role === "member" ? "mitarbeiter" : row.role) as OrgRole;
  return { role: normalizedRole, orgId: row.orgId };
}

export async function canAccessOrgAsync(actor: Actor, orgSlug: string): Promise<boolean> {
  if (canActIn(actor, orgSlug)) return true;
  const m = await getMembership(actor.id, orgSlug);
  return m !== null;
}
