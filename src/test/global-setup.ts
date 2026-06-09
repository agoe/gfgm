import "dotenv/config";
import { inArray } from "drizzle-orm";

import { db } from "@/db";
import { user } from "@/db/schema";
import { seedAll } from "@/db/seed/seed";

const SEED_EMAILS = [
  "sandra@platform.local",
  "sebastian@platform.local",
  "olaf@acme.local",
  "klara@acme.local",
  "max@acme.local",
  "mia@acme.local",
  "otto@beta.local",
  "konrad@beta.local",
  "marvin@beta.local",
  "maja@beta.local",
];

export async function setup() {
  const rows = await db
    .select({ email: user.email })
    .from(user)
    .where(inArray(user.email, SEED_EMAILS));

  const present = new Set(rows.map((r) => r.email));
  const missing = SEED_EMAILS.filter((e) => !present.has(e));

  if (missing.length === 0) {
    console.log(`[global-setup] seed users present — skipping reseed`);
    return;
  }

  console.log(
    `[global-setup] ${missing.length}/${SEED_EMAILS.length} seed user(s) missing — running seed`,
  );
  await seedAll();
}
