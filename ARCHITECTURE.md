# Architecture

The deeper *why* behind this starter. Read after `README.md` (quickstart) and
`MODULES.md` (folder rules). If you're Claude or another AI assistant, also
read `SKILL.md` for operational conventions.

This document explains:
1. **Where this fits** in the broader ASP umbrella plan
2. **The data model** — schema decisions and the reasoning
3. **The auth model** — roles, sessions, slug
4. **The module system** — why folder boundaries, why ESLint enforcement
5. **Migration paths** — how this fits with the existing support project,
   how it will fold into ASP

---

## 1. Where this fits

### The umbrella plan

**ArbeitsschutzPortal (ASP)** is an existing multitenant SaaS for workplace
safety management, built with Next.js + better-auth + Drizzle + Postgres.
It owns:

- The authoritative `organization`, `user`, `member`, `session` tables
- The login flow + invitation/registration
- The org-switcher and `/org/[slug]/...` URL convention
- Cross-cutting concerns: roles, permissions, multitenancy

ASP is becoming the **umbrella app** for a family of feature modules:

- **gbu** — Gefährdungsbeurteilungen (already in ASP)
- **gg** — Gefahrstoff/Gefahrgut management (next prototype)
- **docman** — document storage + cross-module API (existing app, to be folded in)
- **support** — messaging + tickets (existing prototype, to be folded in)

All four eventually live as `src/modules/<name>/` folders inside ASP.

### Why this starter exists

Prototyping new modules directly inside ASP is slow:
- ASP has real production data and users
- Schema migrations in ASP affect everyone
- ASP's auth and middleware can't be bypassed for experimentation

So sibling prototypes get built **standalone first**, then **folded in** as
modules. This starter is the scaffold that makes "folding in" cheap. It
provides exactly enough infrastructure to develop a module in isolation
while matching ASP's conventions, so the merge is a folder move + auth
swap, not a redesign.

### The three topologies we considered

When we planned the umbrella, we evaluated three deployment shapes:

**Topology 1** — One Next app, modules as folders. Cookie scoped to
`dasinhh.digital`. Cross-module talk is in-process function calls. Single
deploy, single DB. Simplest auth, richest UX.

**Topology 2** — Multiple subdomain Next apps (`gg.dasinhh.digital`,
`docman.dasinhh.digital`, etc.) sharing a cookie scoped to the parent
domain. Independent deploys. Cross-module talk is HTTP. More moving parts.

**Topology 3** — Next.js multi-zones with rewrites. Subdomain-free, sub-apps
deploy independently, served as one perceived app. Most flexible, most setup
complexity.

**Decision: Topology 1.** Picked because:
- One developer (no team-isolation benefit from independent deploys)
- "Feels like one app" matters to ASP's users (admins navigate freely
  between modules)
- Refactoring across modules is a normal IDE rename, not a coordination
  event
- The discipline of module folder boundaries gives us the structure of
  Topology 2 without the operational cost

During prototype phase, prototypes still deploy independently on subdomains
for development convenience. At merge time, they collapse into Topology 1.

---

## 2. The data model

### Three shared tables

```
organization (text id, slug unique, name, ...)
  ↑
  └─ user.organizationId (Heimat-org, the default activeOrg on login)
  ↑
  └─ member.organizationId (N:N membership with role per org)
       │
       └─ member.userId
```

**organization** mirrors better-auth's organization plugin exactly. Text ID
(not UUID), slug unique, name, logo, metadata. The slug is what appears in
ASP's URLs as `/org/<slug>/...`.

**user** has:
- Text `id` (better-auth convention)
- `email` unique, `name`
- `platformRole` — `"admin"` (super-admin), `"support"` (cross-tenant
  read), or null
- `organizationId` — Heimat-org reference. NULL means user hasn't accepted
  an invitation yet.

**member** is the source of truth for tenancy:
- `(userId, organizationId)` composite PK
- `role` — one of the 6 org roles (or `"member"` from better-auth, aliased
  to `mitarbeiter`)

### Why split `user.role` from `member.role`?

In an earlier version (the original support prototype), `user.role` was a
single flat enum: `super_admin | support | owner | koordinator | mitarbeiter`.
That model breaks down the moment a user is in two orgs with different roles.

