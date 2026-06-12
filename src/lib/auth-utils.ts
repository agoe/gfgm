import { and, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";

import { db } from "@/db";
import {
  member,
  organization,
  user,
  type OrgRole,
} from "@/db/schema";
import {
  COOKIE_NAME,
  parseCookieValue,
  type SessionPayload,
} from "@/lib/dev-login";
import type { Actor } from "@/lib/permissions";

export async function getActor(req: NextRequest): Promise<Actor | null> {
  const raw = req.cookies.get(COOKIE_NAME)?.value;
  const session: SessionPayload | null = parseCookieValue(raw);
  if (!session) return null;

  const [u] = await db
    .select({
      id: user.id,
      email: user.email,
      platformRole: user.platformRole,
      organizationId: user.organizationId,
    })
    .from(user)
    .where(eq(user.id, session.userId))
    .limit(1);

  if (!u) return null;

  const candidateOrgId = session.activeOrgId ?? u.organizationId;

  let activeOrg: Actor["activeOrg"] = null;
  if (candidateOrgId) {
    const [row] = await db
      .select({
        id: organization.id,
        slug: organization.slug,
        role: member.role,
      })
      .from(organization)
      .innerJoin(
        member,
        and(eq(member.organizationId, organization.id), eq(member.userId, u.id)),
      )
      .where(eq(organization.id, candidateOrgId))
      .limit(1);

    if (row) {
      const role: OrgRole =
        row.role === "member" ? "mitarbeiter" : (row.role as OrgRole);
      activeOrg = { id: row.id, slug: row.slug, role };
    }
  }

  return {
    id: u.id,
    email: u.email,
    platformRole: u.platformRole,
    activeOrg,
  };
}

export type UserResult =
  | { actor: Actor; error: null }
  | { actor: null; error: NextResponse };

export async function requireUser(req: NextRequest): Promise<UserResult> {
  const actor = await getActor(req);
  if (!actor) {
    return {
      actor: null,
      error: NextResponse.json({ error: "unauthorized" }, { status: 401 }),
    };
  }
  return { actor, error: null };
}

export type OrgSessionResult =
  | {
      actor: Actor;
      org: { id: string; slug: string };
      orgRole: OrgRole;
      error: null;
    }
  | { actor: null; org: null; orgRole: null; error: NextResponse };

export async function requireOrgSession(
  req: NextRequest,
  slug?: string,
): Promise<OrgSessionResult> {
  const { actor, error } = await requireUser(req);
  if (error) return { actor: null, org: null, orgRole: null, error };

  if (!actor.activeOrg) {
    return {
      actor: null, org: null, orgRole: null,
      error: NextResponse.json(
        { error: "no_active_org", detail: "Choose an organization first" },
        { status: 403 },
      ),
    };
  }

  if (slug && actor.activeOrg.slug !== slug) {
    return {
      actor: null, org: null, orgRole: null,
      error: NextResponse.json(
        {
          error: "slug_mismatch",
          detail: "URL org slug does not match active organization",
          activeSlug: actor.activeOrg.slug,
        },
        { status: 404 },
      ),
    };
  }

  return {
    actor,
    org: { id: actor.activeOrg.id, slug: actor.activeOrg.slug },
    orgRole: actor.activeOrg.role,
    error: null,
  };
}

export type PermissionCheck = (params: {
  actor: Actor;
  orgRole: OrgRole;
  resource: string;
  action: string;
}) => boolean;

const REGISTRY: PermissionCheck[] = [];

export function registerPermission(check: PermissionCheck): void {
  REGISTRY.push(check);
}

export type PermissionResult =
  | {
      actor: Actor;
      org: { id: string; slug: string };
      orgRole: OrgRole;
      error: null;
    }
  | { actor: null; org: null; orgRole: null; error: NextResponse };

export async function requirePermission(
  req: NextRequest,
  resource: string,
  action: string,
  slug?: string,
): Promise<PermissionResult> {
  const orgResult = await requireOrgSession(req, slug);
  if (orgResult.error) {
    return { actor: null, org: null, orgRole: null, error: orgResult.error };
  }

  const { actor, org, orgRole } = orgResult;

  // Inline policy. The original starter used a pluggable REGISTRY populated
  // by registerPermission(), but that pattern was unreliable under Next.js
  // App Router + Turbopack (the registry sometimes wasn't populated before
  // route handlers ran, returning 500: permission_registry_empty).
  // Keep the rules simple and visible in one place.
  const allowed = checkPermission(actor, orgRole, resource, action);
  void resource;

  if (!allowed) {
    return {
      actor: null, org: null, orgRole: null,
      error: NextResponse.json(
        {
          error: "forbidden",
          detail: `Role '${orgRole}' lacks ${resource}:${action}`,
          required: { resource, action },
          currentRole: orgRole,
        },
        { status: 403 },
      ),
    };
  }

  return { actor, org, orgRole, error: null };
}

function checkPermission(
  actor: Actor,
  orgRole: OrgRole,
  _resource: string,
  action: string,
): boolean {
  if (actor.platformRole === "admin") return true;
  if (actor.platformRole === "support") return action === "read";

  if (orgRole === "owner" || orgRole === "koordinator") return true;

  if (orgRole === "fuehrungskraft") {
    return action === "read" || action === "create" || action === "update";
  }

  if (
    orgRole === "auditor" ||
    orgRole === "mitarbeiter" ||
    orgRole === "mitarbeitervertretung"
  ) {
    return action === "read";
  }

  return false;
}
