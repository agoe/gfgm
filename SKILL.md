---
name: starter
description: Conventions, structure, and patterns for the ASP-compatible Next.js starter (the umbrella ArbeitsschutzPortal family of prototypes — gg, docman, support, gbu, etc.). USE THIS SKILL whenever you're writing or editing code in a project derived from this starter, OR when you're being asked to add a feature, debug an issue, set up auth, design a schema, write tests, or do anything else that touches the starter's foundation. ALSO use this skill when the user mentions ASP, ArbeitsschutzPortal, GG, Gefahrstoff, Gefahrgut, DocMan, the "support" project, organizational slug, `Actor`, `requirePermission`, `getSecureOrgSession`, dev-login, module boundaries, the `member` table, or better-auth integration plans — these are all signals you're in this project's universe and the conventions below apply.
---

# starter skill

You're working in (or with) a Next.js prototype scaffolded from the
ASP-compatible starter. This skill captures the architectural conventions
that aren't obvious from the file listing — the *why*, the load-bearing
constraints, the mistakes the project has already learned from.

Read this end-to-end the first time you touch the project. After that, refer
back to specific sections as needed.

## TL;DR — the conventions that actually matter

1. **`requireUser` / `requireOrgSession` / `requirePermission` are the auth
   seam.** Never read cookies directly outside `src/lib/dev-login.ts`. Every
   route reads auth through these helpers.
2. **`Actor` shape is fixed.** `{ id, platformRole, activeOrg: { id, slug, role } | null }`.
   Matches ASP's better-auth shape. Don't extend it without a strong reason.
3. **Modules don't import from each other.** ESLint enforces this. Shared
   code doesn't know about modules either. One exception: `src/db/seed/seed.ts`
   is the orchestrator.
4. **Schema namespace is per-project, not per-module.** All tables (core +
   module) live under one PG schema (`app`, `gg`, `support`, etc.). Rename
   `appSchema = pgSchema("app")` and the `schemaFilter` in `drizzle.config.ts`.
5. **Text IDs, not UUIDs**, for `organization`, `user`, `member`. Mirrors
   better-auth so the ASP merge is a rename, not a redesign.
6. **URLs eventually live at `/org/[slug]/<module>/...`** in ASP. During
   prototype, use whatever URLs make sense; design routes so adding `[slug]`
   later is mechanical.
7. **Cookie carries `userId` + `activeOrgId` only.** Role is resolved from
   DB at request time. Matches better-auth's session shape.
8. **German UI, English code/comments.** Project-wide convention.
9. **`pnpm` only.** Not npm, not yarn.
10. **Use shadcn `base-mira` style on Base UI, NEVER `@radix-ui/*`.** UI
    primitives are already shipped.

## What this starter is, briefly

A drop-in Next.js scaffold for building sibling prototypes that will eventually
be folded into the ArbeitsschutzPortal (ASP) umbrella as folder modules under
`ASP/src/modules/<name>/`. The starter provides:

- ASP-compatible schema (`organization`, `user`, `member` mirror better-auth)
- ASP-compatible auth helpers (mocked via dev-login, swapped for real
  better-auth at merge)
- Module-based directory layout enforced by ESLint
- 10 seed users across 3 orgs (including multi-org Berater and inter-tenant
  member for testing)

## Directory layout (load-bearing)

