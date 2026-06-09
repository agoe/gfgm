# Module conventions

This starter is structured to be a **drop-in module** for ArbeitsschutzPortal
(ASP), an umbrella Next.js app. The directory layout encodes which code is
**shared** (lives at ASP's root after merge) and which is **module-specific**
(lives at `ASP/src/modules/<name>/...` after merge).

The boundaries are enforced by ESLint (`eslint-plugin-boundaries`). You
can't accidentally cross them — try it and lint will fail.

## The layout

```
src/
├── app/
│   ├── (auth)/                # SHARED auth routes (login)
│   ├── (shared)/              # SHARED non-module routes (hilfe)
│   ├── (modules)/
│   │   └── gg/                # MODULE routes
│   ├── api/
│   │   ├── auth/              # SHARED auth API
│   │   ├── organizations/     # SHARED org API
│   │   ├── users/             # SHARED dev-login picker API
│   │   └── modules/
│   │       └── gg/            # MODULE API routes
│   ├── layout.tsx             # root layout
│   └── page.tsx               # root redirect
├── components/
│   ├── ui/                    # SHARED shadcn primitives
│   ├── core/                  # SHARED app chrome
│   └── modules/
│       └── gg/                # MODULE components
├── lib/
│   ├── core/                  # SHARED utilities
│   ├── auth-utils.ts          # SHARED auth helpers
│   ├── dev-login.ts           # SHARED cookie HMAC
│   ├── permissions.ts         # SHARED Actor + role helpers
│   └── modules/
│       └── gg/                # MODULE services + permissions
├── db/
│   ├── schema/
│   │   ├── core.ts            # SHARED tables (organization, user, member)
│   │   ├── index.ts           # barrel: re-exports core + every module
│   │   └── modules/
│   │       └── gg/
│   │           └── schema.ts  # MODULE tables
│   └── seed/
│       ├── core.ts            # SHARED seed (orgs, users, members)
│       ├── seed.ts            # ORCHESTRATOR (calls core + each module)
│       └── modules/
│           └── gg/
│               └── seed.ts    # MODULE seed
├── hooks/                     # SHARED hooks
├── test/                      # SHARED test utilities
└── types/                     # SHARED types
```

## The rules

### Rule 1 — Modules don't import from each other.

```
src/lib/modules/gg/*          ← CAN import from shared, can't import from docman
src/components/modules/gg/*   ← same
src/db/schema/modules/gg/*    ← same
src/db/seed/modules/gg/*      ← same
```

Cross-module communication goes through:
- **Server-to-server HTTP** (today, while modules are separate apps)
- **Service-layer function calls** (after ASP merge, when modules share a process)

Never through shared code that knows about both modules.

### Rule 2 — Shared code doesn't know about modules.

```
src/lib/core/*           ← CANNOT import from src/lib/modules/*
src/components/ui/*      ← CANNOT import from src/components/modules/*
src/db/schema/core.ts    ← CANNOT import from src/db/schema/modules/*
```

Shared code is the foundation. If a "shared" helper needs to know about a
specific module's types, it's not really shared — promote the type to the
module, or write the helper to be generic.

### The one allowed exception

`src/db/seed/seed.ts` (the master seed orchestrator) is allowed to import
each module's seed function. It HAS to know about modules to call them in
order. ESLint exempts this file specifically.

If you need another shared-knows-about-modules file in the future, add it
to the override list in `eslint.config.mjs`. Default is to NOT add such
exceptions — find another design first.

## Adding a new module

Suppose you want to add a module called `docman` alongside `gg`:

1. Create the module folders:
   ```sh
   mkdir -p src/lib/modules/docman
   mkdir -p src/components/modules/docman
   mkdir -p src/db/schema/modules/docman
   mkdir -p src/db/seed/modules/docman
   mkdir -p 'src/app/(modules)/docman'
   mkdir -p src/app/api/modules/docman
   ```

2. Add the schema at `src/db/schema/modules/docman/schema.ts`.

3. Re-export from the barrel, `src/db/schema/index.ts`:
   ```ts
   export * from "./core";
   export * from "./modules/gg/schema";
   export * from "./modules/docman/schema";   // ← new
   ```

4. Add the seed at `src/db/seed/modules/docman/seed.ts` exporting
   `seedDocman(orgIdBySlug)`.

5. Wire it into `src/db/seed/seed.ts`:
   ```ts
   import { seedGg } from "./modules/gg/seed";
   import { seedDocman } from "./modules/docman/seed";   // ← new

   await seedGg(orgIdBySlug);
   await seedDocman(orgIdBySlug);                         // ← new
   ```

6. Add routes at `src/app/(modules)/docman/` and `src/app/api/modules/docman/`.

7. Add components at `src/components/modules/docman/` and lib at
   `src/lib/modules/docman/`.

8. Regenerate the migration: `pnpm db:generate`.

9. Lint enforces boundaries automatically — no ESLint config change needed
   (rules use `${capture(moduleName)}` to refer to "the module" generically).

## Renaming the placeholder

The starter ships `gg`. To rename to e.g. `inventory`:

```sh
mv src/lib/modules/gg src/lib/modules/inventory
mv src/components/modules/gg src/components/modules/inventory
mv src/db/schema/modules/gg src/db/schema/modules/inventory
mv src/db/seed/modules/gg src/db/seed/modules/inventory
mv 'src/app/(modules)/gg' 'src/app/(modules)/inventory'
mv src/app/api/modules/gg src/app/api/modules/inventory

# Update references
grep -rln '"gg"\|/gg/\|/modules/gg/\|seedGg\|GgLayout\|GgHomePage' src/ \
  | xargs sed -i 's|gg|inventory|g; s|Gg|Inventory|g'

sed -i 's|./modules/gg/schema|./modules/inventory/schema|' src/db/schema/index.ts
sed -i 's|./modules/gg/seed|./modules/inventory/seed|; s|seedGg|seedInventory|' src/db/seed/seed.ts
sed -i 's|/gg|/inventory|' src/app/page.tsx

rm -rf drizzle && pnpm db:generate
```

## After ASP merge

| Starter path | ASP destination | Action |
|---|---|---|
| `src/app/(modules)/<name>/` | `src/app/org/[slug]/<name>/` | Move; route params gain `[slug]` |
| `src/app/api/modules/<name>/` | `src/app/api/org/[slug]/<name>/` (or kept flat) | Move per ASP convention |
| `src/components/modules/<name>/` | `src/modules/<name>/components/` | Move |
| `src/lib/modules/<name>/` | `src/modules/<name>/lib/` | Move |
| `src/db/schema/modules/<name>/schema.ts` | `src/modules/<name>/schema.ts` | Move; re-export from ASP's schema barrel |
| `src/db/seed/modules/<name>/seed.ts` | `src/modules/<name>/seed.ts` | Move; called from ASP's seed orchestrator |
| `src/lib/core/*`, `src/components/ui/*`, etc. | DISCARD | ASP already has these |
| `src/lib/auth-utils.ts`, `permissions.ts`, `dev-login.ts` | DISCARD | ASP has real better-auth |
| `src/db/schema/core.ts` | DISCARD | ASP has these tables |

Roughly half the starter goes to the trash at merge time (ASP already has the
shared half). The module half moves wholesale.
