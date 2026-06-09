import { asc, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";

import { db } from "@/db";
import { member, organization } from "@/db/schema";
import { requireUser } from "@/lib/auth-utils";
import { isPlatformUser } from "@/lib/permissions";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const { actor, error } = await requireUser(req);
  if (error) return error;

  let orgs;
  if (isPlatformUser(actor)) {
    orgs = await db
      .select({ id: organization.id, slug: organization.slug, name: organization.name })
      .from(organization)
      .orderBy(asc(organization.name));
  } else {
    orgs = await db
      .select({
        id: organization.id,
        slug: organization.slug,
        name: organization.name,
        role: member.role,
      })
      .from(organization)
      .innerJoin(member, eq(member.organizationId, organization.id))
      .where(eq(member.userId, actor.id))
      .orderBy(asc(organization.name));
  }

  return NextResponse.json({ organizations: orgs });
}
