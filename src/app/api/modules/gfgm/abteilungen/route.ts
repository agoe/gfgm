import { NextResponse, type NextRequest } from "next/server";

import { requirePermission } from "@/lib/auth-utils";
import {
  createAbteilung,
  deleteAbteilung,
  listAbteilungen,
} from "@/lib/modules/gfgm/abteilung-service";
import { canManageArbeitsbereich } from "@/lib/modules/gfgm/permissions";
import { NamedEntityInputSchema } from "@/lib/modules/gfgm/validators";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const { org, error } = await requirePermission(req, "gefahrstoff", "read");
  if (error) return error;
  const rows = await listAbteilungen(org.id);
  return NextResponse.json({ abteilungen: rows });
}

export async function POST(req: NextRequest) {
  const { actor, org, error } = await requirePermission(req, "gefahrstoff", "update");
  if (error) return error;
  if (!canManageArbeitsbereich(actor)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const json = await req.json().catch(() => null);
  const parsed = NamedEntityInputSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_body", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  try {
    const row = await createAbteilung(org.id, parsed.data.name);
    return NextResponse.json({ abteilung: row }, { status: 201 });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg.includes("abteilung_org_name_uidx")) {
      return NextResponse.json(
        { error: "duplicate", detail: "Abteilung existiert bereits." },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: "create_failed", detail: msg }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const { actor, org, error } = await requirePermission(req, "gefahrstoff", "delete");
  if (error) return error;
  if (!canManageArbeitsbereich(actor)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "missing_id" }, { status: 400 });
  const ok = await deleteAbteilung(org.id, id);
  if (!ok) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
