---
name: gfgm-docman-integration
description: Architecture, configuration, testing, and troubleshooting reference for the GFGM ↔ DocMan integration in the ArbeitsschutzPortal (ASP) family. USE THIS whenever working on document upload/download flows, the SdbPicker eager-persist pattern, the external API contract, cross-service auth (Bearer key + slug header), HMAC signed-URL downloads, or debugging DocMan integration issues. Trigger phrases include GFGM, DocMan, SDB upload, gefahrstoff, X-DocMan-Org-Slug, external API, signed URL, docman-client, eager-persist, DOCMAN_BASE_URL.
---

# GFGM ↔ DocMan Integration

The reference for everything cross-cutting between GFGM (the Gefahrstoff
module) and DocMan (the document store). For module conventions within
either app, see `asp-module-conventions`.

## 1. Architecture

Two Next.js apps, separate processes today, same family. GFGM owns
Gefahrstoff inventory; DocMan owns binary documents. SDBs live in DocMan,
referenced from GFGM by id.

```
Browser
  │
  │ cookie-authenticated requests
  ▼
GFGM (port 3002 in dev)
  │
  │ /api/modules/docman/* — internal proxy routes
  │ - injects Bearer API key + X-DocMan-Org-Slug
  │ - browser never sees DocMan's key
  ▼
DocMan (port 3000 in dev)
  │
  │ /api/external/* — service-to-service routes
  │ - Bearer + slug auth
  │ - signed-URL downloads (HMAC, 5 min TTL)
  ▼
Postgres (separate schemas: gfgm, docman)
```

Key invariant: **GFGM never reveals DocMan auth to the browser**. Even
file downloads route through a GFGM proxy that mints a signed URL on
DocMan and 302-redirects the browser to it. The signed URL has a short
TTL and an HMAC token in the query string.

## 2. Configuration

### GFGM `.env.local`

```bash
# Points at DocMan. Local dev: http://localhost:3000
# Hetzner:                   https://docman.dasinhh.digital
DOCMAN_BASE_URL=http://localhost:3000

# One of the comma-separated values in DocMan's DOCMAN_EXTERNAL_API_KEYS.
# Generate with: openssl rand -hex 32
DOCMAN_API_KEY=<paste>
```

`docman-client.ts` throws at import time if either is missing — fail loud
at boot is better than silent failure at first upload.

### DocMan `.env`

```bash
# Comma-separated list of accepted Bearer keys. Rotate by adding the new
# key, deploying GFGM with it, then removing the old.
DOCMAN_EXTERNAL_API_KEYS=<key1>,<key2>

# HMAC secret for signed download URLs. Generate with: openssl rand -hex 32
DOCMAN_DOWNLOAD_SECRET=<paste>

# Public origin of the DocMan UI. Used by GFGM proxy to build the
# "In DocMan öffnen" deep link. Local: http://localhost:3000
DOCMAN_PUBLIC_URL=http://localhost:3000

# Feature flag (one of several): full-text search over document text
DOCMAN_FEATURE_FULLTEXT_SEARCH=true
```

### Org bootstrap (critical, easy to forget)

Every GFGM org **must exist in DocMan with the same slug**. Without this,
every upload returns `404 org_not_found` from DocMan.

In dev: `acme` and `beta` are seeded on both sides.

In prod: add new orgs to DocMan's `seed.ts` and run the seed, or insert
manually via psql. The seed uses `ON CONFLICT (slug) DO NOTHING` so it's
idempotent.

## 3. Auth model

### Browser → GFGM

