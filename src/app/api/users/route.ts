import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db";
import { member, organization, user } from "@/db/schema";

export const runtime = "nodejs";

export async function GET() {
  const users = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      platformRole: user.platformRole,
      organizationId: user.organizationId,
      heimatOrgSlug: organization.slug,
    })
    .from(user)
    .leftJoin(organization, eq(user.organizationId, organization.id))
    .orderBy(asc(user.platformRole), asc(user.name));

  const allMembers = await db
    .select({
      userId: member.userId,
      orgSlug: organization.slug,
      role: member.role,
    })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId));

  const byUser = new Map<string, Array<{ orgSlug: string; role: string }>>();
  for (const m of allMembers) {
    const arr = byUser.get(m.userId) ?? [];
    arr.push({ orgSlug: m.orgSlug, role: m.role });
    byUser.set(m.userId, arr);
  }

  return NextResponse.json({
    users: users.map((u) => ({
      ...u,
      memberships: byUser.get(u.id) ?? [],
    })),
  });
}
