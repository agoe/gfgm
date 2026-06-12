# GFGM ↔ DocMan Integration

> Lives in the **GFGM** repo at `docs/DOCMAN-INTEGRATION.md`.
> Source of truth for DocMan's external API: `docs/EXTERNAL-API.md` in
> the DocMan repo.

This document describes how GFGM stores Sicherheitsdatenblätter (SDBs) for
Gefahrstoffe by uploading them to DocMan, and how the GFGM UI presents
those documents to users. Read this front-to-back the first time. After
that, the **Quick reference** section at the bottom is what you'll
return to.

## TL;DR

- GFGM does not store PDF bytes. DocMan does.
- GFGM holds a single text field per Gefahrstoff: `currentSdbId` — opaque
  reference to a DocMan document.
- All DocMan calls go through `src/lib/modules/docman/docman-client.ts`.
  Nobody else imports `fetch()` with a DocMan URL.
- The browser never sees DocMan auth. GFGM proxies upload/metadata/delete
  through `src/app/api/modules/docman/documents/*`, injecting the API key
  server-side.
- Downloads use signed URLs minted on-demand. The browser hits DocMan
  directly with a 5-minute HMAC token in the URL.
- Upload happens **eagerly** in the SDB picker, NOT at Gefahrstoff save
  time. If DocMan rejects the upload, the picker shows the error and the
  Gefahrstoff isn't saved with a half-broken reference.

## Architecture in one picture

```
┌──────────────────┐                  ┌──────────────────┐
│   User browser   │                  │     DocMan       │
│   (GFGM client)  │                  │   (port 3001)    │
└────────┬─────────┘                  └────────▲─────────┘
         │                                     │ external API
         │ /api/modules/docman/documents       │ + Bearer key
         │ (cookie-authed, GFGM proxy)         │ + X-DocMan-Org-Slug
         ▼                                     │
┌──────────────────┐                            │
│      GFGM        │   docman-client.ts ────────┘
│   (port 3000)    │
└──────────────────┘
```

Two important rules:

1. **The browser never holds DocMan credentials.** All GFGM browser code
   talks to GFGM's own `/api/modules/docman/documents/*` routes. Those
   routes are cookie-authed by `requirePermission` like any other GFGM
   route.
2. **GFGM is DocMan's trusted client.** DocMan's API key gives full
   access to documents in the mapped org. GFGM is responsible for
   enforcing per-user permissions (which it already does for every other
   resource).

## Environment

### Env vars in GFGM

Add to `.env.local`, `.env.example`, and your Hetzner `.env`:

```bash
# Base URL of the DocMan instance GFGM talks to.
# Local dev: http://localhost:3001
# Hetzner:   https://docman.dasinhh.digital
DOCMAN_BASE_URL=http://localhost:3001

# One of the comma-separated values in DocMan's DOCMAN_EXTERNAL_API_KEYS.
# Generate with: openssl rand -hex 32
DOCMAN_API_KEY=<32 hex chars>
```

GFGM uses the active org's slug (`actor.activeOrg.slug`) as
`X-DocMan-Org-Slug`. **The slug must exist on the DocMan side** — see
the bootstrap section below. No env override needed if all GFGM orgs
exist on DocMan.

### Env vars on DocMan

DocMan must have the matching API key:

```bash
DOCMAN_EXTERNAL_API_KEYS=<the same key GFGM sends>,<optionally a second for rotation>
DOCMAN_DOWNLOAD_SECRET=<32 hex chars, openssl rand -hex 32>
DOCMAN_PUBLIC_URL=https://docman.dasinhh.digital   # or http://localhost:3001 in dev
```

### Bootstrap orgs in DocMan

Every GFGM org must exist in DocMan with the same slug. For dev, the
seeded slugs `acme` and `beta` are reused by GFGM directly. For prod,
add the production orgs to DocMan's seed and run the seed once on
deploy.

## File layout in GFGM

