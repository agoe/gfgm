import * as fs from "node:fs/promises";
import * as path from "node:path";

import { Breadcrumb } from "@/components/ui/breadcrumb";
import { renderMarkdown } from "@/lib/core/markdown";

/**
 * Force-static: HILFE.md is checked into the repo, not user-generated.
 * Rendering it at build time means no per-request file I/O and means the
 * help page survives even when Postgres is down.
 */
export const dynamic = "force-static";

export default async function HelpPage() {
  // HILFE.md lives at repo root (matches ASP convention). In production
  // Next.js sets process.cwd() to the app root; in dev it's the project
  // root — same path either way.
  let content: string;
  try {
    const filePath = path.join(process.cwd(), "HILFE.md");
    content = await fs.readFile(filePath, "utf-8");
  } catch {
    content =
      "# Hilfe\n\nDie Hilfeseite konnte nicht geladen werden. Eventuell ist `HILFE.md` nicht im Image enthalten.";
  }

  const html = renderMarkdown(content);

  return (
    <main className="mx-auto max-w-3xl space-y-4 p-6">
      <Breadcrumb items={[{ label: "Hilfe" }]} />
      <article
        className="prose-help"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </main>
  );
}
