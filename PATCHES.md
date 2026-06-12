# Drop 1 — patches to existing files

The four files in this drop are **new** and can be copied straight into the
repo. The five edits below apply to **existing** files.

## 1. `src/lib/auth-utils.ts` — add `email` to Actor

Find the `Actor` type and add `email`:

```ts
export type Actor = {
  id: string;
  email: string;                                       // NEW
  platformRole: "admin" | "support" | null;
  activeOrg: {
    id: string;
    slug: string;
    role: OrgRole;
  } | null;
};
```

Find `getActor()` (or whatever loads the user row from the cookie) and add
`email` to the SELECT:

```ts
const [row] = await db
  .select({
    id: user.id,
    email: user.email,                                 // NEW
    platformRole: user.platformRole,
    activeOrgId: user.activeOrgId,
    // ... any other existing columns
  })
  .from(user)
  .where(eq(user.id, session.userId))
  .limit(1);
```

And the construction of the returned Actor:

```ts
return {
  id: row.id,
  email: row.email,                                    // NEW
  platformRole: row.platformRole,
  activeOrg: /* existing logic */,
};
```

Anywhere else in the codebase that constructs an `Actor` literal (e.g. in
tests or seed scripts) will also need an `email` field — TypeScript will
yell at you about each one.

## 2. `src/lib/auth-utils.ts` — confirm `document` resource

You said the `document` resource is already in `checkPermission`. Verify the
proposed matrix matches what's there:

| role | read | create | delete |
|---|---|---|---|
| platform admin | ✓ | ✓ | ✓ |
| owner / koordinator | ✓ | ✓ | ✓ |
| fuehrungskraft | ✓ | ✓ | ✗ |
| mitarbeiter | ✓ | ✗ | ✗ |
| auditor / mitarbeitervertretung | ✓ | ✗ | ✗ |

If yours allows `mitarbeiter.create` and you want them to upload SDBs, that
matches the existing GFGM pattern where any org member can attach
documents. Adjust if needed — this is a policy decision, no right answer.

## 3. `src/db/schema/modules/gfgm/schema.ts` — drop `sdbStand` (if present)

In the `gefahrstoff` table definition, find and remove:

```ts
// REMOVE if present:
sdbStand: varchar("sdb_stand", { length: 10 }),
```

Keep `currentSdbId` — that's the one and only reference to a DocMan
document.

If `sdbStand` isn't there, no-op — `pnpm db:generate` will just produce no
migration diff.

After the schema edit:

```sh
pnpm db:generate
pnpm db:migrate
```

If you have any service or API code that reads/writes `sdbStand` (e.g.
`gefahrstoff-service.ts`, the gefahrstoffe POST/PUT routes, or the
CSV-export route), remove those references too. TypeScript will catch
them.

## 4. `.env.example` — add the two DocMan env vars

Add to `.env.example` and `.env.local`:

```bash
# DocMan integration — see docs/DOCMAN-INTEGRATION.md
# Base URL of the DocMan instance GFGM talks to.
#   Local dev: http://localhost:3001
#   Hetzner:   https://docman.dasinhh.digital
DOCMAN_BASE_URL=

# One of the comma-separated values in DocMan's DOCMAN_EXTERNAL_API_KEYS.
# Generate with: openssl rand -hex 32
DOCMAN_API_KEY=
```

The `docman-client.ts` module throws at import time if these are missing —
better to fail loudly at boot than silently at first upload.

## 5. Deployment doc — org bootstrap checklist

Add to whatever you use for deployment notes (`docs/DEPLOY.md`, repo
README, runbook, whatever). Concrete checklist item:

> ### Org bootstrap in DocMan
>
> Before deploying GFGM to production, every GFGM org must exist in DocMan
> with the **same slug**. Without this, `X-DocMan-Org-Slug: <slug>` resolves
> to `404 org_not_found` on every upload.
>
> For each new GFGM org added in production:
>
> 1. SSH to the DocMan host
> 2. Open a psql session into DocMan's DB
> 3. Insert a matching org with the same slug
>
> (Or — preferred — add the org to DocMan's `seed.ts` and run the seed once.
> Idempotent via `ON CONFLICT (slug) DO NOTHING`.)
>
> `acme` and `beta` are seeded on both sides for development; no action
> needed there.

## After applying these patches

1. `pnpm db:generate` — confirms whether `sdbStand` was actually in your schema
2. `pnpm db:migrate` — drops the column if so
3. `pnpm typecheck` — catches any stale references to `actor.email` (should be none — only the new code uses it) or `sdbStand` (likely a handful to clean up)
4. `pnpm lint`
5. Set `DOCMAN_BASE_URL` and `DOCMAN_API_KEY` in `.env.local` pointing at local DocMan
6. `pnpm dev`, then test the proxy with curl (see below)

## Verifying Drop 1 with curl

Once both apps are running and the env vars match:

```bash
# Get a GFGM dev-login cookie value from the browser (DevTools → Application → Cookies),
# then:
COOKIE='gfgm-session=<paste-value-here>'

# 1. Upload — must include subjectId (or pass an empty one):
curl -i -X POST http://localhost:3000/api/modules/docman/documents \
  -b "$COOKIE" \
  -F "file=@/path/to/sample.pdf" \
  -F "kind=gefahrstoff_sdb" \
  -F "title=Test SDB" \
  -F "documentDate=2026-06-01"
# → 201 with { document: { id: "...", ... } }
# Save the id.

DOC_ID=...

# 2. Metadata
curl -i -b "$COOKIE" http://localhost:3000/api/modules/docman/documents/$DOC_ID
# → 200 with { document: { ... } }

# 3. Download — should 302 redirect to DocMan's signed URL
curl -i -b "$COOKIE" "http://localhost:3000/api/modules/docman/documents/$DOC_ID?download=1"
# → 302 with Location: http://localhost:3001/api/external/documents/.../download?token=...

# Follow the redirect:
curl -i -b "$COOKIE" -L "http://localhost:3000/api/modules/docman/documents/$DOC_ID?download=1"
# → 200, PDF bytes

# 4. Delete
curl -i -X DELETE -b "$COOKIE" http://localhost:3000/api/modules/docman/documents/$DOC_ID
# → 204
```

If 1–4 all work, Drop 1 is good and we move to Drop 2 (UI components +
form integration).