```
src/
├── lib/modules/docman/
│   └── docman-client.ts            ← ONLY file that calls DocMan
├── app/api/modules/docman/
│   ├── documents/route.ts          ← POST proxy (upload)
│   └── documents/[id]/route.ts     ← GET (metadata + signed-URL redirect),
│                                     DELETE
├── components/modules/docman/
│   ├── SdbPicker.tsx               ← Command-style picker dialog
│   ├── SdbField.tsx                ← Field wrapper used in Gefahrstoff form
│   └── SdbLink.tsx                 ← "SDB öffnen" link with fresh-token fetch
└── db/schema/modules/docman/       ← (Phase 3) deleted, see migration section
```

## Schema impact in GFGM

Single change on `gefahrstoff`:

```ts
// src/db/schema/modules/gfgm/schema.ts
export const gefahrstoff = pgTable("gefahrstoff", t => ({
  // ... existing columns ...

  // Opaque reference to a DocMan document. Loose ref (no FK across
  // services). Null when no SDB attached yet.
  currentSdbId: text("current_sdb_id"),
}))
```

That's it. No filename cache, no version cache, no date cache. Every
display of SDB metadata goes through DocMan's metadata endpoint and is
SWR-cached client-side. Avoids stale denormalization.

If the project earlier added denormalized `sdbFilename` / `sdbUpdatedAt`
columns, drop them as part of the migration described below.

## The docman-client

Single module that wraps DocMan's external API. Nothing else in GFGM
imports `fetch()` with a DocMan URL.

```ts
// src/lib/modules/docman/docman-client.ts

const BASE = process.env.DOCMAN_BASE_URL!
const KEY = process.env.DOCMAN_API_KEY!

if (!BASE || !KEY) {
  throw new Error("DOCMAN_BASE_URL or DOCMAN_API_KEY missing")
}

export type DocmanDocument = {
  id: string
  kind: string
  subjectId: string | null
  title: string | null
  description: string | null
  filename: string
  mimeType: string
  sizeBytes: string         // string per DocMan spec
  documentDate: string | null
  createdAt: string
}

function headers(orgSlug: string): HeadersInit {
  return {
    authorization: `Bearer ${KEY}`,
    "x-docman-org-slug": orgSlug,
  }
}

export async function uploadDocument(input: {
  orgSlug: string
  kind: string
  subjectId: string | null
  title: string
  description?: string | null
  documentDate?: string | null
  filename: string
  mimeType: string
  data: Buffer
  uploadedByEmail: string
}): Promise<DocmanDocument> {
  const fd = new FormData()
  fd.set("file", new File([new Uint8Array(input.data)], input.filename, {
    type: input.mimeType,
  }))
  fd.set("kind", input.kind)
  if (input.subjectId) fd.set("subjectId", input.subjectId)
  fd.set("title", input.title)
  if (input.description) fd.set("description", input.description)
  if (input.documentDate) fd.set("documentDate", input.documentDate)
  fd.set("uploadedByEmail", input.uploadedByEmail)

  const res = await fetch(`${BASE}/api/external/documents`, {
    method: "POST",
    headers: headers(input.orgSlug),
    body: fd,
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: "upload_failed" }))
    throw new DocmanError(res.status, body.error ?? "upload_failed", body.detail)
  }
  const json = await res.json()
  return json.document
}

export async function getDocumentMetadata(
  orgSlug: string,
  id: string,
): Promise<DocmanDocument | null> {
  const res = await fetch(`${BASE}/api/external/documents/${encodeURIComponent(id)}`, {
    headers: headers(orgSlug),
  })
  if (res.status === 404) return null
  if (!res.ok) throw new DocmanError(res.status, "metadata_failed")
  const json = await res.json()
  return json.document
}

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
  )
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new DocmanError(res.status, body.error ?? "mint_failed")
  }
  return res.json()
}

export async function deleteDocument(orgSlug: string, id: string): Promise<void> {
  const res = await fetch(
    `${BASE}/api/external/documents/${encodeURIComponent(id)}`,
    { method: "DELETE", headers: headers(orgSlug) },
  )
  if (res.status === 204) return
  if (res.status === 404) return // already gone — idempotent
  throw new DocmanError(res.status, "delete_failed")
}

export class DocmanError extends Error {
  constructor(public status: number, public code: string, public detail?: string) {
    super(`DocMan ${status} ${code}${detail ? `: ${detail}` : ""}`)
  }
}
```

