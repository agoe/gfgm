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
import type { GhsPiktogramm, Signalwort } from "@/db/schema";

export type StammRow = {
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

type Props = {
  rows: StammRow[];
  canEdit: boolean;
  onEdit: (row: StammRow) => void;
  onDelete: (row: StammRow) => void;
};

export function StammTable({ rows, canEdit, onEdit, onDelete }: Props) {
  if (rows.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-border p-6 text-center text-xs/relaxed text-muted-foreground">
        Keine Katalogeinträge vorhanden.
      </p>
    );
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Bezeichnung</TableHead>
          <TableHead>CAS / EG</TableHead>
          <TableHead>Piktogramme</TableHead>
          <TableHead>H-Sätze</TableHead>
          <TableHead>P-Sätze</TableHead>
          <TableHead>Gefahrenklassen</TableHead>
          {canEdit && (
            <TableHead className="w-20 text-right">Aktionen</TableHead>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.id}>
            <TableCell>
              <div className="font-medium">{r.bezeichnung}</div>
              {r.signalwort && (
                <Badge variant="destructive" className="mt-1 text-[0.6rem]">
                  {r.signalwort}
                </Badge>
              )}
            </TableCell>
            <TableCell>
              <div className="text-[0.6875rem]">
                {r.casNummer ?? <span className="text-muted-foreground">—</span>}
              </div>
              {r.egNummer && (
                <div className="text-[0.6875rem] text-muted-foreground">
                  EG {r.egNummer}
                </div>
              )}
            </TableCell>
            <TableCell>
              <GhsPictogramList codes={r.piktogramme} size={20} />
            </TableCell>
            <TableCell>
              {r.hSaetze.length === 0 ? (
                <span className="text-muted-foreground">—</span>
              ) : (
                <div className="flex max-w-48 flex-wrap gap-1">
                  {r.hSaetze.map((h) => (
                    <Badge key={h} variant="outline" className="text-[0.6rem]">
                      {h}
                    </Badge>
                  ))}
                </div>
              )}
            </TableCell>
            <TableCell>
              {r.pSaetze.length === 0 ? (
                <span className="text-muted-foreground">—</span>
              ) : (
                <div className="flex max-w-48 flex-wrap gap-1">
                  {r.pSaetze.map((p) => (
                    <Badge key={p} variant="outline" className="text-[0.6rem]">
                      {p}
                    </Badge>
                  ))}
                </div>
              )}
            </TableCell>
            <TableCell className="text-[0.6875rem] text-muted-foreground">
              {r.gefahrenklassen ?? "—"}
            </TableCell>
            {canEdit && (
              <TableCell className="text-right">
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button variant="ghost" size="icon-sm" title="Aktionen">
                        <MoreHorizontal />
                      </Button>
                    }
                  />
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => onEdit(r)}>
                      <Pencil />
                      Bearbeiten
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => onDelete(r)}
                    >
                      <Trash2 />
                      Löschen
                    </DropdownMenuItem>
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
