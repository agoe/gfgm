/**
 * UI label maps. Kept in module-lib (server-importable) so route handlers
 * and components agree on display strings.
 */
import type { Mengenbereich } from "@/db/schema";

export const MENGENBEREICH_LABELS: Record<Mengenbereich, string> = {
  lt_1: "< 1 l/kg",
  "1_to_10": "1–10 l/kg",
  gt_10: "> 10 l/kg",
};

export const SIGNALWORT_OPTIONS = [
  { value: "Gefahr", label: "Gefahr" },
  { value: "Achtung", label: "Achtung" },
] as const;