Why a custom error class: GFGM proxy routes can map DocMan's status codes
to GFGM's status codes deterministically (`DocmanError.status` is
DocMan's HTTP status, not always what GFGM should return).

## The proxy routes

### `POST /api/modules/docman/documents`

Upload from the browser → DocMan. The browser sends a regular multipart
form; GFGM forwards it with credentials.

```ts
// src/app/api/modules/docman/documents/route.ts
import { NextRequest, NextResponse } from "next/server"
import { requirePermission } from "@/lib/auth-utils"
import { uploadDocument, DocmanError } from "@/lib/modules/docman/docman-client"

export const runtime = "nodejs"

export async function POST(req: NextRequest) {
  const guard = await requirePermission("document", "create")
  if (!guard.ok) return guard.response
  const { actor, org } = guard

  let form: FormData
  try { form = await req.formData() } catch {
    return NextResponse.json({ error: "invalid_form" }, { status: 400 })
  }

  const file = form.get("file")
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "missing_file" }, { status: 400 })
  }
  const kind = (form.get("kind") as string | null) ?? "gefahrstoff_sdb"
  const subjectId = (form.get("subjectId") as string | null) ?? null
  const title = (form.get("title") as string | null)?.trim()
                || file.name
  const documentDate = (form.get("documentDate") as string | null) ?? null

  const data = Buffer.from(await file.arrayBuffer())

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
    })
    return NextResponse.json({ document: doc }, { status: 201 })
  } catch (err) {
    if (err instanceof DocmanError) {
      // Forward DocMan's status for actionable errors (413, 415, 400).
      // Mask 401 → 502 since it indicates GFGM misconfig, not user error.
      const fwd = err.status === 401 || err.status === 404
        ? 502
        : err.status
      return NextResponse.json(
        { error: err.code, detail: err.detail },
        { status: fwd },
      )
    }
    return NextResponse.json({ error: "upload_failed" }, { status: 502 })
  }
}
```

### `GET /api/modules/docman/documents/[id]`

Two modes:
- Default: returns metadata as JSON (used by SWR caches in the UI)
- `?download=1`: mints a signed URL on DocMan and 302-redirects the
  browser. This is what `<SdbLink>` hits.

```ts
// src/app/api/modules/docman/documents/[id]/route.ts
import { NextRequest, NextResponse } from "next/server"
import { requirePermission } from "@/lib/auth-utils"
import {
  getDocumentMetadata,
  mintDownloadUrl,
  deleteDocument,
  DocmanError,
} from "@/lib/modules/docman/docman-client"

export const runtime = "nodejs"

type Params = { params: Promise<{ id: string }> }

export async function GET(req: NextRequest, { params }: Params) {
  const guard = await requirePermission("document", "read")
  if (!guard.ok) return guard.response
  const { org } = guard
  const { id } = await params

  const url = new URL(req.url)
  const download = url.searchParams.get("download") === "1"

  try {
    if (download) {
      const signed = await mintDownloadUrl(org.slug, id)
      // 302 redirect — browser follows to DocMan, no further GFGM call.
      return NextResponse.redirect(signed.url, 302)
    }
    const doc = await getDocumentMetadata(org.slug, id)
    if (!doc) return NextResponse.json({ error: "not_found" }, { status: 404 })
    return NextResponse.json({ document: doc })
  } catch (err) {
    if (err instanceof DocmanError && err.status === 404) {
      return NextResponse.json({ error: "not_found" }, { status: 404 })
    }
    return NextResponse.json({ error: "docman_unreachable" }, { status: 503 })
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  const guard = await requirePermission("document", "delete")
  if (!guard.ok) return guard.response
  const { org } = guard
  const { id } = await params

  try {
    await deleteDocument(org.slug, id)
    return new Response(null, { status: 204 })
  } catch {
    return NextResponse.json({ error: "delete_failed" }, { status: 502 })
  }
}
```

## UI components

Three components. All under `src/components/modules/docman/`.

### `<SdbPicker>` — pick or upload an SDB

Opens in a dialog. The user can either:
1. Drop a PDF (or click to pick) — uploads eagerly via the proxy
2. Cancel (no document attached)