```
src/
├── app/
│   ├── (auth)/                # SHARED auth routes
│   ├── (shared)/              # SHARED non-module routes (hilfe, etc.)
│   ├── (modules)/<name>/      # MODULE routes
│   ├── api/auth/              # SHARED auth API
│   ├── api/organizations/     # SHARED
│   ├── api/users/             # SHARED dev-login picker
│   ├── api/modules/<name>/    # MODULE API routes
│   ├── layout.tsx             # root
│   └── page.tsx               # root redirect
├── components/
│   ├── ui/                    # SHARED shadcn primitives
│   ├── core/                  # SHARED chrome
│   └── modules/<name>/        # MODULE components
├── lib/
│   ├── core/                  # SHARED utilities (utils, time, markdown)
│   ├── auth-utils.ts          # SHARED auth helpers
│   ├── dev-login.ts           # SHARED cookie HMAC
│   ├── permissions.ts         # SHARED Actor + role helpers
│   └── modules/<name>/        # MODULE services + module-permissions
├── db/
│   ├── schema/
│   │   ├── core.ts            # SHARED tables
│   │   ├── index.ts           # barrel
│   │   └── modules/<name>/schema.ts
│   ├── seed/
│   │   ├── core.ts            # SHARED seed
│   │   ├── core-users.ts      # data definitions
│   │   ├── seed.ts            # ORCHESTRATOR (the one shared/module bridge)
│   │   └── modules/<name>/seed.ts
│   ├── index.ts               # pg pool + drizzle
│   └── migrate.ts             # custom migration runner
├── hooks/                     # SHARED hooks
├── test/                      # SHARED test utilities
└── types/                     # SHARED types
```

See `MODULES.md` for detailed boundary rules and the "add a new module" recipe.

## The auth model

Three layers, each calling the next:

```
getActor(req)                  →  Actor | null
requireUser(req)               →  Actor + 401 helper
requireOrgSession(req, slug?)  →  Actor + verified active org + 401/403/404
requirePermission(req, resource, action, slug?)
                               →  All of above + permission check
```

**The `Actor` type:**

```ts
type Actor = {
  id: string;
  platformRole: 'admin' | 'support' | null;
  activeOrg: {
    id: string;
    slug: string;
    role: 'owner' | 'koordinator' | 'fuehrungskraft'
        | 'mitarbeitervertretung' | 'auditor' | 'mitarbeiter';
  } | null;
};
```

**Two-layer role model:**
- **Platform roles** (`user.platformRole`): `admin` (super-admin), `support`
  (cross-tenant read + limited write). Null for normal users.
- **Org roles** (`member.role`, N:N): 6 values. Better-auth's literal `"member"`
  aliases to `mitarbeiter` in permission checks.

**Why split?** Platform roles are cross-tenant; org roles are per-org. A user
can be `admin` AND `koordinator` in org X AND `auditor` in org Y. The shape
matches ASP exactly so the merge is mechanical.

## Permission registry

`requirePermission` calls a pluggable registry. Empty by default — projects
register policies at app startup:

```ts
// src/lib/permissions-registry.ts (project adds this)
import { registerPermission } from "@/lib/auth-utils";

registerPermission(({ actor, orgRole, resource, action }) => {
  if (actor.platformRole === "admin") return true;
  if (actor.platformRole === "support") return action === "read";
  if (orgRole === "owner" || orgRole === "koordinator") return true;
  if (orgRole === "mitarbeiter") return action === "read";
  return false;
});
```

Multiple `registerPermission()` calls are AND-combined — ALL must return true.

**Important:** the registry is for cross-cutting *policies*. Feature-specific
permission functions (`canViewGefahrstoff`, `canEditTicket`) belong in
`src/lib/modules/<name>/permissions.ts` and call the Actor helpers
(`isPlatformUser`, `isInActiveOrg`, etc.).

## When you add a feature

Typical sequence:

1. **Schema** — add tables to `src/db/schema/modules/<your-module>/schema.ts`.
   FKs to `organization.id` and `user.id` from `@/db/schema/core`. Run
   `pnpm db:generate` to make the migration.
2. **Service layer** — `src/lib/modules/<your-module>/<feature>-service.ts`.
   Pure functions taking a `db` or `tx` argument so callers can wrap in
   transactions.
3. **Feature permissions** — `src/lib/modules/<your-module>/permissions.ts`.
   Functions take `Actor` and return boolean. Don't call DB from these
   (synchronous, fast); if you need DB, write an `async` variant.
4. **API route** — `src/app/api/modules/<your-module>/<feature>/route.ts`.
   Calls `requirePermission(req, "<feature>", "<action>")` at the top.
