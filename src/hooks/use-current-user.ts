"use client";

import useSWR from "swr";

import type { OrgRole, PlatformRole } from "@/db/schema";

export type CurrentUser = {
  id: string;
  email: string | null;
  name: string | null;
  platformRole: PlatformRole | null;
};

export type ActiveOrg = {
  id: string;
  slug: string;
  role: OrgRole;
};

const fetcher = (url: string) => fetch(url).then((r) => r.json());

export function useCurrentUser() {
  const { data, isLoading, mutate } = useSWR<{
    user: CurrentUser | null;
    activeOrg?: ActiveOrg | null;
  }>("/api/auth/me", fetcher);
  return {
    user: data?.user ?? null,
    activeOrg: data?.activeOrg ?? null,
    isLoading,
    mutate,
  };
}