There's no "browse existing documents" mode in v1: DocMan doesn't have a
list endpoint yet (Phase 4), and GFGM only knows the document ids it has
linked from Gefahrstoffe. If a user needs an SDB that's already uploaded
somewhere, they re-upload — cheap and avoids cross-coupling for now.

```tsx
// src/components/modules/docman/SdbPicker.tsx
"use client"

import { useRef, useState } from "react"
import { Upload, X } from "lucide-react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useToast } from "@/components/ui/toast"

const MAX_BYTES = 20 * 1024 * 1024
const ACCEPT = ".pdf,application/pdf"

export function SdbPicker({
  open,
  onClose,
  onUploaded,
  subjectId,
}: {
  open: boolean
  onClose: () => void
  onUploaded: (doc: { id: string; filename: string }) => void
  subjectId: string | null   // gefahrstoff.id, or null on create-then-attach
}) {
  const toast = useToast()
  const inputRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState("")
  const [documentDate, setDocumentDate] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  function pick(f: File | null) {
    setError(null)
    if (!f) { setFile(null); return }
    if (f.size > MAX_BYTES) {
      setError(`Datei zu groß (max. ${MAX_BYTES / 1024 / 1024} MB).`)
      return
    }
    if (f.type !== "application/pdf") {
      setError("Nur PDF-Dateien sind erlaubt.")
      return
    }
    setFile(f)
    // Pre-fill title from filename if empty
    if (!title) setTitle(f.name.replace(/\.pdf$/i, ""))
  }

  async function submit() {
    if (!file || !title.trim()) return
    setBusy(true)
    setError(null)
    try {
      const fd = new FormData()
      fd.append("file", file)
      fd.append("kind", "gefahrstoff_sdb")
      if (subjectId) fd.append("subjectId", subjectId)
      fd.append("title", title.trim())
      if (documentDate) fd.append("documentDate", documentDate)

      const res = await fetch("/api/modules/docman/documents", {
        method: "POST",
        body: fd,
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.detail ?? body.error ?? `HTTP ${res.status}`)
      }
      const { document } = await res.json()
      toast.success(`SDB hochgeladen: ${document.filename}`)
      onUploaded({ id: document.id, filename: document.filename })
      reset()
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload fehlgeschlagen")
    } finally {
      setBusy(false)
    }
  }

  function reset() {
    setFile(null)
    setTitle("")
    setDocumentDate("")
    setError(null)
  }

  return (
    <Dialog open={open} onOpenChange={open => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Sicherheitsdatenblatt hochladen</DialogTitle>
        </DialogHeader>

        <div
          onClick={() => inputRef.current?.click()}
          className="cursor-pointer rounded-md border-2 border-dashed p-6 text-center text-sm hover:border-primary"
        >
          {file ? (
            <p className="font-medium">{file.name}</p>
          ) : (
            <>
              <Upload className="mx-auto h-6 w-6 text-muted-foreground" />
              <p className="mt-2">PDF auswählen oder hierher ziehen</p>
              <p className="mt-1 text-xs text-muted-foreground">
                max. 20 MB
              </p>
            </>
          )}
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            className="hidden"
            onChange={e => pick(e.target.files?.[0] ?? null)}
          />
        </div>

        <Field>
          <FieldLabel>Titel *</FieldLabel>
          <Input value={title} onChange={e => setTitle(e.target.value)} />
        </Field>

        <Field>
          <FieldLabel>Stand (Datum)</FieldLabel>
          <Input
            type="date"
            value={documentDate}
            onChange={e => setDocumentDate(e.target.value)}
          />
        </Field>

        {error && <FieldError>{error}</FieldError>}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Abbrechen
          </Button>
          <Button onClick={submit} disabled={!file || !title.trim() || busy}>
            {busy ? "Lädt hoch…" : "Hochladen"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
```

Notes on this component:

- Eager upload pattern: the upload completes BEFORE the Gefahrstoff form
  is saved. The Gefahrstoff form receives the doc id via the
  `onUploaded` callback and stores it in form state.
- The `subjectId` prop is the Gefahrstoff's id. For "create new
  Gefahrstoff" flows where the id doesn't exist yet, pass `null` — the
  upload still succeeds with `subjectId=null`. After the Gefahrstoff is
  saved, you optionally PATCH the linkage (not implemented in v1; the
  ID-less link works fine for the SDB lookup case).
