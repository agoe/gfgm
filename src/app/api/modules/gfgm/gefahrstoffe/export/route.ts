import { type NextRequest } from "next/server";

import { requirePermission } from "@/lib/auth-utils";
import { listGefahrstoffe } from "@/lib/modules/gfgm/gefahrstoff-service";

export const runtime = "nodejs";

const MENGENBEREICH_LABELS: Record<string, string> = {
  lt_1: "< 1 l/kg",
  "1_to_10": "1–10 l/kg",
  gt_10: "> 10 l/kg",
};

function csvEscape(v: string | null | undefined): string {
  if (v === null || v === undefined) return "";
  const s = String(v);
  if (/[",;\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export async function GET(req: NextRequest) {
  const { org, error } = await requirePermission(req, "gefahrstoff", "read");
  if (error) return error;

  const rows = await listGefahrstoffe(org.id);

  const header = [
    "Bezeichnung",
    "Handelsname",
    "Hersteller",
    "CAS-Nr.",
    "EG-Nr.",
    "Signalwort",
    "Piktogramme",
    "H-Sätze",
    "P-Sätze",
    "Gefahrenklassen",
    "Mengenbereich",
    "Lagerort",
    "Arbeitsbereiche",
    "SDB-Stand",
    "SDB-ID",
    "Notizen",
  ];

  const lines = [header.map(csvEscape).join(";")];
  for (const r of rows) {
    lines.push(
      [
        r.stamm.bezeichnung,
        r.handelsname,
        r.hersteller,
        r.stamm.casNummer,
        r.stamm.egNummer,
        r.stamm.signalwort,
        r.stamm.piktogramme.join(", "),
        r.stamm.hSaetze.join(", "),
        r.stamm.pSaetze.join(", "),
        r.stamm.gefahrenklassen,
        MENGENBEREICH_LABELS[r.mengenbereich] ?? r.mengenbereich,
        r.lagerort,
        r.arbeitsbereiche.map((a) => a.name).join(", "),
        r.sdbStand,
        r.currentSdbId,
        r.notizen,
      ]
        .map(csvEscape)
        .join(";"),
    );
  }

  const body = "\uFEFF" + lines.join("\r\n") + "\r\n";
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="gefahrstoffverzeichnis_${org.slug}.csv"`,
      "Cache-Control": "private, max-age=0, no-store",
    },
  });
}