The new model is **two layers**:
- **Platform-level** roles on `user.platformRole`. These are cross-tenant by
  design (an `admin` is super-admin globally; a `support` user can see
  across tenants).
- **Org-level** roles on `member.role`. Per-org. A user can be `koordinator`
  in Acme AND `mitarbeiter` in Beta.

This matches better-auth's organization plugin shape exactly. When the
starter merges into ASP, the model is already correct — no code changes
needed.

### Why text IDs?

Better-auth generates string IDs via its own algorithm (random base62-ish
strings, ~16 chars). To match ASP's `organization.id` and `user.id`
exactly — so FK references survive the merge unchanged — the starter
generates IDs the same way.

The cost: text indexes are marginally bigger than UUID indexes (~16 chars
vs 16 bytes). For prototypes this is irrelevant; for ASP at scale, still
fine because Postgres indexes text efficiently.

### Why one PG schema per project, not per module?

You might expect each module to have its own PG schema (`gg`, `docman`,
`support`). Instead, all tables in a project live under one schema
(`app` by default, renamed per project).

Reasons:
- FKs across schemas in Postgres work but add friction (`ALTER TABLE` is
  schema-qualified, search_path matters)
- The merge into ASP would have to re-namespace tables anyway
- Modules don't need schema-level isolation; folder boundaries + ESLint
  give us that already
- One schema = one search_path = one less thing to think about

At merge time, ASP's schemas become the truth: `public` for better-auth
tables, optionally per-module schemas if ASP decides to do that. Either
way, the prototype's schema name is renamed once at merge — no per-table
work.

### Seed shape

The seed creates 3 orgs and 10 users. Specifically:

- **`support-platform`** — the "Berater" (consultant) helper-org. ASP calls
  this the "Operator org" — it's the company running the platform, also a
  normal Organization. Sandra (super-admin) and Sebastian (support staff)
  live here.
- **`acme`** — a customer org. 1 owner, 1 koordinator, 2 mitarbeiter.
- **`beta`** — another customer org. Same structure.

Multi-org test cases:
- **Sebastian** is owner of `support-platform` AND `koordinator` in both
  `acme` and `beta`. Tests the Berater pattern from ASP's docs ("Option A:
  Beraterfirma als Organisation").
- **Maja** is `mitarbeiter` in `beta` AND `auditor` in `acme`. Tests
  cross-tenant membership where someone's primary org is one place but
  they have read-only access elsewhere.

When testing role logic, these two are the interesting cases. Everyone
else is single-org.

---

## 3. The auth model

### The four-layer call stack

```
Browser → API route
              ↓
         requirePermission(req, "gefahrstoff", "create")
              ↓
         requireOrgSession(req)
              ↓
         requireUser(req)
              ↓
         getActor(req)
              ↓
         dev-login cookie / better-auth session
```

Each layer adds one check. Routes typically call only the topmost layer they
need.

**`getActor(req)`** — pure session resolution. Reads the cookie, looks up the
user, builds the `Actor`. Returns `Actor | null`.

**`requireUser(req)`** — returns Actor or a 401 NextResponse. Use for routes
that just need any logged-in user (e.g. `/api/auth/me`).

**`requireOrgSession(req, slug?)`** — returns Actor + verified active org. If
no active org, 403. If slug is provided and doesn't match the active org's
slug, 404 (no leak about whether the slug exists). Use for routes scoped to
an org but without specific permission checks.

**`requirePermission(req, resource, action, slug?)`** — full check. Calls
`requireOrgSession` then runs the permission registry. Use for any route that
mutates or reads protected resources.

### The session cookie

Carries only `userId` and `activeOrgId`. Role, name, email — none of those
are in the cookie. They come from the DB at request time.

Why? Two reasons:
- Matches better-auth's session shape (which stores `activeOrganizationId`
  on the session row, not on the user)
- Means role changes take effect on the next request, not after the user
  re-logs in

### Why not real better-auth in the starter?

Three reasons:

1. **Faster iteration.** Real better-auth means real email-based signup,
   verification, password resets — all the things you don't want to set up
   for a prototype.
