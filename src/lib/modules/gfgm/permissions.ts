/**
 * Feature-specific permission helpers for GFGM.
 *
 * These are SYNCHRONOUS and don't touch the DB — they read directly from
 * the Actor. They wrap the cross-cutting registry checks where a feature
 * has nuances. For straightforward checks, prefer `requirePermission()`
 * directly in the route.
 */
import { isPlatformUser, type Actor } from "@/lib/permissions";

/**
 * Can the actor manage Arbeitsbereich master data (create/edit/delete)?
 * Only owner + koordinator + platform admin.
 */
export function canManageArbeitsbereich(actor: Actor): boolean {
  if (actor.platformRole === "admin") return true;
  if (!actor.activeOrg) return false;
  return actor.activeOrg.role === "owner" || actor.activeOrg.role === "koordinator";
}

/** Helper for UI gating. */
export function canExportGefahrstoffverzeichnis(actor: Actor): boolean {
  if (isPlatformUser(actor)) return true;
  return actor.activeOrg !== null;
}
