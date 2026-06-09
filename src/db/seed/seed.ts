import "dotenv/config";

import { seedCore } from "./core";
import { seedDocman } from "./modules/docman/seed";
import { seedGfgm } from "./modules/gfgm/seed";

export async function seedAll() {
  console.log("🌱 Seeding…");
  const { orgIdBySlug } = await seedCore();
  await seedGfgm(orgIdBySlug);
  await seedDocman(orgIdBySlug);
  console.log("✅ done.");
}

const isDirectInvocation =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv[1]?.endsWith("seed.ts");

if (isDirectInvocation) {
  seedAll()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Seed failed:", err);
      process.exit(1);
    });
}
