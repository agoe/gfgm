import { NextResponse, type NextRequest } from "next/server";

import { requirePermission } from "@/lib/auth-utils";
import {
  deleteDocument,
  getDocument,
} from "@/lib/modules/docman/document-service";
import { readBlob } from "@/lib/modules/docman/storage";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, ctx: Ctx) {
  const { org, error } = await requirePermission(req, "document", "read");
  if (error) return error;

  const { id } = await ctx.params;
  const doc = await getDocument(org.id, id);
  if (!doc) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const url = new URL(req.url);
  if (url.searchParams.get("download") === "1") {
    let blob: Buffer;
    try {
      blob = await readBlob(doc.storagePath);
    } catch {
      return NextResponse.json(
        { error: "blob_missing" },
        { status: 410 },
      );
    }
    return new Response(blob as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": doc.mimeType,
        "Content-Length": String(blob.length),
        "Content-Disposition": `inline; filename="${encodeURIComponent(doc.filename)}"`,
        "Cache-Control": "private, max-age=0, no-store",
      },
    });
  }

  return NextResponse.json({ document: doc });
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  const { org, error } = await requirePermission(req, "document", "delete");
  if (error) return error;

  const { id } = await ctx.params;
  const ok = await deleteDocument(org.id, id);
  if (!ok) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
