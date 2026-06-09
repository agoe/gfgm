# starter

ArbeitsschutzPortal-family prototype scaffold. **ASP-compatible Actor shape +
module-based directory layout** — designed as a drop-in piece for the ASP
umbrella app.

## What you get

- **Stack**: Next 16, TypeScript, React 19, Tailwind v4, shadcn `base-mira` on
  Base UI, Drizzle + `pg`, Vitest.
- **ASP-shaped schema**: `organization`, `user`, `member` mirror better-auth's
  organization+admin plugin tables. Text IDs (not UUID) so the merge is rename,
  not redesign.
- **7 roles, 2 layers**:
  - **Platform** (`user.platformRole`): `admin` (super-admin), `support`
    (cross-tenant read + limited write).
  - **Org** (`member.role`, N:N): `owner`, `koordinator`, `fuehrungskraft`,
    `mitarbeitervertretung`, `auditor`, `mitarbeiter`. Better-auth's literal
    `"member"` aliases to `mitarbeiter`.
- **`Actor` type** matches ASP's `getSecureOrgSession` shape:
  `{ id, platformRole, activeOrg: { id, slug, role } | null }`.
- **ASP-shaped auth helpers** in `src/lib/auth-utils.ts`:
  - `getActor(req)`, `requireUser(req)`, `requireOrgSession(req, slug?)`,
    `requirePermission(req, resource, action, slug?)`.
- **Module-based directory layout**: shared code at root, module-specific
  code under `*/modules/<name>/`. ESLint enforces boundaries between modules.
  See `MODULES.md`.
- **Dev-login** (HMAC cookie) with `activeOrgId` payload.
  `POST /api/auth/set-active-org` mirrors better-auth's `setActive`.
- **10 seed users across 3 orgs** including multi-org Berater (Sebastian) and
  inter-tenant member (Maja).
- **Help page** at `/hilfe` reads `HILFE.md` via 80-line markdown renderer.
- **shadcn UI primitives**: button, card, badge, input, label, textarea,
  dialog, select, sonner, breadcrumb.
- **Tests scaffold**: `withRollback` helper + auto-seed global-setup.

## Renames to do before first commit

1. **Project name** in `package.json` (currently `starter`).
2. **Schema namespace** in `src/db/schema/core.ts` — `appSchema =
   pgSchema("app")`. Rename `"app"` per project. Also update
   `schemaFilter: ["app"]` in `drizzle.config.ts`.
3. **Module name**: the starter ships `gg` as the placeholder. If you're
   building something else, rename `gg` everywhere — see `MODULES.md`.

After step 2, regenerate the migration:
```sh
rm -rf drizzle && pnpm db:generate
```

## Quick start

```sh
pnpm install
cp .env.example .env
# edit .env:
#   DATABASE_URL=postgres://user:pw@localhost:5432/your_db
#   APP_SESSION_SECRET=<paste from: openssl rand -hex 24>
pnpm db:reset      # migrate + seed
pnpm dev           # → http://localhost:3000
```

Then `/login` shows the 10 seed users. Sandra is super-admin;
Sebastian is a multi-org Berater. Logging in redirects to `/gg`
(the placeholder module).

## Verified gates (when this starter was assembled)

| Gate | Result |
|---|---|
| `pnpm install` | clean |
| `npx tsc --noEmit` | 0 errors |
| `npx eslint src/` | 0 errors (boundary rules enforced) |
| Boundary violation smoke-test | caught ✓ |
| `pnpm db:migrate` | applies the initial migration |
| `pnpm db:seed` | 3 orgs, 10 users, 13 memberships |
| `pnpm build` | 11 routes |

## Module conventions

See `MODULES.md` for the layout, the rules, and the "add a new module"
recipe. Short version:

- **Shared code** lives at top-level `src/lib/`, `src/components/ui/`,
  `src/db/schema/core.ts`.
- **Module code** lives under `*/modules/<name>/` everywhere.
- **ESLint enforces**: modules don't import from each other; shared
  code doesn't import from modules. The seed orchestrator is the one
  documented exception.

## Permission registry

The starter's `requirePermission()` calls a pluggable registry. Empty by
default — projects extend it:

```ts
// src/lib/permissions-registry.ts (project-specific)
import { registerPermission } from "@/lib/auth-utils";

registerPermission(({ actor, orgRole, resource, action }) => {
  if (actor.platformRole === "admin") return true;
  if (actor.platformRole === "support") return action === "read";
  if (orgRole === "owner" || orgRole === "koordinator") return true;
  if (orgRole === "mitarbeiter") return action === "read";
  return false;
});
```

Import at app startup. Multiple `registerPermission()` calls are
AND-combined.

## After ASP merge

Swap one file (`src/lib/dev-login.ts`) for a thin better-auth session
reader; remove `POST /api/auth/set-active-org` (better-auth replaces it).
Everything else stays unchanged. Module folder moves to
`ASP/src/modules/<name>/` intact. See `MODULES.md` for the move-mapping
table.