5. **UI component** — `src/components/modules/<your-module>/<feature>/...`.
6. **Page route** — `src/app/(modules)/<your-module>/<feature>/page.tsx`.
7. **Tests** — service tests in `src/lib/modules/<your-module>/__tests__/`,
   using the `withRollback` helper.
8. **Seed sample data** — `src/db/seed/modules/<your-module>/seed.ts`.

## Banked lessons (mistakes the project has already learned)

Read these whenever a similar situation arises. Each one cost someone real
debugging time and is worth taking seriously.

### Drizzle + Postgres specifics

- **Drizzle's `tx.execute()` raw SQL returns timestamps as STRINGS, not Date
  objects.** Use a `toIso(x)` helper to normalize: `typeof x === 'string' ? x
  : x.toISOString()`. Bit me when a query worked locally but failed when
  switched between query builder and raw SQL.

- **Postgres `now()` is transaction-scoped.** Every `now()` call inside one
  transaction returns the SAME microsecond. If you need monotonic ordering
  of rows inserted in one tx (e.g. status events on a ticket), add a
  `bigserial seq` column and `ORDER BY seq`, not `ORDER BY created_at`.
  `created_at` ties → arbitrary order → flaky tests.

- **`DROP SCHEMA <name> CASCADE` does NOT reset Drizzle migrations.**
  Drizzle tracks applied migrations in its own `drizzle` schema. Clean
  reset:
  ```sh
  psql -c "DROP SCHEMA IF EXISTS app CASCADE; DROP SCHEMA IF EXISTS drizzle CASCADE;"
  ```

- **`ADD COLUMN ... NOT NULL` on a non-empty table fails.** Drizzle-kit
  generates this naively. Hand-edit the migration: add nullable, backfill
  with `UPDATE`, then `SET NOT NULL`. Three statements; safe for existing
  data.

- **Migration 0000 creates the PG schema (`CREATE SCHEMA "app"`).** Do NOT
  pre-create the schema in `migrate.ts` — Drizzle's first migration handles it.

### Auth + sessions

- **Always check `/api/auth/me` first when debugging data-layer issues.**
  Wrong user logged in is the #1 cause of "but my permission check is correct
  and it's still 403". Saves hours.

- **Login UX needs a visible session indicator.** Without it, users get
  confused about who they're logged in as and try to "login as user X" while
  still being user Y. The starter's `/login` page shows "Eingeloggt als …"
  for exactly this reason.

- **Logout BEFORE login on the dev-login page.** The starter does this
  already (`signIn` calls `fetch("/api/auth/logout")` first). Avoids
  stale-cookie-alongside-new-cookie quirks in some browsers.

### UI

- **shadcn `base-mira` style on Base UI** — NEVER `@radix-ui/*`. The starter
  ships the primitives. `lucide-react` is at version 1.x (real, not squatter);
  don't downgrade.

- **`Button asChild` doesn't exist** in this codebase — no Slot primitive.
  For `<Link>`-as-button, style the `<Link>` directly with the button's
  Tailwind classes.

- **Base UI `onValueChange` signature is `(value: string | null, ...)`** —
  coerce nulls before passing to handlers.

- **German typography**: `„text&ldquo;` (U+201E open, U+201C close). ESLint
  complains about literal `"` inside JSX; use `&ldquo;` entity.

### Architecture

- **State-machine validation in service via `canTransitionStatus` + `FOR
  UPDATE`; permissions checked at route boundary.** Don't sprinkle permission
  checks throughout the service layer. The service trusts its caller has
  already verified the permission; the route is the only place that calls
  `requirePermission`.

- **Internal notes need 3-layer gate**: schema column + write-gate in service
  + read-filter in service. Forgetting any one leaks data.

- **Per-tenant numbering** (e.g. `TI-N`, `GG-N`): use ASP's MAX(seq_no)+1
  pattern + `UNIQUE(org_id, seq_no)` constraint + 3-retry on unique violation.
  Gaps on rollback are intentional and audit-safe.

- **Tenant disambiguation uses org UUIDs (or text IDs), NOT slugs in URLs**
  — until ASP merge. Then slugs come from better-auth's active org. URL
  patterns like `/api/tickets/TI-1?tenant=<orgId>` for platform users.

