import { NextResponse, type NextRequest } from "next/server";

import { requirePermission } from "@/lib/auth-utils";
import {
  deleteStamm,
  getStamm,
  updateStamm,
} from "@/lib/modules/gfgm/gefahrstoff-stamm-service";
import { GefahrstoffStammInputSchema } from "@/lib/modules/gfgm/validators";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, ctx: Ctx) {
  const { error } = await requirePermission(req, "gefahrstoff", "read");
  if (error) return error;
  const { id } = await ctx.params;
  const row = await getStamm(id);
  if (!row) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ stamm: row });
}

export async function PUT(req: NextRequest, ctx: Ctx) {
  const { actor, error } = await requirePermission(req, "gefahrstoff", "update");
  if (error) return error;
  if (actor.platformRole !== "admin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const { id } = await ctx.params;
  const json = await req.json().catch(() => null);
  const parsed = GefahrstoffStammInputSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_body", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  const row = await updateStamm(id, parsed.data);
  if (!row) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ stamm: row });
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  const { actor, error } = await requirePermission(req, "gefahrstoff", "delete");
  if (error) return error;
  if (actor.platformRole !== "admin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const { id } = await ctx.params;
  try {
    const ok = await deleteStamm(id);
    if (!ok) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      {
        error: "in_use",
        detail: "Katalogeintrag wird noch von Gefahrstoffen verwendet.",
        cause: (err as Error).message,
      },
      { status: 409 },
    );
  }
}
