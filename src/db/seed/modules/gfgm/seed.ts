/**
 * GFGM seed.
 *  - Inserts the 25-stoff demo catalog into the GLOBAL gefahrstoff_stamm.
 *  - Per org (acme, beta): seeds Standorte + Abteilungen + Arbeitsbereiche,
 *    then a subset of Gefahrstoffe (referencing stamm by CAS-Nummer).
 *
 * Idempotent: deletes existing rows for the touched orgs before re-inserting,
 * and replaces the stamm catalog wholesale (safe because no real production
 * data lives in a seed-run DB).
 */
import { inArray } from "drizzle-orm";

import { db } from "@/db";
import {
  abteilung,
  arbeitsbereich,
  gefahrstoff,
  gefahrstoffArbeitsbereich,
  gefahrstoffStamm,
  standort,
  user,
  type GhsPiktogramm,
  type Mengenbereich,
  type Signalwort,
} from "@/db/schema";

import type { SeedOrgSlug } from "../../core-users";

function newId(): string {
  const chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  let out = "";
  for (let i = 0; i < 16; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

type StammSeed = {
  bezeichnung: string;
  casNummer: string | null;
  piktogramme: GhsPiktogramm[];
  signalwort: Signalwort;
  hSaetze: string[];
  gefahrenklassen: string;
};

// 25 stoffe per the .md spec.
const STAMM_SEEDS: StammSeed[] = [
  { bezeichnung: "Aceton", casNummer: "67-64-1", piktogramme: ["GHS02", "GHS07"], signalwort: "Gefahr", hSaetze: ["H225", "H319", "H336"], gefahrenklassen: "Flam. Liq. 2; Eye Irrit. 2; STOT SE 3" },
  { bezeichnung: "Isopropanol", casNummer: "67-63-0", piktogramme: ["GHS02", "GHS07"], signalwort: "Gefahr", hSaetze: ["H225", "H319", "H336"], gefahrenklassen: "Flam. Liq. 2" },
  { bezeichnung: "Ethanol", casNummer: "64-17-5", piktogramme: ["GHS02"], signalwort: "Gefahr", hSaetze: ["H225"], gefahrenklassen: "Flam. Liq. 2" },
  { bezeichnung: "Methanol", casNummer: "67-56-1", piktogramme: ["GHS02", "GHS06", "GHS08"], signalwort: "Gefahr", hSaetze: ["H225", "H301", "H311", "H331", "H370"], gefahrenklassen: "Flam. Liq. 2; Acute Tox. 3" },
  { bezeichnung: "Natronlauge 30 %", casNummer: "1310-73-2", piktogramme: ["GHS05"], signalwort: "Gefahr", hSaetze: ["H290", "H314"], gefahrenklassen: "Skin Corr. 1A" },
  { bezeichnung: "Salzsäure 30 %", casNummer: "7647-01-0", piktogramme: ["GHS05", "GHS07"], signalwort: "Gefahr", hSaetze: ["H290", "H314", "H335"], gefahrenklassen: "Skin Corr. 1B" },
  { bezeichnung: "Schwefelsäure", casNummer: "7664-93-9", piktogramme: ["GHS05"], signalwort: "Gefahr", hSaetze: ["H314"], gefahrenklassen: "Skin Corr. 1A" },
  { bezeichnung: "Salpetersäure", casNummer: "7697-37-2", piktogramme: ["GHS03", "GHS05"], signalwort: "Gefahr", hSaetze: ["H272", "H314"], gefahrenklassen: "Ox. Liq. 3" },
  { bezeichnung: "Wasserstoffperoxid 35 %", casNummer: "7722-84-1", piktogramme: ["GHS03", "GHS05", "GHS07"], signalwort: "Gefahr", hSaetze: ["H271", "H302", "H314"], gefahrenklassen: "Ox. Liq. 1" },
  { bezeichnung: "Ammoniaklösung", casNummer: "1336-21-6", piktogramme: ["GHS05", "GHS09"], signalwort: "Gefahr", hSaetze: ["H314", "H400"], gefahrenklassen: "Skin Corr. 1B" },
  { bezeichnung: "Toluol", casNummer: "108-88-3", piktogramme: ["GHS02", "GHS07", "GHS08"], signalwort: "Gefahr", hSaetze: ["H225", "H315", "H361d", "H373"], gefahrenklassen: "Flam. Liq. 2" },
  { bezeichnung: "Xylol", casNummer: "1330-20-7", piktogramme: ["GHS02", "GHS07"], signalwort: "Gefahr", hSaetze: ["H226", "H312", "H332"], gefahrenklassen: "Flam. Liq. 3" },
  { bezeichnung: "Bremsenreiniger", casNummer: null, piktogramme: ["GHS02", "GHS07"], signalwort: "Gefahr", hSaetze: ["H222", "H229", "H315"], gefahrenklassen: "Aerosol 1" },
  { bezeichnung: "Kontaktspray", casNummer: null, piktogramme: ["GHS02"], signalwort: "Gefahr", hSaetze: ["H222", "H229"], gefahrenklassen: "Aerosol 1" },
  { bezeichnung: "Hydrauliköl", casNummer: null, piktogramme: ["GHS08"], signalwort: "Achtung", hSaetze: ["H304"], gefahrenklassen: "Asp. Tox. 1" },
  { bezeichnung: "Motoröl", casNummer: null, piktogramme: ["GHS08"], signalwort: "Achtung", hSaetze: ["H304"], gefahrenklassen: "Asp. Tox. 1" },
  { bezeichnung: "Argon", casNummer: "7440-37-1", piktogramme: ["GHS04"], signalwort: "Achtung", hSaetze: ["H280"], gefahrenklassen: "Press. Gas" },
  { bezeichnung: "Stickstoff", casNummer: "7727-37-9", piktogramme: ["GHS04"], signalwort: "Achtung", hSaetze: ["H280"], gefahrenklassen: "Press. Gas" },
  { bezeichnung: "Kohlendioxid", casNummer: "124-38-9", piktogramme: ["GHS04"], signalwort: "Achtung", hSaetze: ["H280"], gefahrenklassen: "Press. Gas" },
  { bezeichnung: "Epoxidharz", casNummer: null, piktogramme: ["GHS07", "GHS09"], signalwort: "Achtung", hSaetze: ["H315", "H317", "H411"], gefahrenklassen: "Skin Sens. 1" },
  { bezeichnung: "Sekundenkleber", casNummer: "7085-85-0", piktogramme: ["GHS07"], signalwort: "Achtung", hSaetze: ["H315", "H319", "H335"], gefahrenklassen: "Eye Irrit. 2" },
  { bezeichnung: "Dieselkraftstoff", casNummer: "68334-30-5", piktogramme: ["GHS07", "GHS08", "GHS09"], signalwort: "Gefahr", hSaetze: ["H304", "H315", "H351", "H411"], gefahrenklassen: "Carc. 2" },
  { bezeichnung: "Benzin", casNummer: "86290-81-5", piktogramme: ["GHS02", "GHS07", "GHS08", "GHS09"], signalwort: "Gefahr", hSaetze: ["H224", "H304", "H315"], gefahrenklassen: "Flam. Liq. 1" },
  { bezeichnung: "Zitronensäure", casNummer: "77-92-9", piktogramme: ["GHS07"], signalwort: "Achtung", hSaetze: ["H319"], gefahrenklassen: "Eye Irrit. 2" },
  { bezeichnung: "Essigsäure 60 %", casNummer: "64-19-7", piktogramme: ["GHS02", "GHS05"], signalwort: "Gefahr", hSaetze: ["H226", "H314"], gefahrenklassen: "Flam. Liq. 3" },
];

const ACME_STANDORTE = ["Werk Nord", "Werk Süd"];
const ACME_ABTEILUNGEN = ["Forschung", "Logistik", "Instandhaltung", "Fertigung"];
const ACME_ARBEITSBEREICHE: Array<{ name: string; standort: string; abteilung: string }> = [
  { name: "Labor 1", standort: "Werk Nord", abteilung: "Forschung" },
  { name: "Lager A", standort: "Werk Nord", abteilung: "Logistik" },
  { name: "Werkstatt", standort: "Werk Süd", abteilung: "Instandhaltung" },
  { name: "Fuhrpark", standort: "Werk Süd", abteilung: "Logistik" },
  { name: "Schweißerei", standort: "Werk Süd", abteilung: "Fertigung" },
];

const BETA_STANDORTE = ["Hauptwerk"];
const BETA_ABTEILUNGEN = ["Fertigung", "Reinigung", "Montage"];
const BETA_ARBEITSBEREICHE: Array<{ name: string; standort: string; abteilung: string }> = [
  { name: "Produktion Halle 2", standort: "Hauptwerk", abteilung: "Fertigung" },
  { name: "Reinigungsraum", standort: "Hauptwerk", abteilung: "Reinigung" },
  { name: "Montagebereich", standort: "Hauptwerk", abteilung: "Montage" },
];

type GefahrstoffSeedRef = {
  stoffBezeichnung: string;
  mengenbereich: Mengenbereich;
  lagerort?: string;
  hersteller?: string;
  arbeitsbereiche: string[]; // arbeitsbereich names from this org
};

const ACME_GEFAHRSTOFFE: GefahrstoffSeedRef[] = [
  { stoffBezeichnung: "Aceton", mengenbereich: "1_to_10", lagerort: "Lösungsmittelschrank L1", arbeitsbereiche: ["Labor 1", "Werkstatt"] },
  { stoffBezeichnung: "Isopropanol", mengenbereich: "gt_10", lagerort: "Lager A · Regal 3", arbeitsbereiche: ["Lager A", "Werkstatt"] },
  { stoffBezeichnung: "Ethanol", mengenbereich: "gt_10", lagerort: "Labor 1 · Schrank C", arbeitsbereiche: ["Labor 1"] },
  { stoffBezeichnung: "Methanol", mengenbereich: "lt_1", arbeitsbereiche: ["Labor 1"] },
  { stoffBezeichnung: "Natronlauge 30 %", mengenbereich: "1_to_10", arbeitsbereiche: ["Labor 1"] },
  { stoffBezeichnung: "Bremsenreiniger", mengenbereich: "gt_10", hersteller: "Liqui Moly", arbeitsbereiche: ["Werkstatt"] },
  { stoffBezeichnung: "Kontaktspray", mengenbereich: "1_to_10", hersteller: "WD-40", arbeitsbereiche: ["Werkstatt"] },
  { stoffBezeichnung: "Motoröl", mengenbereich: "gt_10", hersteller: "Castrol", arbeitsbereiche: ["Werkstatt", "Fuhrpark"] },
  { stoffBezeichnung: "Dieselkraftstoff", mengenbereich: "gt_10", arbeitsbereiche: ["Fuhrpark"] },
  { stoffBezeichnung: "Argon", mengenbereich: "gt_10", arbeitsbereiche: ["Schweißerei"] },
];

const BETA_GEFAHRSTOFFE: GefahrstoffSeedRef[] = [
  { stoffBezeichnung: "Aceton", mengenbereich: "1_to_10", arbeitsbereiche: ["Produktion Halle 2"] },
  { stoffBezeichnung: "Natronlauge 30 %", mengenbereich: "1_to_10", arbeitsbereiche: ["Reinigungsraum"] },
  { stoffBezeichnung: "Ammoniaklösung", mengenbereich: "1_to_10", arbeitsbereiche: ["Reinigungsraum"] },
  { stoffBezeichnung: "Zitronensäure", mengenbereich: "1_to_10", arbeitsbereiche: ["Reinigungsraum"] },
  { stoffBezeichnung: "Epoxidharz", mengenbereich: "1_to_10", hersteller: "UHU", arbeitsbereiche: ["Montagebereich"] },
  { stoffBezeichnung: "Sekundenkleber", mengenbereich: "lt_1", hersteller: "Loctite", arbeitsbereiche: ["Montagebereich"] },
  { stoffBezeichnung: "Toluol", mengenbereich: "1_to_10", arbeitsbereiche: ["Produktion Halle 2"] },
  { stoffBezeichnung: "Hydrauliköl", mengenbereich: "gt_10", arbeitsbereiche: ["Produktion Halle 2"] },
  { stoffBezeichnung: "Stickstoff", mengenbereich: "gt_10", arbeitsbereiche: ["Produktion Halle 2"] },
];

export async function seedGfgm(
  orgIdBySlug: Record<SeedOrgSlug, string>,
): Promise<void> {
  const [anyUser] = await db.select({ id: user.id }).from(user).limit(1);
  if (!anyUser) {
    console.log("  GFGM seed skipped (no users yet)");
    return;
  }

  const targetOrgs = ["acme", "beta"] as const;
  const orgIds = targetOrgs.map((s) => orgIdBySlug[s]);

  // Wipe per-org inventory before re-seeding (cascades to gef-arb joins).
  await db.delete(gefahrstoff).where(inArray(gefahrstoff.organizationId, orgIds));
  await db.delete(arbeitsbereich).where(inArray(arbeitsbereich.organizationId, orgIds));
  await db.delete(abteilung).where(inArray(abteilung.organizationId, orgIds));
  await db.delete(standort).where(inArray(standort.organizationId, orgIds));
  // Wipe and recreate the global catalog as well.
  await db.delete(gefahrstoffStamm);

  // 1) Stamm catalog (global).
  const stammIdByBezeichnung = new Map<string, string>();
  for (const s of STAMM_SEEDS) {
    const id = newId();
    await db.insert(gefahrstoffStamm).values({
      id,
      bezeichnung: s.bezeichnung,
      casNummer: s.casNummer,
      piktogramme: s.piktogramme,
      hSaetze: s.hSaetze,
      signalwort: s.signalwort,
      gefahrenklassen: s.gefahrenklassen,
    });
    stammIdByBezeichnung.set(s.bezeichnung, id);
  }

  // 2) Per-org master data + inventory.
  for (const slug of targetOrgs) {
    const orgId = orgIdBySlug[slug];
    const standorte = slug === "acme" ? ACME_STANDORTE : BETA_STANDORTE;
    const abteilungen = slug === "acme" ? ACME_ABTEILUNGEN : BETA_ABTEILUNGEN;
    const bereiche = slug === "acme" ? ACME_ARBEITSBEREICHE : BETA_ARBEITSBEREICHE;
    const stoffe = slug === "acme" ? ACME_GEFAHRSTOFFE : BETA_GEFAHRSTOFFE;

    const standortIdByName = new Map<string, string>();
    for (const name of standorte) {
      const id = newId();
      await db.insert(standort).values({ id, organizationId: orgId, name });
      standortIdByName.set(name, id);
    }

    const abteilungIdByName = new Map<string, string>();
    for (const name of abteilungen) {
      const id = newId();
      await db.insert(abteilung).values({ id, organizationId: orgId, name });
      abteilungIdByName.set(name, id);
    }

    const arbeitsbereichIdByName = new Map<string, string>();
    for (const b of bereiche) {
      const id = newId();
      await db.insert(arbeitsbereich).values({
        id,
        organizationId: orgId,
        name: b.name,
        standortId: standortIdByName.get(b.standort) ?? null,
        abteilungId: abteilungIdByName.get(b.abteilung) ?? null,
      });
      arbeitsbereichIdByName.set(b.name, id);
    }

    for (const ref of stoffe) {
      const stammId = stammIdByBezeichnung.get(ref.stoffBezeichnung);
      if (!stammId) continue;
      const id = newId();
      await db.insert(gefahrstoff).values({
        id,
        organizationId: orgId,
        stammId,
        mengenbereich: ref.mengenbereich,
        lagerort: ref.lagerort ?? null,
        hersteller: ref.hersteller ?? null,
        createdBy: anyUser.id,
      });
      const linkIds = ref.arbeitsbereiche
        .map((n) => arbeitsbereichIdByName.get(n))
        .filter((v): v is string => Boolean(v));
      if (linkIds.length > 0) {
        await db.insert(gefahrstoffArbeitsbereich).values(
          linkIds.map((arbId) => ({ gefahrstoffId: id, arbeitsbereichId: arbId })),
        );
      }
    }
  }

  console.log(
    `  GFGM: ${STAMM_SEEDS.length} Katalogeinträge, ` +
      `${ACME_GEFAHRSTOFFE.length + BETA_GEFAHRSTOFFE.length} Gefahrstoff-Inventareinträge`,
  );
}