2. **Avoid bootstrap conflicts.** ASP has better-auth configured a specific
   way (custom roles, admin plugin, organization plugin with dynamic AC).
   Standing up an independent better-auth in each prototype would mean
   duplicating that config, and the duplications would drift.
3. **The shape is what matters.** The starter's dev-login produces the same
   `Actor` shape that real better-auth would. Feature code written against
   `Actor` works unchanged after the merge.

### Org switching

`POST /api/auth/set-active-org` with `{ orgId }` or `{ orgSlug }` updates the
cookie's `activeOrgId`. Validates the user is a member (platform users skip
this check — they can switch to any org).

This mirrors better-auth's `setActive` exactly. At merge time, this endpoint
is removed; better-auth provides it.

### Permission registry

The starter ships an empty registry. Projects extend it via
`registerPermission` calls at app startup. The pattern is:

```ts
import { registerPermission } from "@/lib/auth-utils";

registerPermission(({ actor, orgRole, resource, action }) => {
  // policy returning boolean
});
```

Multiple registrations are AND-combined — ALL must return true. Typical use:

- One registration for "platform overrides" (admin → allow all; support →
  read-only)
- One registration for "org role matrix" (owner/koordinator → CRUD;
  mitarbeiter → read; etc.)

Feature-specific permission functions (`canViewGefahrstoff`,
`canEditTicket`) live in `src/lib/modules/<name>/permissions.ts` and call
the Actor helpers. They're not registered with the registry; they're called
directly by service functions.

---

## 4. The module system

### Why folder boundaries

The temptation is to organize by *type* (all components in
`src/components/`, all services in `src/lib/`, etc.). That works for small
projects. For a project meant to fold into a multi-module umbrella, it falls
apart:

- When extracting "the gg module," what's in/out becomes a per-file decision
- Refactors touch unrelated code
- New developers have to grep across the entire tree to understand a feature

Organizing by *feature* (module folder) instead:

- The module is a unit — folder = feature = drop-in unit
- Extraction is `mv`, not refactor
- The boundary between "this module's code" and "everyone's code" is
  visible in the directory tree
- Cross-module dependencies are physically obvious (and prevented by lint)

### Why ESLint enforcement

Conventions documented in a wiki get violated. Conventions enforced by
tooling don't.

The starter uses **`eslint-plugin-boundaries`** with four element types:
- **`shared`** — generic utilities, foundation code
- **`module`** — module-specific code, with a captured `moduleName`
- **`app-shared`** — root layout, auth pages, shared API routes
- **`app-module`** — module routes (pages + API)

The rules express the dependency matrix:

| From → | shared | module:X | app-shared | app-module:X |
|---|---|---|---|---|
| `shared` | ✅ | ❌ | ❌ | ❌ |
| `module:X` | ✅ | same X only | ❌ | ❌ |
| `app-shared` | ✅ | ❌ | ✅ | ❌ |
| `app-module:X` | ✅ | same X only | ❌ | same X only |

The `${from.moduleName}` capture in the rule config means rules generalize
to any module name — adding `docman` requires zero ESLint config change.

### The one allowed exception

`src/db/seed/seed.ts` (the master seed orchestrator) is exempted from the
boundary rule. It HAS to import each module's seed function to call them in
order — that's its job.

If you find yourself wanting another shared-knows-about-modules exception,
that's a design smell. Most of the time, the right answer is to invert
control: instead of the shared layer reaching into modules, have modules
register themselves with a shared registry at import time. We may go this
direction if/when we have 5+ modules.

### Naming "the placeholder module"

The starter ships with `gg` as the example module. This is because GG is
the next prototype we're actually building. For projects building something
else, `MODULES.md` has a sed one-liner that renames `gg` → `<your-name>`
everywhere in 30 seconds.

We considered shipping with `example` as a generic name. Decided against
because:
- Most users would rename it anyway
- Concrete examples are easier to learn from than abstract ones
- "gg" in the right places signals "this is a real project module," not
  "this is template scaffolding"

---

## 5. Migration paths

### From the original support prototype

The original support project (the first prototype, with messaging +
tickets) used a different shape:
- Flat `Actor = { id, role, orgId }`
- UUIDs for `user.id` and `organization.id`
- Single `user.role` enum mixing platform and org roles
- All tables at `src/db/schema.ts`, all components at
  `src/components/<feature>/`

