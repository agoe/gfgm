"use client";

import { Download, Plus, Printer } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import useSWR from "swr";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useConfirm } from "@/components/core/confirm-dialog";
import {
  GefahrstoffFormDialog,
  type ArbeitsbereichOption,
} from "@/components/modules/gfgm/gefahrstoff-form-dialog";
import {
  GefahrstoffTable,
  type GefahrstoffRow,
} from "@/components/modules/gfgm/gefahrstoff-table";
import { MasterDataPanel } from "@/components/modules/gfgm/master-data-panel";
import { useCurrentUser } from "@/hooks/use-current-user";

const fetcher = (url: string) => fetch(url).then((r) => r.json());

type NamedRow = { id: string; name: string };
type ArbeitsbereichApiRow = ArbeitsbereichOption & {
  standortId: string | null;
  abteilungId: string | null;
};

export default function GfgmHomePage() {
  const { user, activeOrg } = useCurrentUser();

  const { data: gsData, isLoading: gsLoading, mutate: refreshGs } = useSWR<{
    gefahrstoffe: GefahrstoffRow[];
  }>(activeOrg ? "/api/modules/gfgm/gefahrstoffe" : null, fetcher);

  const { data: arbData } = useSWR<{ arbeitsbereiche: ArbeitsbereichApiRow[] }>(
    activeOrg ? "/api/modules/gfgm/arbeitsbereiche" : null,
    fetcher,
  );
  const { data: stdData } = useSWR<{ standorte: NamedRow[] }>(
    activeOrg ? "/api/modules/gfgm/standorte" : null,
    fetcher,
  );
  const { data: abtData } = useSWR<{ abteilungen: NamedRow[] }>(
    activeOrg ? "/api/modules/gfgm/abteilungen" : null,
    fetcher,
  );

  const rowsFromApi = gsData?.gefahrstoffe;
  const arbeitsbereicheRaw = arbData?.arbeitsbereiche;
  const arbeitsbereiche = useMemo(
    () => arbeitsbereicheRaw ?? [],
    [arbeitsbereicheRaw],
  );
  const standorte = stdData?.standorte ?? [];
  const abteilungen = abtData?.abteilungen ?? [];

  const [search, setSearch] = useState("");
  const [arbFilter, setArbFilter] = useState<string>("_all");
  const [stdFilter, setStdFilter] = useState<string>("_all");
  const [abtFilter, setAbtFilter] = useState<string>("_all");
  const [editing, setEditing] = useState<GefahrstoffRow | null>(null);
  const [open, setOpen] = useState(false);

  // For Standort/Abteilung filters: derive arbeitsbereich.id set that
  // matches the selected Standort/Abteilung, then filter gefahrstoffe by
  // membership in that set.
  const filteredArbIds = useMemo(() => {
    if (stdFilter === "_all" && abtFilter === "_all") return null;
    return new Set(
      arbeitsbereiche
        .filter((a) => {
          if (stdFilter !== "_all" && a.standortId !== stdFilter) return false;
          if (abtFilter !== "_all" && a.abteilungId !== abtFilter) return false;
          return true;
        })
        .map((a) => a.id),
    );
  }, [arbeitsbereiche, stdFilter, abtFilter]);

  const filtered = useMemo(() => {
    const rows = rowsFromApi ?? [];
    return rows.filter((r) => {
      if (arbFilter !== "_all" && !r.arbeitsbereiche.some((a) => a.id === arbFilter)) {
        return false;
      }
      if (filteredArbIds !== null) {
        if (!r.arbeitsbereiche.some((a) => filteredArbIds.has(a.id))) return false;
      }
      if (search) {
        const needle = search.toLowerCase();
        const hay = [
          r.stamm.bezeichnung,
          r.handelsname,
          r.hersteller,
          r.lagerort,
          r.stamm.casNummer,
          r.stamm.egNummer,
          ...r.stamm.hSaetze,
          r.stamm.gefahrenklassen,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [rowsFromApi, search, arbFilter, filteredArbIds]);

  const role = activeOrg?.role ?? null;
  const isPlatformAdmin = user?.platformRole === "admin";
  const canCreate =
    isPlatformAdmin ||
    role === "owner" ||
    role === "koordinator" ||
    role === "fuehrungskraft";
  const canEdit = canCreate;
  const canDelete = isPlatformAdmin || role === "owner" || role === "koordinator";
  const canManageMasterData = canDelete;

  const confirm = useConfirm();

  async function handleDelete(row: GefahrstoffRow) {
    const ok = await confirm({
      title: `Gefahrstoff „${row.stamm.bezeichnung}\u201c löschen?`,
      description: "Diese Aktion kann nicht rückgängig gemacht werden.",
      confirmLabel: "Löschen",
      variant: "destructive",
    });
    if (!ok) return;
    const res = await fetch(`/api/modules/gfgm/gefahrstoffe/${row.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      toast.success("Gelöscht.");
      refreshGs();
    } else {
      const data = await res.json().catch(() => ({}));
      if (res.status === 403) toast.error(data.detail || "Keine Berechtigung.");
      else toast.error("Fehler beim Löschen.");
    }
  }

  function openCreate() {
    setEditing(null);
    setOpen(true);
  }
  function openEdit(row: GefahrstoffRow) {
    setEditing(row);
    setOpen(true);
  }

  const formArbeitsbereiche = useMemo<ArbeitsbereichOption[]>(
    () =>
      arbeitsbereiche.map((a) => ({
        id: a.id,
        name: a.name,
        standortName: a.standortName,
        abteilungName: a.abteilungName,
      })),
    [arbeitsbereiche],
  );

  return (
    <div className="grid h-full grid-cols-[1fr_280px] gap-4 overflow-hidden p-4 print:block print:p-0">
      <div className="flex min-h-0 flex-col gap-3 overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <h1 className="text-base font-semibold">Gefahrstoffverzeichnis</h1>
          {activeOrg && (
            <Badge variant="outline" className="text-[0.6875rem]">
              {activeOrg.slug}
            </Badge>
          )}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Input
              className="h-7 w-44"
              placeholder="Suche …"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Select value={stdFilter} onValueChange={(v) => setStdFilter(v ?? "_all")}>
              <SelectTrigger className="h-7 w-36">
                <SelectValue>
                  {(v: string) =>
                    v === "_all"
                      ? "Alle Standorte"
                      : (standorte.find((s) => s.id === v)?.name ?? "Standort")
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="_all">Alle Standorte</SelectItem>
                {standorte.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={abtFilter} onValueChange={(v) => setAbtFilter(v ?? "_all")}>
              <SelectTrigger className="h-7 w-36">
                <SelectValue>
                  {(v: string) =>
                    v === "_all"
                      ? "Alle Abteilungen"
                      : (abteilungen.find((a) => a.id === v)?.name ?? "Abteilung")
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="_all">Alle Abteilungen</SelectItem>
                {abteilungen.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={arbFilter} onValueChange={(v) => setArbFilter(v ?? "_all")}>
              <SelectTrigger className="h-7 w-40">
                <SelectValue>
                  {(v: string) =>
                    v === "_all"
                      ? "Alle Arbeitsbereiche"
                      : (arbeitsbereiche.find((a) => a.id === v)?.name ??
                        "Arbeitsbereich")
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="_all">Alle Arbeitsbereiche</SelectItem>
                {arbeitsbereiche.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button size="sm" variant="outline" onClick={() => window.print()} title="Drucken">
              <Printer />
              Drucken
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                window.location.href = "/api/modules/gfgm/gefahrstoffe/export";
              }}
              title="CSV-Export"
            >
              <Download />
              Export
            </Button>
            {canCreate && (
              <Button size="sm" onClick={openCreate}>
                <Plus />
                Neuer Gefahrstoff
              </Button>
            )}
          </div>
        </div>

        <div className="hidden print:mb-2 print:block">
          <h1 className="text-base font-semibold">
            Gefahrstoffverzeichnis {activeOrg ? `— ${activeOrg.slug}` : ""}
          </h1>
          <div className="text-xs text-muted-foreground">
            Stand: {new Date().toLocaleDateString("de-DE")}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-auto">
          {!activeOrg ? (
            <p className="text-xs/relaxed text-muted-foreground">
              Keine Organisation aktiv.
            </p>
          ) : gsLoading ? (
            <p className="text-xs/relaxed text-muted-foreground">Lädt …</p>
          ) : (
            <GefahrstoffTable
              rows={filtered}
              canEdit={canEdit}
              canDelete={canDelete}
              onEdit={openEdit}
              onDelete={handleDelete}
            />
          )}
        </div>
      </div>

      <aside className="overflow-auto rounded-md border border-border bg-card p-3 print:hidden">
        <MasterDataPanel canManage={canManageMasterData} />
      </aside>

      {activeOrg && (
        <GefahrstoffFormDialog
          open={open}
          onOpenChange={setOpen}
          editing={editing}
          arbeitsbereiche={formArbeitsbereiche}
          onSaved={() => refreshGs()}
        />
      )}
    </div>
  );
}
