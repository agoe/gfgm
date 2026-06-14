/**
 * PATCH /api/modules/gfgm/gefahrstoffe/[id]/sdb
 *
 * Single-purpose endpoint: update ONLY the `currentSdbId` column of a
 * Gefahrstoff row.
 *
 * Why a dedicated endpoint instead of reusing the main PUT?
 *   The DocumentPicker eager-persists SDB changes the moment a file is
 *   uploaded or removed. The user is likely mid-edit on other fields when
 *   that happens; a full PUT would clobber their in-progress changes.
 *   This route patches only the one column, leaving the rest untouched.
 *
 * Body: { sdbId: string | null }
 * Auth: requires gefahrstoff.update; tenant-scoped via organizationId.
 */
import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/db";
import { gefahrstoff } from "@/db/schema/modules/gfgm/schema";
import { requirePermission } from "@/lib/auth-utils";

export const runtime = "nodejs";

const PatchBodySchema = z.object({
  sdbId: z.string().min(1).max(64).nullable(),
});

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Params) {
  const { org, error } = await requirePermission(req, "gefahrstoff", "update");
  if (error) return error;
  if (!org) {
    return NextResponse.json(
      { error: "org_required", detail: "Active organization required." },
      { status: 400 },
    );
  }

  const { id } = await params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = PatchBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_body", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  // Tenant-scoped update: matching id AND organizationId. If the gefahrstoff
  // belongs to a different org (or doesn't exist), we return 404 — never
  // leak existence across tenants.
  const result = await db
    .update(gefahrstoff)
    .set({
      currentSdbId: parsed.data.sdbId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(gefahrstoff.id, id),
        eq(gefahrstoff.organizationId, org.id),
      ),
    )
    .returning({ id: gefahrstoff.id });

  if (result.length === 0) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, id: result[0].id });
}