Migrating it to the new starter shape is documented in
`SUPPORT-MIGRATION.md`. ~1 day of work. The feature logic (services, tests,
routes) stays unchanged — only the auth seam, the schema, and the file
layout change.

### To ASP (the umbrella)

When a prototype is feature-complete and merges into ASP:

| Starter | ASP destination | Action |
|---|---|---|
| `src/app/(modules)/<n>/` | `src/app/org/[slug]/<n>/` | Move; route params gain `[slug]` |
| `src/app/api/modules/<n>/` | `src/app/api/org/[slug]/<n>/` (or kept flat) | Move per ASP convention |
| `src/components/modules/<n>/` | `src/modules/<n>/components/` | Move |
| `src/lib/modules/<n>/` | `src/modules/<n>/lib/` | Move |
| `src/db/schema/modules/<n>/schema.ts` | `src/modules/<n>/schema.ts` | Move; re-export from ASP's schema barrel |
| `src/db/seed/modules/<n>/seed.ts` | `src/modules/<n>/seed.ts` | Called from ASP's seed orchestrator |
| Shared half | DISCARD | ASP has equivalents |

The "shared half" (`src/lib/core/`, `src/components/ui/`, `src/db/schema/core.ts`,
`src/lib/auth-utils.ts`, etc.) gets thrown away because ASP already has them.
Roughly half the starter exists exactly to enable the prototype to run
standalone — that half evaporates at merge.

What survives unchanged:

- The module folder (everything under `*/modules/<name>/`)
- The `Actor` shape (the same in starter and ASP)
- Permission functions (they take `Actor`; the Actor source changes from
  dev-login to better-auth, but the functions don't)
- The schema definitions for the module's tables (FKs to `organization.id`
  and `user.id` re-target ASP's tables, which is a one-line change in the
  schema file)

### The merge sequence we plan

1. Prototype is feature-complete and tested standalone
2. Open a dedicated "merge" chat with: the prototype output, ASP's current
   `package.json`, ASP's current schema, ASP's permissions config
3. The merge plan covers:
   - Schema rename (`app` schema → ASP's namespace)
   - FK retargeting (to ASP's `organization`, `user`, `member`)
   - Auth swap (dev-login → `auth.api.getSession`)
   - Folder move (per the table above)
   - Permission registry merge (add the prototype's policies to ASP's)
   - Route URL changes (gain `[slug]` param)
4. Run ASP's full test suite + the prototype's tests against the merged DB
5. Deploy to ASP staging

Estimated effort per merge: 1-2 days, assuming the prototype is healthy.

---

## Open questions for future iteration

These aren't decided yet. When they come up, this document gets updated.

1. **Cross-module communication after merge.** In-process function calls
   are the obvious answer for synchronous reads. For events ("ticket created"
   → "send email" → "audit log entry"), do we use a small in-process event
   bus, or just direct calls? Decision deferred until we have ≥2 modules
   merged.

2. **Per-tenant feature flags.** Some tenants might want GG enabled but
   not Support. ASP doesn't have a feature-flag system yet. Will need one;
   shape TBD.

3. **Soft delete vs hard delete.** Tickets have `closed_at` but not
   `deleted_at`. Hazard assessments in ASP have neither. We probably want
   soft delete for everything with audit value, hard delete for ephemera.
   Convention not yet codified.

4. **Module-level config.** Each module probably has its own configuration
   (e.g. GG might have an "Editierbare Mengenbereich-Kategorien" admin UI).
   Where does that config live? Per-org JSONB column? Separate config table?
   Decision deferred until a real use case arises.

---

## Further reading

- `README.md` — quickstart, what's in the starter, what's not
- `MODULES.md` — folder rules, "add a new module" recipe, ESLint config
  explanation
- `SKILL.md` — operational conventions for Claude (or any AI coding
  assistant) working on this project
- `SUPPORT-MIGRATION.md` (separate file, in repo's docs or alongside this
  zip) — migration plan for the original support prototype
- `HILFE.md` — end-user-facing help, rendered at `/hilfe`
- ASP's own `PROJECT.md` — the source of truth for the umbrella plan