- The Field/FieldError pattern matches the rest of GFGM's form style.
- Error from the proxy comes back as `{ error, detail }` JSON; we
  display `detail` first, falling back to the code.

### `<SdbField>` — the form-level wrapper

Used inside the Gefahrstoff form. Shows the current SDB (if any), a
"Hochladen…" button to open the picker, a "Entfernen" button to clear
the reference. Compatible with Field/FieldError conventions used
elsewhere.

```tsx
// src/components/modules/docman/SdbField.tsx
"use client"

import { useState } from "react"
import useSWR from "swr"
import { Trash2 } from "lucide-react"
import { Field, FieldError, FieldHelp, FieldLabel } from "@/components/ui/field"
import { Button } from "@/components/ui/button"
import { fetcher } from "@/lib/core/fetcher"
import { SdbPicker } from "./SdbPicker"
import { SdbLink } from "./SdbLink"

export function SdbField({
  value,                  // currentSdbId from form state
  onChange,
  subjectId,              // gefahrstoff.id or null
  error,
}: {
  value: string | null
  onChange: (id: string | null) => void
  subjectId: string | null
  error?: string
}) {
  const [pickerOpen, setPickerOpen] = useState(false)

  // Metadata for the linked doc, if any. revalidateOnFocus off — the
  // doc title doesn't change underneath us.
  const { data, error: fetchError } = useSWR<{ document: { filename: string; documentDate: string | null } }>(
    value ? `/api/modules/docman/documents/${value}` : null,
    fetcher,
    { revalidateOnFocus: false },
  )

  // If the linked doc was deleted in DocMan directly, fetchError
  // surfaces. Offer to clear the dead reference.
  const isDangling = value && fetchError

  return (
    <>
      <Field>
        <FieldLabel>Sicherheitsdatenblatt (SDB)</FieldLabel>

        {!value && (
          <Button variant="outline" onClick={() => setPickerOpen(true)}>
            SDB hochladen…
          </Button>
        )}

        {value && !isDangling && (
          <div className="flex items-center gap-2">
            <SdbLink id={value}>
              {data?.document?.filename ?? "Lade…"}
            </SdbLink>
            {data?.document?.documentDate && (
              <span className="text-xs text-muted-foreground">
                Stand: {new Date(data.document.documentDate).toLocaleDateString("de-DE")}
              </span>
            )}
            <Button variant="ghost" size="sm" onClick={() => onChange(null)}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        )}

        {isDangling && (
          <div className="flex items-center gap-2 rounded-md bg-destructive/10 px-3 py-2 text-sm">
            <span className="text-destructive">
              Verknüpftes SDB nicht mehr verfügbar.
            </span>
            <Button variant="link" size="sm" onClick={() => onChange(null)}>
              Verknüpfung entfernen
            </Button>
          </div>
        )}

        <FieldHelp>
          Aktuelles Sicherheitsdatenblatt als PDF (max. 20 MB).
        </FieldHelp>
        {error && <FieldError>{error}</FieldError>}
      </Field>

      <SdbPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onUploaded={({ id }) => onChange(id)}
        subjectId={subjectId}
      />
    </>
  )
}
```

### `<SdbLink>` — "SDB öffnen" with fresh token

Every click hits the GFGM proxy (`?download=1`), which mints a fresh
DocMan token and 302-redirects. The URL the user lands on always has a
non-expired token because it was minted seconds ago.

```tsx
// src/components/modules/docman/SdbLink.tsx
"use client"

import { ExternalLink } from "lucide-react"
import { ReactNode } from "react"

export function SdbLink({
  id,
  children,
}: {
  id: string
  children: ReactNode
}) {
  return (
    <a
      href={`/api/modules/docman/documents/${id}?download=1`}
      target="_blank"
      rel="noopener"
      className="inline-flex items-center gap-1 text-primary hover:underline"
    >
      <ExternalLink className="h-4 w-4" />
      <span>{children}</span>
    </a>
  )
}
```

