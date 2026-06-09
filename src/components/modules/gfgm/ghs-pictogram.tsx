"use client";

import type { GhsPiktogramm } from "@/db/schema";
import { cn } from "@/lib/core/utils";

/**
 * Schematic GHS pictograms — red rotated-square frame with monochrome symbol.
 * Not the official artwork (which is licensed); good enough for prototype UI.
 * Swap for official SVGs (e.g. UNECE downloads) before any production use.
 */

const LABEL: Record<GhsPiktogramm, string> = {
  GHS01: "Explodierend",
  GHS02: "Entzündbar",
  GHS03: "Brandfördernd",
  GHS04: "Gas unter Druck",
  GHS05: "Ätzend",
  GHS06: "Giftig",
  GHS07: "Reizend / gesundheitsschädlich",
  GHS08: "Gesundheitsgefahr",
  GHS09: "Umweltgefährlich",
};

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 100 100"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <g transform="rotate(45 50 50)">
        <rect
          x="12"
          y="12"
          width="76"
          height="76"
          fill="white"
          stroke="#d32f2f"
          strokeWidth="6"
          rx="3"
        />
      </g>
      <g
        transform="translate(50 50)"
        stroke="black"
        strokeWidth="2.4"
        fill="black"
      >
        {children}
      </g>
    </svg>
  );
}

function Symbol({ code }: { code: GhsPiktogramm }) {
  switch (code) {
    case "GHS01":
      // explosion: spiky burst
      return (
        <g fill="black" stroke="black" strokeWidth="1">
          <polygon points="0,-22 5,-8 18,-12 8,-2 22,4 6,4 12,18 0,8 -10,18 -6,4 -20,4 -8,-2 -16,-12 -4,-8" />
        </g>
      );
    case "GHS02":
      // flame
      return (
        <g fill="black">
          <path d="M0,-22 C-8,-12 -12,-4 -8,4 C-4,12 4,14 8,8 C10,4 8,-2 4,-6 C8,-2 12,4 10,12 C8,18 0,22 -6,20 C-14,16 -16,4 -12,-6 C-8,-14 -2,-20 0,-22 Z" />
        </g>
      );
    case "GHS03":
      // flame over circle (oxidizer)
      return (
        <g fill="black">
          <circle cx="0" cy="8" r="14" stroke="black" strokeWidth="3" fill="none" />
          <path d="M-2,-18 C-8,-8 -10,-2 -6,4 C-2,8 4,8 6,2 C8,-2 6,-8 2,-12 C6,-8 10,-2 8,4 C6,10 0,12 -4,10 C-12,6 -12,-4 -8,-12 C-4,-18 -2,-18 -2,-18 Z" />
        </g>
      );
    case "GHS04":
      // gas cylinder
      return (
        <g fill="black">
          <rect x="-10" y="-18" width="20" height="36" rx="4" />
          <rect x="-3" y="-22" width="6" height="6" />
        </g>
      );
    case "GHS05":
      // corrosion: two test tubes pouring on plate / hand
      return (
        <g fill="black" stroke="black" strokeWidth="2">
          <path d="M-22,-18 L-10,-18 L-14,-2 L-18,-2 Z" fill="black" />
          <path d="M10,-18 L22,-18 L18,-2 L14,-2 Z" fill="black" />
          <line x1="-16" y1="2" x2="-12" y2="14" />
          <line x1="16" y1="2" x2="12" y2="14" />
          <rect x="-22" y="16" width="44" height="3" />
          <path d="M-22,19 L-18,12 L-14,19 Z" fill="black" />
        </g>
      );
    case "GHS06":
      // skull and crossbones — minimalist
      return (
        <g fill="black">
          <circle cx="0" cy="-4" r="12" />
          <circle cx="-4" cy="-5" r="2" fill="white" />
          <circle cx="4" cy="-5" r="2" fill="white" />
          <rect x="-6" y="6" width="12" height="3" fill="white" />
          <line x1="-16" y1="14" x2="16" y2="22" stroke="black" strokeWidth="3" />
          <line x1="16" y1="14" x2="-16" y2="22" stroke="black" strokeWidth="3" />
        </g>
      );
    case "GHS07":
      // exclamation mark
      return (
        <g fill="black">
          <path d="M-4,-20 L4,-20 L2,8 L-2,8 Z" />
          <circle cx="0" cy="16" r="3.5" />
        </g>
      );
    case "GHS08":
      // health hazard — silhouette with star
      return (
        <g fill="black">
          <circle cx="0" cy="-12" r="6" />
          <rect x="-8" y="-6" width="16" height="22" rx="3" />
          <polygon
            points="0,-2 3,4 9,4 4,8 6,14 0,10 -6,14 -4,8 -9,4 -3,4"
            fill="white"
          />
        </g>
      );
    case "GHS09":
      // environment — fish + dead tree
      return (
        <g fill="black">
          <path d="M-20,4 C-16,-4 -8,-4 -2,2 L2,-2 L2,6 L-2,2 C-8,8 -16,8 -20,4 Z" />
          <circle cx="-12" cy="2" r="1" fill="white" />
          <line x1="10" y1="-12" x2="10" y2="14" stroke="black" strokeWidth="2.5" />
          <line x1="10" y1="-6" x2="16" y2="-12" stroke="black" strokeWidth="2.5" />
          <line x1="10" y1="-2" x2="4" y2="-8" stroke="black" strokeWidth="2.5" />
        </g>
      );
    default:
      return null;
  }
}

export function GhsPictogram({
  code,
  size = 28,
  className,
}: {
  code: GhsPiktogramm;
  size?: number;
  className?: string;
}) {
  return (
    <span
      title={LABEL[code]}
      className={cn("inline-block align-middle", className)}
      style={{ width: size, height: size }}
    >
      <Frame>
        <Symbol code={code} />
      </Frame>
    </span>
  );
}

export function GhsPictogramList({
  codes,
  size = 24,
}: {
  codes: GhsPiktogramm[];
  size?: number;
}) {
  if (codes.length === 0) {
    return <span className="text-muted-foreground">—</span>;
  }
  return (
    <span className="inline-flex items-center gap-1">
      {codes.map((c) => (
        <GhsPictogram key={c} code={c} size={size} />
      ))}
    </span>
  );
}

export function pictogramLabel(code: GhsPiktogramm): string {
  return LABEL[code];
}
