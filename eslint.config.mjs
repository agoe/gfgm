import nextConfig from "eslint-config-next";
import boundaries from "eslint-plugin-boundaries";

export default [
  ...nextConfig,
  {
    ignores: [
      ".next/",
      "node_modules/",
      "drizzle/",
      "dist/",
      "next-env.d.ts",
    ],
  },
  // Seed orchestrator is the ONE shared-knows-about-modules exception.
  {
    files: ["src/db/seed/seed.ts"],
    rules: { "boundaries/element-types": "off" },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { boundaries },
    settings: {
      "boundaries/elements": [
        {
          type: "shared",
          pattern: [
            "src/lib/core/*",
            "src/lib/auth-utils.ts",
            "src/lib/permissions.ts",
            "src/lib/dev-login.ts",
            "src/lib/utils.ts",
            "src/components/ui/*",
            "src/components/core/*",
            "src/components/theme-provider.tsx",
            "src/db/schema/core.ts",
            "src/db/schema/index.ts",
            "src/db/seed/core.ts",
            "src/db/seed/core-users.ts",
            "src/db/index.ts",
            "src/db/migrate.ts",
            "src/hooks/*",
            "src/test/*",
            "src/types/*",
          ],
          mode: "file",
        },
        {
          type: "module",
          pattern: [
            "src/lib/modules/*/**",
            "src/components/modules/*/**",
            "src/db/schema/modules/*/**",
            "src/db/seed/modules/*/**",
          ],
          mode: "file",
          capture: ["moduleName"],
        },
        {
          type: "app-shared",
          pattern: [
            "src/app/layout.tsx",
            "src/app/page.tsx",
            "src/app/(auth)/**",
            "src/app/(shared)/**",
            "src/app/api/auth/**",
            "src/app/api/organizations/**",
            "src/app/api/users/**",
          ],
          mode: "file",
        },
        {
          type: "app-module",
          pattern: [
            "src/app/(modules)/*/**",
            "src/app/api/modules/*/**",
          ],
          mode: "file",
          capture: ["moduleName"],
        },
      ],
    },
    rules: {
      "boundaries/element-types": [
        "error",
        {
          default: "disallow",
          rules: [
            { from: "shared", allow: ["shared"] },
            {
              from: "module",
              allow: [
                "shared",
                ["module", { moduleName: "${from.moduleName}" }],
              ],
            },
            { from: "app-shared", allow: ["shared", "app-shared"] },
            {
              from: "app-module",
              allow: [
                "shared",
                ["module", { moduleName: "${from.moduleName}" }],
                ["app-module", { moduleName: "${from.moduleName}" }],
              ],
            },
          ],
        },
      ],
    },
  },
];
