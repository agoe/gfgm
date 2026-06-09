import { NextResponse } from "next/server";

import { COOKIE_NAME, getCookieDomain } from "@/lib/dev-login";

export const runtime = "nodejs";

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    domain: getCookieDomain(),
    maxAge: 0,
  });
  return res;
}
