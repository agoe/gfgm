/**
 * The ONLY module that calls DocMan's external API.
 *
 * Nothing else in GFGM imports `fetch()` with a DocMan URL. If you find
 * yourself wanting to fetch from DocMan elsewhere, add a function here
 * and call that.
 *
 * Auth model: Bearer API key + `X-DocMan-Org-Slug` header. The key never
 * reaches the browser — only this module (server-side) has it.
 *
 * Errors are thrown as `DocmanError` carrying DocMan's HTTP status, the
 * machine-readable `code` field, and (when present) a human-readable
 * `detail`. Proxy routes catch these and translate to GFGM's HTTP
 * responses.
 */
const BASE = process.env.DOCMAN_BASE_URL;
const KEY = process.env.DOCMAN_API_KEY;

if (!BASE || !KEY) {
  // Fail at import time on the server. Better than discovering the misconfig
  // when a user clicks "SDB hochladen". Throw lazily inside functions if
  // your hosting evaluates routes ahead of envs being available.
  throw new Error(
    "DOCMAN_BASE_URL or DOCMAN_API_KEY missing in environment.",
  );
}

export type DocmanDocument = {
  id: string;
  kind: string;
  subjectId: string | null;
  title: string | null;
  description: string | null;
  filename: string;
  mimeType: string;
  sizeBytes: string; // string per DocMan spec (large numbers)
  documentDate: string | null; // ISO yyyy-mm-dd
  createdAt: string; // ISO timestamp
};

export class DocmanError extends Error {
  constructor(
    public status: number,
    public code: string,
    public detail?: string,
  ) {
    super(`DocMan ${status} ${code}${detail ? `: ${detail}` : ""}`);
  }
}

function headers(orgSlug: string): HeadersInit {
  return {
    authorization: `Bearer ${KEY}`,
    "x-docman-org-slug": orgSlug,
  };
}

/**
 * Upload a document. The caller owns the bytes (typically read from a
 * multipart upload in the proxy route).
 */
export async function uploadDocument(input: {
  orgSlug: string;
  kind: string;
  subjectId: string | null;
  title: string;
  description?: string | null;
  documentDate?: string | null;
  filename: string;
  mimeType: string;
  data: Buffer;
  uploadedByEmail: string;
}): Promise<DocmanDocument> {
  const fd = new FormData();
  fd.set(
    "file",
    new File([new Uint8Array(input.data)], input.filename, {
      type: input.mimeType,
    }),
  );
  fd.set("kind", input.kind);
  if (input.subjectId) fd.set("subjectId", input.subjectId);
  fd.set("title", input.title);
  if (input.description) fd.set("description", input.description);
  if (input.documentDate) fd.set("documentDate", input.documentDate);
  fd.set("uploadedByEmail", input.uploadedByEmail);

  const res = await fetch(`${BASE}/api/external/documents`, {
    method: "POST",
    headers: headers(input.orgSlug),
    body: fd,
  });
  if (!res.ok) {
    const body = await res
      .json()
      .catch(() => ({ error: "upload_failed" as const }));
    throw new DocmanError(
      res.status,
      body.error ?? "upload_failed",
      body.detail,
    );
  }
  const json = (await res.json()) as { document: DocmanDocument };
  return json.document;
}

/**
 * Fetch metadata only — no file bytes. Returns null on 404 (the
 * dangling-reference case), throws on other errors.
 */
export async function getDocumentMetadata(
  orgSlug: string,
  id: string,
): Promise<DocmanDocument | null> {
  const res = await fetch(
    `${BASE}/api/external/documents/${encodeURIComponent(id)}`,
    { headers: headers(orgSlug) },
  );
  if (res.status === 404) return null;
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new DocmanError(
      res.status,
      body.error ?? "metadata_failed",
      body.detail,
    );
  }
  const json = (await res.json()) as { document: DocmanDocument };
  return json.document;
}

/**
 * Mint a short-lived (default 5 min) signed download URL. The returned
 * URL is safe to hand to the browser — token in the query string, no
 * other auth needed.
 */
export async function mintDownloadUrl(
  orgSlug: string,
  id: string,
  ttlSeconds = 300,
): Promise<{ url: string; expiresAt: string }> {
  const res = await fetch(
    `${BASE}/api/external/documents/${encodeURIComponent(id)}/download-token`,
    {
      method: "POST",
      headers: { ...headers(orgSlug), "content-type": "application/json" },
      body: JSON.stringify({ ttlSeconds }),
    },
  );
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new DocmanError(
      res.status,
      body.error ?? "mint_failed",
      body.detail,
    );
  }
  return res.json();
}

/**
 * Delete is idempotent — 404 is treated as already-gone (success).
 */
export async function deleteDocument(
  orgSlug: string,
  id: string,
): Promise<void> {
  const res = await fetch(
    `${BASE}/api/external/documents/${encodeURIComponent(id)}`,
    { method: "DELETE", headers: headers(orgSlug) },
  );
  if (res.status === 204 || res.status === 404) return;
  const body = await res.json().catch(() => ({}));
  throw new DocmanError(
    res.status,
    body.error ?? "delete_failed",
    body.detail,
  );
}
