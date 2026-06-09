"use client";

import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { GhsPictogramList } from "@/components/modules/gfgm/ghs-pictogram";
import type { GhsPiktogramm, Mengenbereich, Signalwort } from "@/db/schema";
import { MENGENBEREICH_LABELS } from "@/lib/modules/gfgm/labels";

export type GefahrstoffRow = {
  id: string;
  organizationId: string;
  stammId: string;
  handelsname: string | null;
  hersteller: string | null;
  lagerort: string | null;
  mengenbereich: Mengenbereich;
  currentSdbId: string | null;
  sdbStand: string | null;
  notizen: string | null;
  stamm: {
    id: string;
    bezeichnung: string;
    casNummer: string | null;
    egNummer: string | null;
    piktogramme: GhsPiktogramm[];
    hSaetze: string[];
    pSaetze: string[];
    signalwort: Signalwort | null;
    gefahrenklassen: string | null;
  };
  arbeitsbereiche: Array<{ id: string; name: string }>;
};

type Props = {
  rows: GefahrstoffRow[];
  canEdit: boolean;
  canDelete: boolean;
  onEdit: (row: GefahrstoffRow) => void;
  onDelete: (row: GefahrstoffRow) => void;
};

export function GefahrstoffTable({
  rows,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
}: Props) {
  if (rows.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-border p-6 text-center text-xs/relaxed text-muted-foreground">
        Noch keine Gefahrstoffe erfasst.
      </p>
    );
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Bezeichnung</TableHead>
          <TableHead>Einstufung</TableHead>
          <TableHead>Mengenbereich</TableHead>
          <TableHead>Arbeitsbereiche</TableHead>
          <TableHead>SDB</TableHead>
          {(canEdit || canDelete) && (
            <TableHead className="w-20 text-right print:hidden">
              Aktionen
            </TableHead>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.id}>
            <TableCell>
              <div className="font-medium">{r.stamm.bezeichnung}</div>
              <div className="text-[0.6875rem] text-muted-foreground">
                {[
                  r.handelsname,
                  r.hersteller,
                  r.stamm.casNummer,
                  r.lagerort,
                ]
                  .filter(Boolean)
                  .join(" · ") || "—"}
              </div>
            </TableCell>
            <TableCell>
              <div className="space-y-1">
                <GhsPictogramList codes={r.stamm.piktogramme} size={20} />
                <div className="flex flex-wrap gap-1">
                  {r.stamm.signalwort && (
                    <Badge variant="destructive" className="text-[0.6rem]">
                      {r.stamm.signalwort}
                    </Badge>
                  )}
                  {r.stamm.hSaetze.map((h) => (
                    <Badge key={h} variant="outline" className="text-[0.6rem]">
                      {h}
                    </Badge>
                  ))}
                </div>
                {r.stamm.gefahrenklassen && (
                  <div className="text-[0.6875rem] text-muted-foreground">
                    {r.stamm.gefahrenklassen}
                  </div>
                )}
              </div>
            </TableCell>
            <TableCell>{MENGENBEREICH_LABELS[r.mengenbereich]}</TableCell>
            <TableCell>
              {r.arbeitsbereiche.length === 0 ? (
                <span className="text-muted-foreground">—</span>
              ) : (
                <div className="flex flex-wrap gap-1">
                  {r.arbeitsbereiche.map((a) => (
                    <Badge
                      key={a.id}
                      variant="outline"
                      className="text-[0.6rem]"
                    >
                      {a.name}
                    </Badge>
                  ))}
                </div>
              )}
            </TableCell>
            <TableCell>
              {r.currentSdbId ? (
                <a
                  href={`/api/modules/docman/documents/${r.currentSdbId}?download=1`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary underline-offset-2 hover:underline"
                >
                  SDB öffnen
                </a>
              ) : (
                <span className="text-muted-foreground">—</span>
              )}
              {r.sdbStand && (
                <div className="text-[0.6875rem] text-muted-foreground">
                  Stand {r.sdbStand}
                </div>
              )}
            </TableCell>
            {(canEdit || canDelete) && (
              <TableCell className="text-right print:hidden">
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button variant="ghost" size="icon-sm" title="Aktionen">
                        <MoreHorizontal />
                      </Button>
                    }
                  />
                  <DropdownMenuContent align="end">
                    {canEdit && (
                      <DropdownMenuItem onClick={() => onEdit(r)}>
                        <Pencil />
                        Bearbeiten
                      </DropdownMenuItem>
                    )}
                    {canDelete && (
                      <DropdownMenuItem
                        variant="destructive"
                        onClick={() => onDelete(r)}
                      >
                        <Trash2 />
                        Löschen
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
