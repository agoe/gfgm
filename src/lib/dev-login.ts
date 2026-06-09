import { createHmac, timingSafeEqual } from "node:crypto";

export const COOKIE_NAME = "app_session";

export type SessionPayload = {
  userId: string;
  activeOrgId: string | null;
};

export function getCookieDomain(): string | undefined {
  return process.env.APP_COOKIE_DOMAIN || undefined;
}

function secret(): string {
  const s = process.env.APP_SESSION_SECRET;
  if (!s || s.length < 16) {
    throw new Error(
      "APP_SESSION_SECRET must be set to a string of length ≥ 16. " +
        "Generate one with: openssl rand -hex 24",
    );
  }
  return s;
}

function sign(payload: SessionPayload): string {
  const orgPart = payload.activeOrgId ?? "_";
  const body = `${payload.userId}|${orgPart}`;
  const mac = createHmac("sha256", secret()).update(body).digest("base64url");
  return Buffer.from(`${payload.userId}.${orgPart}.${mac}`, "utf8").toString(
    "base64url",
  );
}

export function makeCookieValue(payload: SessionPayload): string {
  return sign(payload);
}

export function parseCookieValue(raw: string | undefined | null): SessionPayload | null {
  if (!raw) return null;
  let decoded: string;
  try {
    decoded = Buffer.from(raw, "base64url").toString("utf8");
  } catch {
    return null;
  }

  const parts = decoded.split(".");
  if (parts.length !== 3) return null;
  const [userId, orgPart, mac] = parts as [string, string, string];

  const expectedBody = `${userId}|${orgPart}`;
  const expectedMac = createHmac("sha256", secret()).update(expectedBody).digest("base64url");

  const a = Buffer.from(mac);
  const b = Buffer.from(expectedMac);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  return {
    userId,
    activeOrgId: orgPart === "_" ? null : orgPart,
  };
}
