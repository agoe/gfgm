import { NextResponse, type NextRequest } from "next/server";

import { requirePermission } from "@/lib/auth-utils";
import {
  createArbeitsbereich,
  deleteArbeitsbereich,
  listArbeitsbereiche,
} from "@/lib/modules/gfgm/arbeitsbereich-service";
import { canManageArbeitsbereich } from "@/lib/modules/gfgm/permissions";
import { ArbeitsbereichInputSchema } from "@/lib/modules/gfgm/validators";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const { org, error } = await requirePermission(req, "gefahrstoff", "read");
  if (error) return error;
  const rows = await listArbeitsbereiche(org.id);
  return NextResponse.json({ arbeitsbereiche: rows });
}

export async function POST(req: NextRequest) {
  const { actor, org, error } = await requirePermission(req, "gefahrstoff", "update");
  if (error) return error;
  if (!canManageArbeitsbereich(actor)) {
    return NextResponse.json(
      { error: "forbidden", detail: "Nur Owner/Koordinator dürfen Arbeitsbereiche pflegen." },
      { status: 403 },
    );
  }
  const json = await req.json().catch(() => null);
  const parsed = ArbeitsbereichInputSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_body", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  try {
    const row = await createArbeitsbereich({
      organizationId: org.id,
      ...parsed.data,
    });
    return NextResponse.json({ arbeitsbereich: row }, { status: 201 });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg.includes("arbeitsbereich_org_name_uidx")) {
      return NextResponse.json(
        { error: "duplicate", detail: "Arbeitsbereich existiert bereits." },
        { status: 409 },
      );
    }
    if (msg === "invalid_standort_id" || msg === "invalid_abteilung_id") {
      return NextResponse.json({ error: msg }, { status: 400 });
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
  const ok = await deleteArbeitsbereich(org.id, id);
  if (!ok) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
