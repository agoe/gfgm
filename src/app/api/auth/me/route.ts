import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";

import { db } from "@/db";
import { user } from "@/db/schema";
import { getActor } from "@/lib/auth-utils";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const actor = await getActor(req);
  if (!actor) return NextResponse.json({ user: null }, { status: 200 });

  const [row] = await db
    .select({ name: user.name, email: user.email })
    .from(user)
    .where(eq(user.id, actor.id))
    .limit(1);

  return NextResponse.json({
    user: {
      id: actor.id,
      name: row?.name ?? null,
      email: row?.email ?? null,
      platformRole: actor.platformRole,
    },
    activeOrg: actor.activeOrg,
  });
}
