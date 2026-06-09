"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import useSWR from "swr";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCurrentUser } from "@/hooks/use-current-user";
import { cn } from "@/lib/core/utils";

type SeedUser = {
  id: string;
  name: string;
  email: string;
  platformRole: "admin" | "support" | null;
  organizationId: string | null;
  heimatOrgSlug: string | null;
  memberships: Array<{ orgSlug: string; role: string }>;
};

const fetcher = (url: string) => fetch(url).then((r) => r.json());

const PLATFORM_LABEL: Record<string, string> = {
  admin: "Super-Admin",
  support: "Support",
};

const ROLE_LABEL: Record<string, string> = {
  owner: "Owner",
  koordinator: "Koordinator",
  fuehrungskraft: "Führungskraft",
  mitarbeitervertretung: "Mitarbeitervertretung",
  auditor: "Auditor",
  mitarbeiter: "Mitarbeiter",
  member: "Mitarbeiter",
};

export default function LoginPage() {
  const router = useRouter();
  const { data, isLoading } = useSWR<{ users: SeedUser[] }>("/api/users", fetcher);
  const { user: current, mutate: refreshCurrent } = useCurrentUser();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function signIn(u: SeedUser) {
    setBusy(u.id);
    setErr(null);
    await fetch("/api/auth/logout", { method: "POST" });
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: u.id }),
    });
    if (!res.ok) {
      setBusy(null);
      setErr(`Login failed: ${res.status}`);
      return;
    }
    router.push("/");
    router.refresh();
  }

  async function logout() {
    const res = await fetch("/api/auth/logout", { method: "POST" });
    if (!res.ok) {
      toast.error(`Abmelden fehlgeschlagen (${res.status}).`);
      return;
    }
    toast.success("Abgemeldet.");
    refreshCurrent();
  }

  return (
    <main className="mx-auto max-w-2xl p-8 space-y-4">
      {current && (
        <div className="flex items-center justify-between rounded-md border border-border bg-muted/30 p-3">
          <div className="text-xs/relaxed">
            <span className="text-muted-foreground">Eingeloggt als </span>
            <span className="font-medium">{current.name}</span>{" "}
            <span className="text-muted-foreground">({current.email})</span>
          </div>
          <Button variant="ghost" size="sm" onClick={logout}>
            <LogOut />
            Abmelden
          </Button>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Dev-Login</CardTitle>
          <CardDescription>
            {current
              ? "Wähle einen anderen Nutzer, um die Sitzung zu wechseln."
              : "Wähle einen Seed-User. Kein Passwort — Entwicklungs-Anmeldung."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {err && (
            <div className="rounded border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs/relaxed text-destructive">
              {err}
            </div>
          )}

          {isLoading && (
            <p className="text-xs/relaxed text-muted-foreground">Lade Nutzer…</p>
          )}

          <ul className="divide-y divide-border rounded border border-border">
            {(data?.users ?? []).map((u) => {
              const isCurrent = current?.id === u.id;
              const isMultiOrg = u.memberships.length > 1;
              return (
                <li
                  key={u.id}
                  className={cn(
                    "flex items-center justify-between p-3",
                    isCurrent && "bg-muted/30",
                  )}
                >
                  <div className="space-y-1">
                    <div className="font-medium flex items-center gap-2">
                      {u.name}
                      {isCurrent && (
                        <Badge variant="default" className="text-[10px]">aktiv</Badge>
                      )}
                      {u.platformRole && (
                        <Badge variant="destructive" className="text-[10px]">
                          {PLATFORM_LABEL[u.platformRole]}
                        </Badge>
                      )}
                      {isMultiOrg && (
                        <Badge variant="secondary" className="text-[10px]">
                          {u.memberships.length} Orgs
                        </Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs/relaxed text-muted-foreground">
                      {u.memberships.map((m) => (
                        <Badge key={m.orgSlug} variant="outline" className="text-[10px]">
                          {m.orgSlug} · {ROLE_LABEL[m.role] ?? m.role}
                        </Badge>
                      ))}
                      <span className="ml-1">{u.email}</span>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant={isCurrent ? "outline" : "default"}
                    onClick={() => signIn(u)}
                    disabled={busy === u.id || isCurrent}
                  >
                    {busy === u.id ? "…" : isCurrent ? "Aktiv" : "Einloggen"}
                  </Button>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
    </main>
  );
}
