import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

/**
 * Two projects:
 *   - unit:        no DB, fast, always runs.
 *   - integration: needs DATABASE_URL + a migrated, seeded `support` schema.
 *
 * Scripts:
 *   pnpm test               → unit only (default safe path)
 *   pnpm test:integration   → integration only
 *   pnpm test:all           → both
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": resolve(__dirname, "./src"),
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "node",
          include: [
            "src/lib/__tests__/permissions.test.ts",
          ],
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          environment: "node",
          include: [
            "src/lib/__tests__/messaging-service.test.ts",
            "src/lib/__tests__/ticket-service.test.ts",
          ],
          // Integration tests share a single DB connection; running in
          // parallel inside the same DB would risk transaction conflicts.
          fileParallelism: false,
          // Auto-seed if seed users are missing. Idempotent and fast —
          // skipped in the common case where the DB is already seeded.
          globalSetup: ["./src/test/global-setup.ts"],
        },
      },
    ],
  },
});
