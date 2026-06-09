# GFGM — Gefahrstoffmanagement (Prototyp)

Built on top of the ASP starter (see `README.md` for the upstream
quickstart). Sibling to the `support` project; merges into ASP under
`src/modules/gfgm/` later.

## What's in this project

Two modules under one umbrella:

- **`gfgm`** — Gefahrstoffverzeichnis per § 6 GefStoffV
  - Tables: `arbeitsbereich`, `gefahrstoff`, `gefahrstoff_arbeitsbereich`,
    enum `mengenbereich`
  - Routes: `/gfgm` (table + filter + print + export + dialog)
  - API: `/api/modules/gfgm/{gefahrstoffe,gefahrstoffe/[id],gefahrstoffe/export,arbeitsbereiche}`
  - Spec axes covered today: A) Bezeichnung, B) Einstufung (Piktogramme +
    H-Sätze + Gefahrenklassen + Signalwort), C) Mengenbereich, D)
    Arbeitsbereiche (N:M), E) SDB-Verweis + Stand
- **`docman`** — minimal tenant-scoped document store
  - Tables: `docman_document` (with discriminating `kind` column)
  - Routes: none (consumed by other modules via API)
  - API: `/api/modules/docman/documents` + `/[id]?download=1`
  - Storage backend: local filesystem under `DOCMAN_STORAGE_DIR` (defaults
    to `./.docman-storage`). Swap for object store later.

## DocMan integration pattern

DocMan exposes an HTTP API. Other modules **do not import DocMan code**
(ESLint enforces this) — they:

1. Call DocMan's API directly with `kind="<module>_<purpose>"` (e.g.
   `kind="gefahrstoff_sdb"`)
2. **Copy** the React picker component into their own module tree. The
   master copy is at `src/components/modules/docman/document-picker.tsx`;
   the gfgm copy is `src/components/modules/gfgm/document-picker.tsx`.
   Keep them in sync manually — there's no automation.

## Permission registry

`src/lib/permissions-registry.ts` is the project's cross-cutting policy.
Imported as a side-effect by `src/app/layout.tsx` so it runs once per
server-process boot, before any API route invokes `requirePermission()`.

Policy:
- `admin` platform role → everything
- `support` platform role → read everywhere
- org `owner` / `koordinator` → everything in their org
- org `fuehrungskraft` → read + create + update (no delete)
- org `mitarbeitervertretung` / `auditor` / `mitarbeiter` → read only

Feature-specific helpers (e.g. `canManageArbeitsbereich`) live in
`src/lib/modules/gfgm/permissions.ts`.

## Outstanding spec items (Mandant / Standort / Abteilung)

The spec requires the Verzeichnis to be sliceable by Mandant, Standort,
**and** Abteilung. Today:

- Mandant ✅ — tenanted by `organizationId`, every query scopes by active org
- Standort ⚠️ — stored as free text on `arbeitsbereich`, **no filter or export
  slice yet**
- Abteilung ⚠️ — same

To add: derive Standort + Abteilung dropdowns via `SELECT DISTINCT` on
`arbeitsbereich`, pipe selected filter into the page and into the
`/gefahrstoffe/export` query string. Schema doesn't change.

## What to know before extending

- **shadcn primitives I added by hand** (`table.tsx`, `checkbox.tsx`,
  `separator.tsx`) are minimal stand-ins matching the project's
  `base-mira`-on-Base-UI style. Regenerate them via `npx shadcn add` when
  you want the full upstream API.
- **GHS pictograms** in `src/components/modules/gfgm/ghs-pictogram.tsx`
  are schematic inline SVGs, not the official UNECE artwork. Replace
  before any production-facing use.
- **Data fetching** uses SWR exclusively for reads. Mutations are plain
  `await fetch(...)` followed by `mutate()` on the relevant SWR key —
  matches the starter convention and ASP sister project rules.
- **No `useEffect` in this codebase** (other than as a comment). Lazy
  `useState` initialisers + render keys are used where the obvious
  `useEffect` would otherwise appear.

## Verified gates

| Gate | Result |
|---|---|
| `pnpm install` | clean |
| `pnpm typecheck` | 0 errors |
| `pnpm lint` | 0 errors (2 preexisting warnings in starter config files) |
| `pnpm db:generate` | 7 tables + 1 enum, all under `gfgm` schema |
| `pnpm build` | 17 routes |
| ESLint boundary smoke-test | cross-module import correctly rejected |

DB migrate + seed not yet verified locally (needs a running Postgres);
the migration SQL is valid and the seed code compiles + typechecks.
