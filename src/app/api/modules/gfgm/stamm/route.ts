import { NextResponse, type NextRequest } from "next/server";

import { requirePermission } from "@/lib/auth-utils";
import {
  createStamm,
  listStamm,
} from "@/lib/modules/gfgm/gefahrstoff-stamm-service";
import { GefahrstoffStammInputSchema } from "@/lib/modules/gfgm/validators";

export const runtime = "nodejs";

/** Catalog reads: any authenticated org member. */
export async function GET(req: NextRequest) {
  const { error } = await requirePermission(req, "gefahrstoff", "read");
  if (error) return error;
  const url = new URL(req.url);
  const search = url.searchParams.get("q") ?? undefined;
  const rows = await listStamm(search);
  return NextResponse.json({ stamm: rows });
}

/** Catalog writes: platform admin only. */
export async function POST(req: NextRequest) {
  const { actor, error } = await requirePermission(req, "gefahrstoff", "create");
  if (error) return error;
  if (actor.platformRole !== "admin") {
    return NextResponse.json(
      {
        error: "forbidden",
        detail: "Nur Plattform-Admins dürfen den Stammkatalog erweitern.",
      },
      { status: 403 },
    );
  }
  const json = await req.json().catch(() => null);
  const parsed = GefahrstoffStammInputSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_body", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  try {
    const row = await createStamm(parsed.data);
    return NextResponse.json({ stamm: row }, { status: 201 });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg.includes("gefahrstoff_stamm_cas_uidx")) {
      return NextResponse.json(
        { error: "duplicate", detail: "CAS-Nummer bereits im Katalog." },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "create_failed", detail: msg },
      { status: 500 },
    );
  }
}
