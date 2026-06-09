import { z } from "zod";

import {
  GHS_PIKTOGRAMME,
  MENGENBEREICH_VALUES,
  SIGNALWORT_VALUES,
} from "@/db/schema";

const ghsZ = z.enum(GHS_PIKTOGRAMME);
const mengenbereichZ = z.enum(MENGENBEREICH_VALUES);
const signalwortZ = z.enum(SIGNALWORT_VALUES);

const isoDateZ = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Erwartet yyyy-mm-dd");

// H- and P-Sätze: codes like "H225", "EUH210", "P210", "P301+P310"
const hSatzZ = z
  .string()
  .min(2)
  .max(32)
  .regex(/^(EU)?H\d{3,4}[A-Za-z]?$/i, "Ungültiger H-Satz-Code");

const pSatzZ = z
  .string()
  .min(2)
  .max(32)
  .regex(/^P\d{3}(\+P\d{3})*[A-Za-z]?$/i, "Ungültiger P-Satz-Code");

// ---------- Gefahrstoff (per-tenant inventory) ----------

export const GefahrstoffInputSchema = z.object({
  stammId: z.string().min(1, "Stoff aus Katalog wählen"),
  handelsname: z.string().max(200).nullish().transform((v) => v ?? null),
  hersteller: z.string().max(200).nullish().transform((v) => v ?? null),
  lagerort: z.string().max(200).nullish().transform((v) => v ?? null),
  mengenbereich: mengenbereichZ,
  currentSdbId: z.string().min(1).nullish().transform((v) => v ?? null),
  sdbStand: isoDateZ.nullish().transform((v) => v ?? null),
  notizen: z.string().max(2000).nullish().transform((v) => v ?? null),
  arbeitsbereichIds: z.array(z.string().min(1)).default([]),
});
export type GefahrstoffInputDto = z.infer<typeof GefahrstoffInputSchema>;

// ---------- Stamm (catalog) ----------

export const GefahrstoffStammInputSchema = z.object({
  bezeichnung: z.string().min(1).max(200),
  casNummer: z
    .string()
    .max(32)
    .regex(/^\d{2,7}-\d{2}-\d$/, "Format z. B. 67-64-1")
    .nullish()
    .transform((v) => v ?? null),
  egNummer: z.string().max(32).nullish().transform((v) => v ?? null),
  piktogramme: z.array(ghsZ).default([]),
  hSaetze: z.array(hSatzZ).default([]),
  pSaetze: z.array(pSatzZ).default([]),
  signalwort: signalwortZ.nullish().transform((v) => v ?? null),
  gefahrenklassen: z.string().max(400).nullish().transform((v) => v ?? null),
});
export type GefahrstoffStammInputDto = z.infer<typeof GefahrstoffStammInputSchema>;

// ---------- Arbeitsbereich ----------

export const ArbeitsbereichInputSchema = z.object({
  name: z.string().min(1).max(200),
  standortId: z.string().min(1).nullish().transform((v) => v ?? null),
  abteilungId: z.string().min(1).nullish().transform((v) => v ?? null),
});

// ---------- Standort / Abteilung ----------

export const NamedEntityInputSchema = z.object({
  name: z.string().min(1).max(200),
});