That's it. No `useState`, no SWR, no JS. The `<a>` is a real anchor —
right-click, middle-click, "save link as" all work.

## Putting it together: the Gefahrstoff form

Inside `GefahrstoffFormDialog` (or wherever the form lives):

```tsx
const [form, setForm] = useState({
  // ... existing fields ...
  currentSdbId: existingGefahrstoff?.currentSdbId ?? null,
})

// In the JSX, alongside the other Field blocks:
<SdbField
  value={form.currentSdbId}
  onChange={id => setForm({ ...form, currentSdbId: id })}
  subjectId={existingGefahrstoff?.id ?? null}
  error={issuesByField.currentSdbId?.[0]?.message}
/>
```

When the form is submitted, `form.currentSdbId` is included in the
POST/PATCH to GFGM's gefahrstoff API. The Gefahrstoff row is saved with
the (already-uploaded) DocMan document id.

Note that "save the Gefahrstoff anyway on upload failure" doesn't apply
to this flow — because upload is eager, by the time the user submits the
form, the upload either succeeded (so `currentSdbId` is set) or never
happened (so `currentSdbId` is null and the Gefahrstoff saves without
an SDB, which is a normal state).

## Permissions

The proxy routes use GFGM's existing `requirePermission`:

| route | permission |
|---|---|
| `POST /api/modules/docman/documents` | `document.create` |
| `GET /api/modules/docman/documents/[id]` | `document.read` |
| `DELETE /api/modules/docman/documents/[id]` | `document.delete` |

If GFGM's policy doesn't have a `document` resource yet, add it to the
existing role matrix in `src/lib/auth-utils.ts`. Recommended starting
matrix:

| role | read | create | delete |
|---|---|---|---|
| platform admin | ✓ | ✓ | ✓ |
| owner / koordinator | ✓ | ✓ | ✓ |
| fuehrungskraft | ✓ | ✓ | ✗ |
| mitarbeiter | ✓ | ✗ | ✗ |
| auditor / mitarbeitervertretung | ✓ | ✗ | ✗ |

DocMan trusts GFGM's enforcement — the API key gives full org access.
Don't expose the API key to the browser under any circumstances.

## Failure modes

### Upload fails

The picker's `submit()` catches the error and shows it in the
`<FieldError>`. The Gefahrstoff form stays open with `currentSdbId =
null`. The user can retry, cancel, or save without an SDB.

### DocMan unreachable

Symptoms: `fetch()` from `docman-client.ts` throws a connection error.
The proxy route returns `502` (upload) or `503` (download/metadata).
The UI shows a toast: "DocMan ist nicht erreichbar. Bitte später erneut
versuchen."

If the picker is open: same flow as upload-fails. The user can save the
Gefahrstoff without an SDB.

### Linked doc deleted in DocMan directly

`<SdbField>`'s SWR call returns `404`. The field shows
"Verknüpftes SDB nicht mehr verfügbar" with a "Verknüpfung entfernen"
button that sets `currentSdbId` to null in form state. User then either
re-uploads or saves the Gefahrstoff with no SDB.

### Download token expired

Can't happen via normal use because every "SDB öffnen" click hits the
proxy, which mints a fresh 5-minute token. The only way to hit an
expired token is to copy a download URL and paste it more than 5 minutes
later. The browser shows DocMan's `410 expired` JSON. Acceptable —
users learn not to bookmark these URLs.

### MIME rejected

DocMan only accepts the MIME types in its allow-list (PDF, DOCX, etc.).
GFGM's SDB picker constrains the file picker to PDFs (`accept=".pdf"`),
but a browser could still upload anything if drag-and-drop is used. The
proxy returns `415` with `{ error: "unsupported_type" }`; the picker
displays it in `<FieldError>`.

## Migration plan

If your GFGM currently stores SDBs in a local `gfgm.docman_document`
table (proxy storage from an earlier iteration), the migration is:

**Phase 1** (do now): Add `gefahrstoff.current_sdb_id` text column.
Leave existing local docman_document table in place.

```sh
# In GFGM
pnpm db:generate           # creates the migration
pnpm db:migrate
```

**Phase 2** (do now): Ship the proxy code + UI components. Both the
local storage code and the new proxy code coexist; the local code is
unused for new uploads but reads existing data.

