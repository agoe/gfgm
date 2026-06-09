import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { db } from "@/db";
import { user } from "@/db/schema";
import { COOKIE_NAME, getCookieDomain, makeCookieValue } from "@/lib/dev-login";

export const runtime = "nodejs";

const Body = z.object({ userId: z.string().min(1) });

export async function POST(req: NextRequest) {
  const json = await req.json().catch(() => null);
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const [row] = await db
    .select({ id: user.id, organizationId: user.organizationId })
    .from(user)
    .where(eq(user.id, parsed.data.userId))
    .limit(1);

  if (!row) {
    return NextResponse.json({ error: "unknown_user" }, { status: 404 });
  }

  const cookie = makeCookieValue({
    userId: row.id,
    activeOrgId: row.organizationId,
  });

  const res = NextResponse.json({ ok: true });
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