### Testing

- **Use `withRollback` from `src/test/db-helpers.ts`** for integration tests
  that mutate. Each test runs inside a transaction that ALWAYS rolls back,
  so the seeded baseline stays intact.

- **`global-setup.ts` auto-seeds** if seed users are missing. Means
  `pnpm test:integration` works on a fresh DB without explicit setup.

### General

- **Partial zip updates are dangerous.** When delivering changes, always list
  exact files changed. The user can't tell from "I updated the starter" which
  files moved where.

- **"Can't resolve X" CSS/JS error usually means the package isn't installed,
  not that the import is wrong.** Check `package.json` first.

- **eslint-config-next 16+ is flat-config native.** No `FlatCompat` wrapper
  needed (this was a v9 → flat config migration thing).

- **`Next.js middleware must use `runtime: 'nodejs'` in the config export**
  (NOT Edge runtime). Required for DB access, module-level caches, and
  better-auth. The starter doesn't ship middleware, but if you add one,
  Node runtime is mandatory.

## When debugging a "this should work but doesn't"

In rough order of likelihood:

1. **Check `/api/auth/me`** — is the right user logged in? Right `activeOrg`?
2. **Check the cookie** — name is `app_session`. Decode it in browser devtools.
   Payload should be `userId.activeOrgId.signature` (base64url'd).
3. **Check `pnpm typecheck`** — sometimes a runtime error is a type error in
   disguise.
4. **Check `pnpm lint`** — boundary violations show up here, often pointing
   at a real architectural mistake.
5. **Check the DB directly** — `psql` it, look at `app.member`, look at
   `app."user"`. Mismatch between cookie and DB is common.
6. **Check the schema barrel** (`src/db/schema/index.ts`) — if you added a
   module table but forgot to re-export it, drizzle-kit silently doesn't
   see it.
7. **Drop both schemas and re-migrate** — when migrations get into a weird
   state, `DROP SCHEMA app CASCADE; DROP SCHEMA drizzle CASCADE;` + `pnpm
   db:reset` is the fastest recovery.

## When you're about to merge into ASP

The migration is roughly mechanical. See `MODULES.md` for the file-move table.
Three things to remember:

1. **Module folder moves wholesale** to `ASP/src/modules/<name>/`.
2. **Shared half of the starter is discarded** — ASP already has its
   equivalents (real `auth-utils.ts`, real `organization` table, real
   shadcn primitives).
3. **The Actor shape stays.** Feature code written against the starter's
   `Actor` works unchanged after the merge; only the function that builds
   the Actor swaps from dev-login cookie to better-auth session.

## What NOT to do

- ❌ Don't read cookies outside `src/lib/dev-login.ts`. Use the auth helpers.
- ❌ Don't import from another module's internals (`@/lib/modules/<other>/*`).
  Cross-module talk goes through HTTP (today) or service calls (after merge).
- ❌ Don't add shared-knows-about-modules files beyond `src/db/seed/seed.ts`.
  If you need one, it's a design smell — discuss first.
- ❌ Don't change the `Actor` shape without coordinating across all sibling
  prototypes and ASP itself.
- ❌ Don't drop `user.organizationId` (the Heimat-org) — better-auth uses it
  as the default `activeOrganizationId` on login.
- ❌ Don't add `super_admin` as a role value. The platform super-admin in ASP
  is `user.role === "admin"`. The starter uses `platformRole === "admin"`.
- ❌ Don't pre-create the `app` PG schema in `migrate.ts`. Drizzle's migration
  0000 does it.
- ❌ Don't use UUIDs for `organization.id` or `user.id`. Text IDs match
  better-auth.

## When in doubt

Read `MODULES.md` for the directory rules, the `README.md` for the quickstart,
and `SUPPORT-MIGRATION.md` (if you're migrating an existing project) for the
step-by-step. The `ARCHITECTURE.md` (sibling file) has the deeper *why*.

Bank any new lesson you learn into this SKILL.md so the next person doesn't
hit it again.
