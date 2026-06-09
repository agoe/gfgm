/**
 * DocMan service. Pure functions taking a db handle (so callers can wrap
 * in a transaction). Permissions are checked at the route boundary, NOT
 * here — the service trusts its caller.
 */
import { and, desc, eq, isNotNull } from "drizzle-orm";

import { db as defaultDb } from "@/db";
import {
  document,
  DOCUMENT_KINDS,
  type Document,
  type DocumentKind,
} from "@/db/schema";

import { newDocId } from "./ids";
import { deleteBlob, writeBlob } from "./storage";

type Db = typeof defaultDb;

export type CreateDocumentInput = {
  organizationId: string;
  kind: DocumentKind;
  subjectId: string | null;
  title: string;
  description: string | null;
  documentDate: string | null; // yyyy-mm-dd
  filename: string;
  mimeType: string;
  data: Buffer;
  uploadedBy: string;
};

export async function createDocument(
  input: CreateDocumentInput,
  db: Db = defaultDb,
): Promise<Document> {
  if (!DOCUMENT_KINDS.includes(input.kind)) {
    throw new Error(`invalid_kind:${input.kind}`);
  }
  const id = newDocId();
  const storagePath = await writeBlob(
    input.organizationId,
    id,
    input.filename,
    input.data,
  );
  const [row] = await db
    .insert(document)
    .values({
      id,
      organizationId: input.organizationId,
      kind: input.kind,
      subjectId: input.subjectId,
      title: input.title,
      description: input.description,
      documentDate: input.documentDate,
      filename: input.filename,
      mimeType: input.mimeType,
      sizeBytes: String(input.data.length),
      storagePath,
      uploadedBy: input.uploadedBy,
    })
    .returning();
  if (!row) throw new Error("insert_failed");
  return row;
}

export type ListDocumentsFilter = {
  organizationId: string;
  kind?: DocumentKind;
  subjectId?: string; // requires kind to be useful
};

export async function listDocuments(
  filter: ListDocumentsFilter,
  db: Db = defaultDb,
): Promise<Document[]> {
  const conds = [eq(document.organizationId, filter.organizationId)];
  if (filter.kind) conds.push(eq(document.kind, filter.kind));
  if (filter.subjectId) conds.push(eq(document.subjectId, filter.subjectId));
  // When filtering by subjectId, callers usually want non-null subject_id rows;
  // the explicit eq() above already enforces that, but kept for documentation.
  void isNotNull;

  return db
    .select()
    .from(document)
    .where(and(...conds))
    .orderBy(desc(document.createdAt));
}

export async function getDocument(
  organizationId: string,
  id: string,
  db: Db = defaultDb,
): Promise<Document | null> {
  const [row] = await db
    .select()
    .from(document)
    .where(and(eq(document.id, id), eq(document.organizationId, organizationId)))
    .limit(1);
  return row ?? null;
}

export async function deleteDocument(
  organizationId: string,
  id: string,
  db: Db = defaultDb,
): Promise<boolean> {
  const existing = await getDocument(organizationId, id, db);
  if (!existing) return false;
  await db
    .delete(document)
    .where(
      and(eq(document.id, id), eq(document.organizationId, organizationId)),
    );
  await deleteBlob(existing.storagePath);
  return true;
}