Standard cookie-based dev-login. Cookie name is `app_session`
(**underscore, not hyphen** — see gotcha #1 below). `requirePermission`
reads it and resolves `actor` + `org` from the DB.

### GFGM → DocMan

Every cross-service request includes two headers:

```
Authorization: Bearer <DOCMAN_API_KEY>
X-DocMan-Org-Slug: <slug>
```

DocMan's `authenticateExternal()` checks the Bearer against
`DOCMAN_EXTERNAL_API_KEYS` and resolves the org by slug. The
slug-not-id design means the two services don't need to share org ids.

### Browser → DocMan (downloads only)

For SDB downloads, GFGM mints a signed URL via DocMan's
`/api/external/documents/[id]/download-token` and 302-redirects the
browser to it. URL format:

```
{DOCMAN_BASE_URL}/api/external/documents/{id}/download?token={tokenString}
```

`tokenString` is `<expiresAtMs>.<hmac-base64url>`, default 5 min TTL. The
download route validates without needing Bearer auth — pure HMAC.

## 4. Permission model (GFGM-side)

The proxy routes use GFGM's standard `requirePermission`. Resources
relevant to this integration:

| Resource | Action | Required for |
|---|---|---|
| `document` | `create` | POST /api/modules/docman/documents (upload) |
| `document` | `read`   | GET .../[id] (metadata or download) |
| `document` | `delete` | DELETE .../[id] |
| `gefahrstoff` | `update` | PATCH .../gefahrstoffe/[id]/sdb |

Roles → permissions (proposed):

| Role | document.read | document.create | document.delete | gefahrstoff.update |
|---|---|---|---|---|
| platform admin | ✓ | ✓ | ✓ | ✓ |
| owner / koordinator (org) | ✓ | ✓ | ✓ | ✓ |
| fuehrungskraft (org) | ✓ | ✓ | ✗ | ✓ |
| mitarbeiter / auditor (org) | ✓ | ✗ | ✗ | ✗ |

Inline policy in `auth-utils.ts` — no plugin registry (broke under
Turbopack in early iterations).

## 5. Eager-persist pattern (SDB lifecycle)

The DocumentPicker no longer holds upload state locally waiting for
"Speichern". Every upload and every delete persists *immediately* via the
parent's `onPersist(newId | null)` callback, which PATCHes only the
`currentSdbId` column on the Gefahrstoff row.

### Why

Without eager-persist: user uploads SDB → form holds new id in local
state → user closes form / cancels / navigates away → SDB is in DocMan
but no Gefahrstoff references it → orphan.

With eager-persist: every upload is immediately written to the
Gefahrstoff. No way to leave orphans through normal UX.

### Gates

Picker is enabled only when ALL of:

1. **`subjectId !== null`** — Gefahrstoff exists in DB. Create mode is
   blocked with the message "Erst Gefahrstoff speichern, dann SDB
   hochladen." User saves the Gefahrstoff (without SDB) first, then
   reopens for editing.
2. **`disabled === false`** — parent says the form is in a valid state.
   Computed via `GefahrstoffInputSchema.safeParse(buildPayload(form))`.
3. **Title and Stand (date) are filled** — picker's own validation.

### Error chain

```
User clicks upload
  → POST /api/modules/docman/documents (multipart with file + metadata)
    → GFGM proxy injects API key + slug, forwards to DocMan
    → On 4xx/5xx: toast error, picker stays in empty state, no state change

  → On 201: parent's onPersist(newId) callback fires
    → PATCH /api/modules/gfgm/gefahrstoffe/{id}/sdb
    → On 4xx/5xx: picker DELETES the just-uploaded doc in DocMan
      (orphan prevention), toast "Speichern fehlgeschlagen. Datei wurde
      wieder gelöscht."
    → On 200: setForm({ currentSdbId: newId }), mutate the list endpoint

  → Replace flow: if a previous SDB existed, picker DELETES it in DocMan
    (fire-and-forget, console.warn on failure)
```

### Delete flow

```
User clicks trash icon
  → confirm dialog ("SDB entfernen? Die Datei wird auch in DocMan
    gelöscht...")
  → On cancel: nothing happens
  → On confirm: parent's onPersist(null) callback fires
    → PATCH .../sdb with { sdbId: null }
    → On 4xx/5xx: toast error, NO DocMan delete (keeps consistent state)
    → On 200: DELETE the doc on DocMan (fire-and-forget)
```

### Why a dedicated PATCH endpoint, not the main PUT

User is mid-edit on other Gefahrstoff fields when the upload happens.
A full PUT would clobber those unsaved changes. The PATCH route
(`/api/modules/gfgm/gefahrstoffe/[id]/sdb`) updates *only* `currentSdbId`
and `updatedAt`. Tenant-scoped via `organizationId`.

### Gefahrstoff delete cascade

When a whole Gefahrstoff is deleted, its current SDB is dropped in
DocMan as best-effort:

```ts
// Order matters: local DB first, DocMan cleanup second.
const gef = await getGefahrstoff(org.id, id);
const sdbId = gef?.currentSdbId ?? null;
const ok = await deleteGefahrstoff(org.id, id);
if (!ok) return 404;
if (sdbId) {
  try {
    await deleteDocument(org.slug, sdbId);
  } catch (err) {
    console.warn(`Local delete OK, DocMan SDB ${sdbId} delete failed:`, err);
  }
}
return 204;
```

## 6. Curl test plans

### 6.1 DocMan direct (validates DocMan in isolation)

```bash
DOCMAN_KEY="paste-from-DOCMAN_EXTERNAL_API_KEYS"

# 1. Upload
curl -i -X POST http://localhost:3000/api/external/documents \
  -H "Authorization: Bearer $DOCMAN_KEY" \
  -H "X-DocMan-Org-Slug: acme" \
  -F 'file=@/path/to/sample.pdf' \
  -F 'kind=gefahrstoff_sdb' \
  -F 'title=Test SDB' \
  -F 'uploadedByEmail=test@example.com' \
  -F 'documentDate=2026-06-01'
# → 201 { document: { id: "...", ... } }

DOC_ID="<id from above>"

# 2. Metadata
curl -i -H "Authorization: Bearer $DOCMAN_KEY" -H "X-DocMan-Org-Slug: acme" \
  http://localhost:3000/api/external/documents/$DOC_ID
# → 200 { document: { ... } }

# 3. Download token
curl -i -X POST -H "Authorization: Bearer $DOCMAN_KEY" -H "X-DocMan-Org-Slug: acme" \
  -H "Content-Type: application/json" \
  -d '{"ttlSeconds":300}' \
  http://localhost:3000/api/external/documents/$DOC_ID/download-token
# → 200 { url: "...", expiresAt: "..." }
#   The url is publicly fetchable (HMAC in querystring) — no auth needed.

# 4. Delete (idempotent)
curl -i -X DELETE -H "Authorization: Bearer $DOCMAN_KEY" -H "X-DocMan-Org-Slug: acme" \
  http://localhost:3000/api/external/documents/$DOC_ID
# → 204
```

### 6.2 GFGM proxy (validates the integration)

```bash
# Get a fresh cookie from the browser: DevTools → Application → Cookies →
# copy the VALUE of `app_session`. Then:
COOKIE='app_session=<paste-value>'
# ⚠️ underscore, not hyphen — see gotcha #1

# 1. Upload via proxy
curl -i -X POST http://localhost:3002/api/modules/docman/documents \
  -b "$COOKIE" \
  -F 'file=@/path/to/sample.pdf' \
  -F 'kind=gefahrstoff_sdb' \
  -F 'title=Test SDB' \
  -F 'documentDate=2026-06-01'
# → 201, GFGM injects the Bearer key + slug from your active org
#   ⚠️ no uploadedByEmail field — proxy gets it from actor.email

DOC_ID="<id from above>"

# 2. Metadata via proxy
curl -i -b "$COOKIE" http://localhost:3002/api/modules/docman/documents/$DOC_ID
# → 200 { document: { ..., docmanUrl: ".../documents?q=..." } }

# 3. Download (302 redirect to DocMan signed URL)
curl -i -b "$COOKIE" \
  "http://localhost:3002/api/modules/docman/documents/$DOC_ID?download=1"
# → 302, Location: http://localhost:3000/api/external/documents/.../download?token=...

# Follow:
curl -i -b "$COOKIE" -L \
  "http://localhost:3002/api/modules/docman/documents/$DOC_ID?download=1"
# → 200, PDF bytes

# 4. Delete via proxy
curl -i -X DELETE -b "$COOKIE" http://localhost:3002/api/modules/docman/documents/$DOC_ID
# → 204
```

### 6.3 SDB eager-persist flow (UI-level smoke test)

Walk through in the browser after wiring the new picker:

1. **Create mode** — open "Neuer Gefahrstoff". Section 4 (SDB) shows
   greyed-out empty state. Inline message: "Erst Gefahrstoff speichern,
   dann SDB hochladen." Title/date inputs disabled. Upload button disabled.
2. **Save the Gefahrstoff** (without SDB). Form closes. Reopen for
   editing.
3. **Section 4 now enabled.** Fill Titel + Stand. Upload button enables
   only when BOTH are filled. Click upload → toast "SDB hochgeladen und
   gespeichert."
4. **Close the form without "Speichern".** Reload list. Gefahrstoff still
   has the SDB linked — proves eager-persist worked independently of
   form save.
5. **Edit again, click trash on SDB.** Confirm dialog appears. Cancel →
   nothing. Confirm → toast "SDB entfernt." Section 4 empty.
6. **Invalidate the form** (clear Stoff selection). SDB section greys
   out, picker disabled with "Bitte zuerst alle Pflichtfelder ausfüllen."
   Restore Stoff → picker re-enables.

## 7. Gotchas (learned the hard way)

### 7.1 Cookie name: `app_session` (underscore), not `app-session`

Defined in `src/lib/dev-login.ts` as `export const COOKIE_NAME = "app_session"`.
A previous version used a hyphen; if your browser still has the orphan
hyphenated cookie, delete it via DevTools → Application → Cookies. Curl
variable name doesn't matter; what matters is the cookie name in the
`-b 'name=value'` string.

### 7.2 Base UI's `Button` does not support `asChild`

That's a Radix pattern. Base UI uses `render={<a/>}` prop. But the
cleanest fix is to skip the abstraction entirely:

```tsx
// Doesn't compile in Base UI build:
<Button asChild><a>...</a></Button>

// Works, but adds indirection:
<Button render={<a href="..." />}>label</Button>

// Cleanest — semantically it's a link:
<a className="ghost-button-classes..." href="...">label</a>
```

The DocumentPicker uses the plain `<a>` approach for the "In DocMan
öffnen" link.

### 7.3 `Select.Value` renders the raw value

If `<Select.Value />` is self-closing, it shows the underlying `value`
string (e.g. an enum literal like `"lt_1"`), not the SelectItem children.
Pass a render-function child to map value → label:

```tsx
<SelectValue>
  {(v: string) => MENGENBEREICH_LABELS[v as Mengenbereich] ?? v}
</SelectValue>
```

### 7.4 `requirePermission` signature in GFGM

```ts
const { actor, org, error } = await requirePermission(req, "document", "create");
if (error) return error;
if (!org) return NextResponse.json({ error: "org_required" }, { status: 400 });
if (!actor?.email) return NextResponse.json({ error: "email_required" }, { status: 400 });
```

`error` is the rejection response if applicable. `actor` and `org` are
possibly null even after the guard — narrow before using `org.slug` or
`actor.email`.

### 7.5 Don't confuse PG schema with table prefix

DocMan tables live in **PG schema `docman`**, with table names also
prefixed `docman_` (e.g. `docman.docman_document`). Mildly redundant but
intentional — both layers of namespacing survive a future single-app
merge.

GFGM tables live in **PG schema `gfgm`**, prefixed by feature (e.g.
`gfgm.gefahrstoff`, `gfgm.gefahrstoff_stamm`).

Cross-module FKs are forbidden in code (ESLint `boundaries`) and avoided
in the DB — `gefahrstoff.currentSdbId` is a loose `text` reference, no FK.

### 7.6 docker compose doesn't re-read `.env` on existing containers

After editing DocMan's `.env`:

```bash
docker compose down && docker compose up -d
# or:
docker compose up -d --force-recreate
```

Verify the var actually reached the container:

```bash
docker compose exec docman printenv | grep DOCMAN_FEATURE_FULLTEXT_SEARCH
```

### 7.7 Port collisions

GFGM = 3002, DocMan = 3000 in dev. Check before debugging "doesn't work":

```bash
lsof -nP -iTCP:3000 -sTCP:LISTEN
lsof -nP -iTCP:3002 -sTCP:LISTEN
```

`DOCMAN_BASE_URL` in GFGM's env must match where DocMan actually runs.

### 7.8 Stale cookies after secret rotation

Cookie payloads are HMAC-signed with `APP_SESSION_SECRET`. Rotate the
secret → all existing cookies become invalid → users (and curl tests)
get 401 until they sign in fresh. Symptom: `curl -i ... → 401` with no
body change but cookies look right.

Fix: open `localhost:3002`, sign in, copy fresh cookie value from
DevTools.

### 7.9 zsh and `-F` curl arguments

```bash
# zsh interprets =YYYY-MM-DD as a glob qualifier:
-F documentDate=2026-06-01      # ⚠️  may fail with "unknown file attribute"

# Single quotes are safe:
-F 'documentDate=2026-06-01'    # ✓

# File upload needs @ prefix:
-F 'file=@/path/to.pdf'         # ✓ uploads file
-F 'file=/path/to.pdf'          # ⚠️ sends path as string
```

### 7.10 `Next.js Server Action not found` (404 + `x-nextjs-action-not-found: 1`)

Symptom: 404 on a route you know exists. Usually means Next's request
classifier mistook your call for a Server Action (mangled body, missing
`@` on `-F`, dev server hasn't recompiled the new route). Quick checks:

```bash
ls src/app/api/modules/docman/documents/route.ts
pnpm typecheck
# Restart pnpm dev after creating new routes.
```

## 8. File layout reference

### GFGM repo

```
src/
├── app/api/modules/
│   ├── docman/documents/
│   │   ├── route.ts                    POST upload (proxy)
│   │   └── [id]/route.ts               GET metadata/download, DELETE (proxy)
│   └── gfgm/gefahrstoffe/[id]/
│       ├── route.ts                    PUT/DELETE the gefahrstoff
│       └── sdb/route.ts                PATCH currentSdbId only
├── components/modules/gfgm/
│   ├── document-picker.tsx             eager-persist picker (this file is the contract)
│   ├── gefahrstoff-form-dialog.tsx     consumer of the picker
│   └── ghs-pictogram.tsx               Wikimedia SVGs via <img>
├── lib/modules/docman/
│   └── docman-client.ts                ONLY place that calls DocMan
└── public/ghs/                         9 SVG pictograms
```

### DocMan repo

```
src/
├── app/api/external/documents/
│   ├── route.ts                        POST upload (Bearer + slug)
│   └── [id]/
│       ├── route.ts                    GET metadata, DELETE
│       ├── download/route.ts           GET signed-URL endpoint (token in qs)
│       └── download-token/route.ts     POST mint signed URL
└── lib/external-api/
    ├── auth.ts                         authenticateExternal()
    └── signed-url.ts                   HMAC mint/verify
```

## 9. Troubleshooting flow

When something's broken, work the chain in order. Don't jump steps.

### Symptom: upload fails

1. **Is GFGM seeing your cookie?**
   ```bash
   curl -i -b "$COOKIE" http://localhost:3002/api/me   # or equivalent
   ```
   401 here means cookie is wrong or stale. Fix cookie before continuing.

2. **Is GFGM's proxy reachable?**
   ```bash
   curl -i -b "$COOKIE" http://localhost:3002/api/modules/docman/documents \
     -X POST  # bare, no form
   ```
   Should get 400 invalid_form, NOT 404 not_found. 404 means the route
   isn't compiled — restart `pnpm dev`.

3. **Is DocMan reachable from GFGM?**
   Test DocMan directly (curl §6.1). If that fails, the integration
   can't succeed regardless. Fix DocMan first.

4. **Are env vars present in the GFGM process?**
   ```bash
   echo $DOCMAN_BASE_URL $DOCMAN_API_KEY
   ```
   In dev: check `.env.local`. In Docker: `docker compose exec gfgm printenv`.

5. **Does the actor have an email?**
   ```sql
   select id, email from "user" where id = '<actor-id>';
   ```
   `requirePermission` returns the actor, but the email needs to be in
   the SELECT. If null, `actor.email` is empty → 400 email_required.

### Symptom: FTS doesn't return results

The user-side feature flag is `DOCMAN_FEATURE_FULLTEXT_SEARCH`. The
content checkbox in the SearchBox adds `&content=1` to the URL. Check:

1. `curl http://localhost:3000/api/features` — `fullTextSearch: true`?
2. `curl 'http://localhost:3000/api/files?q=word&content=1'` — does it find docs?
3. SQL: `select count(text_content) from docman.docman_document` — any docs have text?
4. SearchBox URL: does ticking the checkbox add `&content=1` to the URL?

If 1-3 ✓ and 4 ✗ → UI bug; SearchBox doesn't sync state to URL on first
render. Usually a `useEffect` mount-time fix.

## 10. Open questions / future work

Things that came up but were deferred:

- **DocMan title/date editing** — no PATCH endpoint on DocMan's external
  API. To edit, delete-and-re-upload. Worth adding if users complain.
- **Browse existing DocMan docs in GFGM** — DocMan has no list endpoint
  on its external API today. If/when added, the picker could grow a
  "Verknüpfung mit vorhandenem Dokument" mode.
- **Orphan GC on DocMan** — current best-effort delete + eager-persist
  prevents *most* orphans, but failures can leak. A nightly job scanning
  for unreferenced docs would be the cleanup.
- **Sharp dependency in DocMan** — only used for 100×100 thumbnails on
  PNG/JPEG uploads. Cross-arch builds work but the dep is heavy. Could
  swap for ImageScript (pure JS) or drop and show MIME badges instead.
- **`uploadedByEmail` audit value** — DocMan stores this as a string
  copy of GFGM's user email at upload time. If the user's email changes
  later, audit is stale. Acceptable for prototype.