**Phase 3** (after re-uploading any SDBs you actually care about):

1. Identify any Gefahrstoffe that still reference the local storage.
   Migrate them by re-uploading via the new picker (manual).
2. Remove the dead code:
   - Delete `src/db/schema/modules/docman/`
   - Delete `src/lib/modules/docman/storage.ts` and
     `document-service.ts` (whatever local-storage code existed)
   - Remove the `docman` module from `src/db/schema/index.ts`
3. `pnpm db:generate` → produces a DROP TABLE migration
4. `pnpm db:migrate`

After Phase 3, the GFGM `docman` module folder contains only the
client + proxy routes + UI components. No local table, no local
storage.

## Local development setup

GFGM developer needs DocMan running locally. Two ways:

### Option A: separate terminals

```sh
# Terminal 1: clone DocMan, run it
cd ../docman
pnpm install
psql -c 'CREATE DATABASE docman_dev;'
psql docman_dev -c 'CREATE EXTENSION pg_trgm; CREATE SCHEMA docman;'
DATABASE_URL=postgres://...docman_dev pnpm db:push
DATABASE_URL=postgres://...docman_dev pnpm db:seed
DOCMAN_EXTERNAL_API_KEYS=test_dev_key_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa \
DOCMAN_DOWNLOAD_SECRET=test_secret_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb \
DOCMAN_PUBLIC_URL=http://localhost:3001 \
PORT=3001 pnpm dev

# Terminal 2: GFGM with matching env
cd gfgm
DOCMAN_BASE_URL=http://localhost:3001 \
DOCMAN_API_KEY=test_dev_key_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa \
pnpm dev
```

### Option B: Docker Compose

If DocMan's repo has a `docker-compose.yml` that brings up a Postgres
+ DocMan on port 3001, just `docker compose up -d` in the DocMan repo,
then run GFGM normally with the env vars pointing at 3001.

The dev API key (`test_dev_key_aaaa...`) can be any 32+ character
string. The download secret can be any 32+ character string. Both
must match between DocMan and GFGM's `.env`.

## Verification (post-deploy)

After deploying both apps:

```bash
# 1. Open a Gefahrstoff in GFGM's UI; click "SDB hochladen…"
# 2. Upload a sample PDF
# 3. Network tab: confirm
#    POST /api/modules/docman/documents → 201
# 4. Save the Gefahrstoff; reload the page
# 5. The SDB link should appear; click it
# 6. Network tab: confirm
#    GET /api/modules/docman/documents/<id>?download=1 → 302
#    GET https://docman.../api/external/documents/<id>/download?token=... → 200 PDF
```

If those four requests fire correctly, integration is live.

## Quick reference

**Where things live:**

- All DocMan-facing code: `src/lib/modules/docman/docman-client.ts`
- Proxy routes: `src/app/api/modules/docman/documents/`
- UI components: `src/components/modules/docman/`
- Schema field: `gefahrstoff.currentSdbId` (text, nullable)

**Required env vars:**

- `DOCMAN_BASE_URL` — where DocMan is running
- `DOCMAN_API_KEY` — one of DocMan's `DOCMAN_EXTERNAL_API_KEYS`

**What goes through GFGM's proxy, what goes direct:**

- Upload → GFGM proxy (server-side auth)
- Metadata → GFGM proxy (server-side auth)
- Delete → GFGM proxy (server-side auth)
- Download → GFGM proxy redirect → DocMan signed URL → browser direct

**Things you can't do:**

- Edit a document's metadata in place (delete + re-upload)
- List all documents in an org (DocMan v1 doesn't expose it)
- Browse "all already-uploaded SDBs across all Gefahrstoffe"

**Things to remember:**

- Browser never holds DocMan credentials
- Eager upload (in the picker), not lazy (at form save)
- Every download click mints a fresh token
- Stale `currentSdbId` is detectable and user-fixable

## See also

- `docs/EXTERNAL-API.md` in the DocMan repo — the contract spec
- `INTEGRATION-PLAN.md` (repo root, if it exists) — the architecture
  decisions and their rationale
- DocMan's `SKILL-docman.md` — patterns, conventions, the test suite
