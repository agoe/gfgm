/**
 * Metadata / download / delete proxy for a single DocMan document.
 *
 *   GET                  → metadata as JSON (used by SWR in DocumentPicker)
 *                          enriched with a `docmanUrl` deep link
 *   GET ?download=1      → mint signed URL on DocMan, 302-redirect browser
 *   DELETE               → forward delete to DocMan (idempotent)
 *
 * The browser never holds a DocMan token or API key. For downloads, the
 * 302 redirect target URL contains a 5-minute HMAC token; the browser
 * follows it directly to DocMan without any further GFGM involvement.
 *
 * All three actions are tenant-scoped — we need the active org's slug.
 *
 * docmanUrl pattern: DocMan's UI exposes documents via filename search at
 *   {DOCMAN_BASE_URL}/documents?q=<filename>
 * That's the deep link we hand to the browser. We build it server-side
 * so the picker doesn't need DOCMAN_BASE_URL in the client bundle.
 */
import { NextRequest, NextResponse } from "next/server";

import { requirePermission } from "@/lib/auth-utils";
import {
  DocmanError,
  deleteDocument,
  getDocumentMetadata,
  mintDownloadUrl,
} from "@/lib/modules/docman/docman-client";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

function buildDocmanUrl(filename: string): string | null {
  const base = process.env.DOCMAN_BASE_URL;
  if (!base) return null;
  return `${base.replace(/\/+$/, "")}/documents?q=${encodeURIComponent(filename)}`;
}

export async function GET(req: NextRequest, { params }: Params) {
  const { org, error } = await requirePermission(req, "document", "read");
  if (error) return error;
  if (!org) {
    return NextResponse.json(
      { error: "org_required", detail: "Active organization required." },
      { status: 400 },
    );
  }

  const { id } = await params;
  const url = new URL(req.url);
  const download = url.searchParams.get("download") === "1";

  try {
    if (download) {
      const signed = await mintDownloadUrl(org.slug, id);
      // 302 (not 301) — don't let browsers cache the redirect with the
      // single-use token. Each click mints a fresh URL.
      return NextResponse.redirect(signed.url, 302);
    }
    const doc = await getDocumentMetadata(org.slug, id);
    if (!doc) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    // Enrich with a deep link so the picker can render "In DocMan öffnen"
    // without knowing the DocMan base URL itself.
    return NextResponse.json({
      document: {
        ...doc,
        docmanUrl: buildDocmanUrl(doc.filename),
      },
    });
  } catch (err) {
    if (err instanceof DocmanError && err.status === 404) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    return NextResponse.json(
      { error: "docman_unreachable" },
      { status: 503 },
    );
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  const { org, error } = await requirePermission(req, "document", "delete");
  if (error) return error;
  if (!org) {
    return NextResponse.json(
      { error: "org_required", detail: "Active organization required." },
      { status: 400 },
    );
  }

  const { id } = await params;

  try {
    await deleteDocument(org.slug, id);
    return new Response(null, { status: 204 });
  } catch {
    return NextResponse.json({ error: "delete_failed" }, { status: 502 });
  }
}
