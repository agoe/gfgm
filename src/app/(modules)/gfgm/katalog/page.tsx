"use client";

import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import useSWR from "swr";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useConfirm } from "@/components/core/confirm-dialog";
import { StammFormDialog } from "@/components/modules/gfgm/stamm-form-dialog";
import {
  StammTable,
  type StammRow,
} from "@/components/modules/gfgm/stamm-table";
import { useCurrentUser } from "@/hooks/use-current-user";

const fetcher = (url: string) => fetch(url).then((r) => r.json());

export default function KatalogPage() {
  const { user, isLoading: userLoading } = useCurrentUser();
  const isAdmin = user?.platformRole === "admin";

  const [search, setSearch] = useState("");
  const swrKey = `/api/modules/gfgm/stamm${
    search.trim() ? `?q=${encodeURIComponent(search.trim())}` : ""
  }`;
  const { data, isLoading, mutate } = useSWR<{ stamm: StammRow[] }>(
    swrKey,
    fetcher,
  );
  const rows = useMemo(() => data?.stamm ?? [], [data?.stamm]);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<StammRow | null>(null);

  function openCreate() {
    setEditing(null);
    setOpen(true);
  }
  function openEdit(row: StammRow) {
    setEditing(row);
    setOpen(true);
  }

  const confirm = useConfirm();

  async function handleDelete(row: StammRow) {
    const ok = await confirm({
      title: `Katalogeintrag „${row.bezeichnung}\u201c löschen?`,
      description:
        "Falls der Eintrag noch von Mandanten verwendet wird, schlägt das Löschen fehl.",
      confirmLabel: "Löschen",
      variant: "destructive",
    });
    if (!ok) return;
    const res = await fetch(`/api/modules/gfgm/stamm/${row.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      toast.success("Gelöscht.");
      mutate();
    } else {
      const data = await res.json().catch(() => ({}));
      if (res.status === 409) {
        toast.error(
          data.detail ||
            "Eintrag wird noch von Gefahrstoffen verwendet und kann nicht gelöscht werden.",
        );
      } else if (res.status === 403) {
        toast.error("Keine Berechtigung.");
      } else {
        toast.error("Fehler beim Löschen.");
      }
    }
  }

  if (userLoading) {
    return <div className="p-4 text-xs/relaxed text-muted-foreground">Lädt …</div>;
  }
  if (!isAdmin) {
    return (
      <div className="p-4">
        <h1 className="text-base font-semibold">Stammdaten-Katalog</h1>
        <p className="mt-2 text-xs/relaxed text-muted-foreground">
          Der Katalog kann nur von Plattform-Administratoren verwaltet werden.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-3 overflow-hidden p-4">
      <div className="flex flex-wrap items-center gap-2">
        <div>
          <h1 className="text-base font-semibold">Stammdaten-Katalog</h1>
          <p className="text-xs/relaxed text-muted-foreground">
            Globale Gefahrstoff-Stammdaten — gelten für alle Mandanten.
          </p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Input
            className="h-7 w-56"
            placeholder="Suche nach Bezeichnung oder CAS …"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Button size="sm" onClick={openCreate}>
            <Plus />
            Neuer Eintrag
          </Button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        {isLoading ? (
          <p className="text-xs/relaxed text-muted-foreground">Lädt …</p>
        ) : (
          <StammTable
            rows={rows}
            canEdit
            onEdit={openEdit}
            onDelete={handleDelete}
          />
        )}
      </div>

      <StammFormDialog
        open={open}
        onOpenChange={setOpen}
        editing={editing}
        onSaved={() => mutate()}
      />
    </div>
  );
}
