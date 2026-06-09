import { NextResponse, type NextRequest } from "next/server";

import { requirePermission } from "@/lib/auth-utils";
import {
  deleteGefahrstoff,
  getGefahrstoff,
  updateGefahrstoff,
} from "@/lib/modules/gfgm/gefahrstoff-service";
import { GefahrstoffInputSchema } from "@/lib/modules/gfgm/validators";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, ctx: Ctx) {
  const { org, error } = await requirePermission(req, "gefahrstoff", "read");
  if (error) return error;
  const { id } = await ctx.params;
  const row = await getGefahrstoff(org.id, id);
  if (!row) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ gefahrstoff: row });
}

export async function PUT(req: NextRequest, ctx: Ctx) {
  const { org, error } = await requirePermission(req, "gefahrstoff", "update");
  if (error) return error;
  const { id } = await ctx.params;
  const json = await req.json().catch(() => null);
  const parsed = GefahrstoffInputSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_body", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  try {
    const row = await updateGefahrstoff(org.id, id, parsed.data);
    if (!row) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({ gefahrstoff: row });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg.includes("gefahrstoff_org_bezeichnung_uidx")) {
      return NextResponse.json(
        { error: "duplicate", detail: "Bezeichnung bereits vergeben." },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "update_failed", detail: msg },
      { status: 500 },
    );
  }
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  const { org, error } = await requirePermission(req, "gefahrstoff", "delete");
  if (error) return error;
  const { id } = await ctx.params;
  const ok = await deleteGefahrstoff(org.id, id);
  if (!ok) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
