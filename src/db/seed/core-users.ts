import type { OrgRoleWire, PlatformRole } from "@/db/schema";

export const SEED_ORGS = [
  { slug: "support-platform", name: "Support Platform (Helper-Org)" },
  { slug: "acme", name: "Acme GmbH" },
  { slug: "beta", name: "Beta Werke AG" },
] as const;

export type SeedOrgSlug = (typeof SEED_ORGS)[number]["slug"];

export type SeedUser = {
  local: string;
  domain: string;
  name: string;
  platformRole: PlatformRole | null;
  heimatOrg: SeedOrgSlug;
  memberships: ReadonlyArray<readonly [SeedOrgSlug, OrgRoleWire]>;
};

export const SEED_USERS: ReadonlyArray<SeedUser> = [
  { local: "sandra", domain: "platform.local", name: "Sandra Süßlich",
    platformRole: "admin", heimatOrg: "support-platform",
    memberships: [["support-platform", "owner"]] },
  { local: "sebastian", domain: "platform.local", name: "Sebastian Steiner",
    platformRole: "support", heimatOrg: "support-platform",
    memberships: [["support-platform", "owner"], ["acme", "koordinator"], ["beta", "koordinator"]] },
  { local: "olaf", domain: "acme.local", name: "Olaf Ohler",
    platformRole: null, heimatOrg: "acme",
    memberships: [["acme", "owner"]] },
  { local: "klara", domain: "acme.local", name: "Klara Kowalski",
    platformRole: null, heimatOrg: "acme",
    memberships: [["acme", "koordinator"]] },
  { local: "max", domain: "acme.local", name: "Max Müller",
    platformRole: null, heimatOrg: "acme",
    memberships: [["acme", "mitarbeiter"]] },
  { local: "mia", domain: "acme.local", name: "Mia Meier",
    platformRole: null, heimatOrg: "acme",
    memberships: [["acme", "mitarbeiter"]] },
  { local: "otto", domain: "beta.local", name: "Otto Oettinger",
    platformRole: null, heimatOrg: "beta",
    memberships: [["beta", "owner"]] },
  { local: "konrad", domain: "beta.local", name: "Konrad Konze",
    platformRole: null, heimatOrg: "beta",
    memberships: [["beta", "koordinator"]] },
  { local: "marvin", domain: "beta.local", name: "Marvin Möbius",
    platformRole: null, heimatOrg: "beta",
    memberships: [["beta", "mitarbeiter"]] },
  { local: "maja", domain: "beta.local", name: "Maja Maibach",
    platformRole: null, heimatOrg: "beta",
    memberships: [["beta", "mitarbeiter"], ["acme", "auditor"]] },
];

export function emailOf(u: SeedUser): string {
  return `${u.local}@${u.domain}`;
}
