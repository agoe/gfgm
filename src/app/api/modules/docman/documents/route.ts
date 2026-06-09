import { NextResponse, type NextRequest } from "next/server";

import { DOCUMENT_KINDS, type DocumentKind } from "@/db/schema";
import { requirePermission } from "@/lib/auth-utils";
import {
  createDocument,
  listDocuments,
} from "@/lib/modules/docman/document-service";

export const runtime = "nodejs";

// Soft cap to keep prototype out of OOM territory. Adjust as needed.
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

function isDocumentKind(s: string): s is DocumentKind {
  return (DOCUMENT_KINDS as readonly string[]).includes(s);
}

export async function GET(req: NextRequest) {
  const { actor, org, error } = await requirePermission(
    req,
    "document",
    "read",
  );
  if (error) return error;
  void actor;

  const url = new URL(req.url);
  const kindParam = url.searchParams.get("kind");
  const subjectId = url.searchParams.get("subjectId");

  if (kindParam !== null && !isDocumentKind(kindParam)) {
    return NextResponse.json({ error: "invalid_kind" }, { status: 400 });
  }

  const docs = await listDocuments({
    organizationId: org.id,
    kind: kindParam ?? undefined,
    subjectId: subjectId ?? undefined,
  });

  return NextResponse.json({ documents: docs });
}

export async function POST(req: NextRequest) {
  const { actor, org, error } = await requirePermission(
    req,
    "document",
    "create",
  );
  if (error) return error;

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "invalid_form", detail: "Expected multipart/form-data" },
      { status: 400 },
    );
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "missing_file", detail: "Field 'file' is required" },
      { status: 400 },
    );
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: "too_large", detail: `Max ${MAX_UPLOAD_BYTES} bytes` },
      { status: 413 },
    );
  }

  const kindRaw = (form.get("kind") as string | null) ?? "generic";
  if (!isDocumentKind(kindRaw)) {
    return NextResponse.json({ error: "invalid_kind" }, { status: 400 });
  }

  const title =
    (form.get("title") as string | null)?.trim() || file.name || "Dokument";
  const description = (form.get("description") as string | null) || null;
  const documentDate = (form.get("documentDate") as string | null) || null;
  const subjectId = (form.get("subjectId") as string | null) || null;

  if (documentDate && !/^\d{4}-\d{2}-\d{2}$/.test(documentDate)) {
    return NextResponse.json(
      { error: "invalid_document_date", detail: "Expected yyyy-mm-dd" },
      { status: 400 },
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  try {
    const doc = await createDocument({
      organizationId: org.id,
      kind: kindRaw,
      subjectId,
      title,
      description,
      documentDate,
      filename: file.name,
      mimeType: file.type || "application/octet-stream",
      data: buffer,
      uploadedBy: actor.id,
    });
    return NextResponse.json({ document: doc }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: "upload_failed", detail: (err as Error).message },
      { status: 500 },
    );
  }
}
