"use client";

/**
 * Master-data sidebar for the GFGM page.
 *
 * Three sections, each a simple list + create dialog:
 *  - Standorte
 *  - Abteilungen
 *  - Arbeitsbereiche (cross-references Standort + Abteilung)
 *
 * SWR everywhere; mutations call mutate() on the relevant key.
 */
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import useSWR, { useSWRConfig } from "swr";

import { useConfirm } from "@/components/core/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";

const fetcher = (url: string) => fetch(url).then((r) => r.json());

type NamedRow = { id: string; name: string };
type ArbeitsbereichRow = NamedRow & {
  standortId: string | null;
  abteilungId: string | null;
  standortName: string | null;
  abteilungName: string | null;
};

type Props = { canManage: boolean };

export function MasterDataPanel({ canManage }: Props) {
  return (
    <div className="space-y-4">
      <StandortSection canManage={canManage} />
      <Separator />
      <AbteilungSection canManage={canManage} />
      <Separator />
      <ArbeitsbereichSection canManage={canManage} />
    </div>
  );
}

// ---------- Standort ----------

function StandortSection({ canManage }: { canManage: boolean }) {
  const { data, mutate } = useSWR<{ standorte: NamedRow[] }>(
    "/api/modules/gfgm/standorte",
    fetcher,
  );
  const rows = data?.standorte ?? [];
  const [open, setOpen] = useState(false);
  const confirm = useConfirm();

  return (
    <div className="space-y-2">
      <SectionHeader title="Standorte" canManage={canManage} onAdd={() => setOpen(true)} />
      <NamedList
        rows={rows}
        canDelete={canManage}
        onDelete={async (id) => {
          const ok = await confirm({
            title: "Standort löschen?",
            description:
              "Verknüpfte Arbeitsbereiche verlieren ihren Standort, bleiben aber bestehen.",
            confirmLabel: "Löschen",
            variant: "destructive",
          });
          if (!ok) return;
          const res = await fetch(`/api/modules/gfgm/standorte?id=${id}`, {
            method: "DELETE",
          });
          if (res.ok) {
            toast.success("Gelöscht.");
            mutate();
          } else {
            toast.error("Fehler beim Löschen.");
          }
        }}
        emptyText="Noch keine Standorte angelegt."
      />
      <SimpleCreateDialog
        open={open}
        onOpenChange={setOpen}
        title="Neuer Standort"
        endpoint="/api/modules/gfgm/standorte"
        onSaved={mutate}
      />
    </div>
  );
}

// ---------- Abteilung ----------

function AbteilungSection({ canManage }: { canManage: boolean }) {
  const { data, mutate } = useSWR<{ abteilungen: NamedRow[] }>(
    "/api/modules/gfgm/abteilungen",
    fetcher,
  );
  const rows = data?.abteilungen ?? [];
  const [open, setOpen] = useState(false);
  const confirm = useConfirm();

  return (
    <div className="space-y-2">
      <SectionHeader title="Abteilungen" canManage={canManage} onAdd={() => setOpen(true)} />
      <NamedList
        rows={rows}
        canDelete={canManage}
        onDelete={async (id) => {
          const ok = await confirm({
            title: "Abteilung löschen?",
            description:
              "Verknüpfte Arbeitsbereiche verlieren ihre Abteilung, bleiben aber bestehen.",
            confirmLabel: "Löschen",
            variant: "destructive",
          });
          if (!ok) return;
          const res = await fetch(`/api/modules/gfgm/abteilungen?id=${id}`, {
            method: "DELETE",
          });
          if (res.ok) {
            toast.success("Gelöscht.");
            mutate();
          } else {
            toast.error("Fehler beim Löschen.");
          }
        }}
        emptyText="Noch keine Abteilungen angelegt."
      />
      <SimpleCreateDialog
        open={open}
        onOpenChange={setOpen}
        title="Neue Abteilung"
        endpoint="/api/modules/gfgm/abteilungen"
        onSaved={mutate}
      />
    </div>
  );
}

// ---------- Arbeitsbereich (with Standort/Abteilung refs) ----------

