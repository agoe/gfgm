import { formatDistanceToNowStrict } from "date-fns";
import { de } from "date-fns/locale";

/**
 * "vor 5 Min." / "vor 1 Std." / "vor 3 Tage(n)" — uses date-fns/locale/de.
 *
 * Strict variant so we get integer-only values (no "fast 5 Min."), which
 * keeps timestamps stable across re-renders.
 */
export function relativeDe(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return `vor ${formatDistanceToNowStrict(d, { locale: de })}`;
}

/**
 * Absolute timestamp for tooltips: "17. Mai 2026, 14:32".
 */
export function absoluteDe(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return d.toLocaleString("de-DE", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
