/**
 * GHS hazard pictograms — standardised by UN Globally Harmonized System
 * (GHS Rev. 9, 2021) and adopted in the EU as CLP regulation pictograms.
 *
 * Renders the official Wikimedia Commons SVGs from public/ghs/<code>.svg.
 * Run `bash scripts/fetch-ghs-svgs.sh` once to populate that directory.
 * The Wikimedia files are public domain (PD-ineligible).
 *
 * If the SVG file is missing the browser shows a broken-image icon — visible
 * during development, never silently degrades.
 */
import { cn } from "@/lib/utils";

export const GHS_CODES = [
  "GHS01", "GHS02", "GHS03", "GHS04", "GHS05",
  "GHS06", "GHS07", "GHS08", "GHS09",
] as const;
export type GhsPiktogramm = (typeof GHS_CODES)[number];

export const GHS_LABELS: Record<GhsPiktogramm, string> = {
  GHS01: "Explodierende Bombe",
  GHS02: "Flamme",
  GHS03: "Flamme über Kreis",
  GHS04: "Gasflasche",
  GHS05: "Ätzwirkung",
  GHS06: "Totenkopf mit gekreuzten Knochen",
  GHS07: "Ausrufezeichen",
  GHS08: "Gesundheitsgefahr",
  GHS09: "Umwelt",
};

export function pictogramLabel(code: GhsPiktogramm): string {
  return GHS_LABELS[code];
}

type Props = {
  code: GhsPiktogramm;
  size?: number;
  className?: string;
};

export function GhsPictogram({ code, size = 32, className }: Props) {
  return (
    <img
      src={`/ghs/${code}.svg`}
      alt={GHS_LABELS[code]}
      title={GHS_LABELS[code]}
      width={size}
      height={size}
      // Eager-load — pictograms appear inline in lists and forms; lazy-loading
      // makes them pop in late which looks broken.
      loading="eager"
      decoding="async"
      className={cn("inline-block flex-shrink-0 select-none", className)}
      style={{ width: size, height: size }}
      draggable={false}
    />
  );
}

type ListProps = {
  codes: readonly GhsPiktogramm[];
  size?: number;
  className?: string;
};

export function GhsPictogramList({ codes, size = 28, className }: ListProps) {
  if (!codes || codes.length === 0) return null;
  return (
    <div className={cn("flex flex-wrap items-center gap-1", className)}>
      {codes.map((c) => (
        <GhsPictogram key={c} code={c} size={size} />
      ))}
    </div>
  );
}