function ArbeitsbereichSection({ canManage }: { canManage: boolean }) {
  const { data: arbData, mutate: arbMutate } = useSWR<{
    arbeitsbereiche: ArbeitsbereichRow[];
  }>("/api/modules/gfgm/arbeitsbereiche", fetcher);
  const { data: stdData } = useSWR<{ standorte: NamedRow[] }>(
    "/api/modules/gfgm/standorte",
    fetcher,
  );
  const { data: abtData } = useSWR<{ abteilungen: NamedRow[] }>(
    "/api/modules/gfgm/abteilungen",
    fetcher,
  );
  const rows = arbData?.arbeitsbereiche ?? [];
  const standorte = stdData?.standorte ?? [];
  const abteilungen = abtData?.abteilungen ?? [];

  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [standortId, setStandortId] = useState<string>("_none");
  const [abteilungId, setAbteilungId] = useState<string>("_none");
  const [busy, setBusy] = useState(false);
  const confirm = useConfirm();

  async function create() {
    if (!name.trim()) {
      toast.error("Name ist erforderlich.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/modules/gfgm/arbeitsbereiche", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          standortId: standortId === "_none" ? null : standortId,
          abteilungId: abteilungId === "_none" ? null : abteilungId,
        }),
      });
      if (res.ok) {
        toast.success("Angelegt.");
        setOpen(false);
        setName("");
        setStandortId("_none");
        setAbteilungId("_none");
        arbMutate();
      } else {
        const data = await res.json().catch(() => ({}));
        if (res.status === 403) toast.error(data.detail || "Keine Berechtigung.");
        else if (res.status === 409) toast.error(data.detail);
        else toast.error(data.detail || "Fehler.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <SectionHeader title="Arbeitsbereiche" canManage={canManage} onAdd={() => setOpen(true)} />
      {rows.length === 0 ? (
        <p className="rounded-md border border-dashed border-border p-3 text-center text-xs/relaxed text-muted-foreground">
          Noch keine Arbeitsbereiche angelegt.
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-md border border-border">
          {rows.map((a) => (
            <li key={a.id} className="flex items-center justify-between px-3 py-2">
              <div className="text-xs/relaxed">
                <div className="font-medium">{a.name}</div>
                {(a.standortName || a.abteilungName) && (
                  <div className="text-muted-foreground">
                    {[a.standortName, a.abteilungName].filter(Boolean).join(" · ")}
                  </div>
                )}
              </div>
              {canManage && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={async () => {
                    const ok = await confirm({
                      title: "Arbeitsbereich löschen?",
                      description:
                        "Verknüpfungen zu Gefahrstoffen werden ebenfalls entfernt.",
                      confirmLabel: "Löschen",
                      variant: "destructive",
                    });
                    if (!ok) return;
                    const res = await fetch(
                      `/api/modules/gfgm/arbeitsbereiche?id=${a.id}`,
                      { method: "DELETE" },
                    );
                    if (res.ok) {
                      toast.success("Gelöscht.");
                      arbMutate();
                    } else {
                      toast.error("Fehler beim Löschen.");
                    }
                  }}
                  title="Löschen"
                >
                  <Trash2 />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Neuer Arbeitsbereich</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <div className="space-y-1">
              <Label className="text-[0.6875rem]">Name *</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="z. B. Labor 2"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[0.6875rem]">Standort</Label>
              <Select value={standortId} onValueChange={(v) => setStandortId(v ?? "_none")}>
                <SelectTrigger className="w-full">
                  <SelectValue>
                    {(v: string) =>
                      v === "_none"
                        ? "— kein Standort —"
                        : (standorte.find((s) => s.id === v)?.name ?? "Standort wählen")
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="_none">— kein Standort —</SelectItem>
                  {standorte.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-[0.6875rem]">Abteilung</Label>
              <Select value={abteilungId} onValueChange={(v) => setAbteilungId(v ?? "_none")}>
                <SelectTrigger className="w-full">
                  <SelectValue>
                    {(v: string) =>
                      v === "_none"
                        ? "— keine Abteilung —"
                        : (abteilungen.find((a) => a.id === v)?.name ?? "Abteilung wählen")
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="_none">— keine Abteilung —</SelectItem>
                  {abteilungen.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Abbrechen
            </Button>
            <Button onClick={create} disabled={busy}>
              {busy ? "Speichert …" : "Anlegen"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ---------- shared ----------

function SectionHeader({
  title,
  canManage,
  onAdd,
}: {
  title: string;
  canManage: boolean;
  onAdd: () => void;
}) {
  return (
    <div className="flex items-center justify-between">
      <h2 className="text-sm font-medium">{title}</h2>
      {canManage && (
        <Button size="sm" onClick={onAdd}>
          <Plus />
          Neu
        </Button>
      )}
    </div>
  );
}

function NamedList({
  rows,
  canDelete,
  onDelete,
  emptyText,
}: {
  rows: NamedRow[];
  canDelete: boolean;
  onDelete: (id: string) => void;
  emptyText: string;
}) {
  if (rows.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-border p-3 text-center text-xs/relaxed text-muted-foreground">
        {emptyText}
      </p>
    );
  }
  return (
    <ul className="divide-y divide-border rounded-md border border-border">
      {rows.map((r) => (
        <li key={r.id} className="flex items-center justify-between px-3 py-1.5">
          <span className="text-xs/relaxed font-medium">{r.name}</span>
          {canDelete && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => onDelete(r.id)}
              title="Löschen"
            >
              <Trash2 />
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

function SimpleCreateDialog({
  open,
  onOpenChange,
  title,
  endpoint,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  endpoint: string;
  onSaved: () => void;
}) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const { mutate: globalMutate } = useSWRConfig();

  async function save() {
    if (!name.trim()) {
      toast.error("Name ist erforderlich.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() }),
      });
      if (res.ok) {
        toast.success("Angelegt.");
        setName("");
        onOpenChange(false);
        onSaved();
        // Side effect: arbeitsbereiche page may want refreshed standort/abteilung options.
        globalMutate("/api/modules/gfgm/arbeitsbereiche");
      } else {
        const data = await res.json().catch(() => ({}));
        toast.error(data.detail || "Fehler.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-1">
          <Label className="text-[0.6875rem]">Name *</Label>
          <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Abbrechen
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy ? "Speichert …" : "Anlegen"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
