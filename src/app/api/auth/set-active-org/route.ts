import { and, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { db } from "@/db";
import { member, organization } from "@/db/schema";
import { COOKIE_NAME, getCookieDomain, makeCookieValue } from "@/lib/dev-login";
import { requireUser } from "@/lib/auth-utils";
import { isPlatformUser } from "@/lib/permissions";

export const runtime = "nodejs";

const Body = z.union([
  z.object({ orgId: z.string().min(1) }),
  z.object({ orgSlug: z.string().min(1) }),
]);

export async function POST(req: NextRequest) {
  const { actor, error } = await requireUser(req);
  if (error) return error;

  const json = await req.json().catch(() => null);
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const where =
    "orgId" in parsed.data
      ? eq(organization.id, parsed.data.orgId)
      : eq(organization.slug, parsed.data.orgSlug);

  const [org] = await db
    .select({ id: organization.id, slug: organization.slug })
    .from(organization)
    .where(where)
    .limit(1);

  if (!org) {
    return NextResponse.json({ error: "unknown_org" }, { status: 404 });
  }

  if (!isPlatformUser(actor)) {
    const [m] = await db
      .select({ role: member.role })
      .from(member)
      .where(and(eq(member.userId, actor.id), eq(member.organizationId, org.id)))
      .limit(1);
    if (!m) {
      return NextResponse.json(
        { error: "not_a_member", detail: `You are not a member of '${org.slug}'.` },
        { status: 403 },
      );
    }
  }

  const cookie = makeCookieValue({
    userId: actor.id,
    activeOrgId: org.id,
  });

  const res = NextResponse.json({
    active: { id: org.id, slug: org.slug },
  });
  res.cookies.set(COOKIE_NAME, cookie, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    domain: getCookieDomain(),
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}
