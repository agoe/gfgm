/**
 * Upload proxy. Browser sends multipart form to GFGM, GFGM forwards to
 * DocMan with the API key injected.
 *
 * The browser only ever talks to /api/modules/docman/*. The DocMan URL,
 * the API key, and the org slug all live server-side.
 *
 * SDB uploads are tenant-scoped: an active org is required (we pass its
 * slug to DocMan as X-DocMan-Org-Slug). An email is also required for
 * audit on the DocMan side. We narrow both explicitly after the
 * permission guard, since `requirePermission` doesn't guarantee them.
 */
import { NextRequest, NextResponse } from "next/server";

import { requirePermission } from "@/lib/auth-utils";
import {
  DocmanError,
  uploadDocument,
} from "@/lib/modules/docman/docman-client";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const { actor, org, error } = await requirePermission(
    req,
    "document",
    "create",
  );
  if (error) return error;

  // Document uploads are tenant-scoped — we need a slug for X-DocMan-Org-Slug
  // and an email for DocMan's audit log. Narrow both explicitly.
  if (!org) {
    return NextResponse.json(
      {
        error: "org_required",
        detail: "Active organization required to upload documents.",
      },
      { status: 400 },
    );
  }
  if (!actor?.email) {
    return NextResponse.json(
      {
        error: "email_required",
        detail: "User email required for audit.",
      },
      { status: 400 },
    );
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "invalid_form" }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "missing_file" }, { status: 400 });
  }

  const kind = (form.get("kind") as string | null) ?? "gefahrstoff_sdb";
  const subjectId = (form.get("subjectId") as string | null) ?? null;
  const titleRaw = (form.get("title") as string | null)?.trim();
  const title = titleRaw && titleRaw.length > 0 ? titleRaw : file.name;
  const documentDate = (form.get("documentDate") as string | null) ?? null;

  const data = Buffer.from(await file.arrayBuffer());

  try {
    const doc = await uploadDocument({
      orgSlug: org.slug,
      kind,
      subjectId,
      title,
      documentDate,
      filename: file.name,
      mimeType: file.type || "application/octet-stream",
      data,
      uploadedByEmail: actor.email,
    });
    return NextResponse.json({ document: doc }, { status: 201 });
  } catch (err) {
    if (err instanceof DocmanError) {
      // Map DocMan's status to GFGM's response status.
      //  401 → 502: DocMan rejecting our API key is a GFGM misconfig, not a user error.
      //  404 → 502: shouldn't happen on upload — same reasoning.
      //  413/415/400 → forward as-is, these are actionable for the user.
      const fwd =
        err.status === 401 || err.status === 404 ? 502 : err.status;
      return NextResponse.json(
        { error: err.code, detail: err.detail },
        { status: fwd },
      );
    }
    return NextResponse.json({ error: "upload_failed" }, { status: 502 });
  }
}
