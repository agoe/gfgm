import { NextResponse, type NextRequest } from "next/server";

import { requirePermission } from "@/lib/auth-utils";
import {
  createGefahrstoff,
  listGefahrstoffe,
} from "@/lib/modules/gfgm/gefahrstoff-service";
import { GefahrstoffInputSchema } from "@/lib/modules/gfgm/validators";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const { org, error } = await requirePermission(req, "gefahrstoff", "read");
  if (error) return error;
  const rows = await listGefahrstoffe(org.id);
  return NextResponse.json({ gefahrstoffe: rows });
}

export async function POST(req: NextRequest) {
  const { actor, org, error } = await requirePermission(
    req,
    "gefahrstoff",
    "create",
  );
  if (error) return error;

  const json = await req.json().catch(() => null);
  const parsed = GefahrstoffInputSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_body", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  try {
    const row = await createGefahrstoff(org.id, actor.id, parsed.data);
    return NextResponse.json({ gefahrstoff: row }, { status: 201 });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg.includes("gefahrstoff_org_bezeichnung_uidx")) {
      return NextResponse.json(
        { error: "duplicate", detail: "Bezeichnung bereits vergeben." },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "create_failed", detail: msg },
      { status: 500 },
    );
  }
}
