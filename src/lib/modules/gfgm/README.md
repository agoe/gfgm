# GFGM module — lib

Module-specific services, permissions, helpers.

## Allowed imports
- `@/lib/core/*` — shared utilities
- `@/lib/auth-utils`, `@/lib/permissions`, `@/lib/dev-login`
- `@/db`, `@/db/schema/core`, `@/db/schema/modules/gfgm/*`

## Forbidden (enforced by ESLint)
- Any `@/lib/modules/<other>/*`, `@/db/schema/modules/<other>/*`,
  `@/components/modules/<other>/*`.
