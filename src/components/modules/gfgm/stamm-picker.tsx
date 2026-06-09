"use client";

/**
 * StammPicker — combobox search-and-select over the global Stamm catalog.
 *
 * Uses shadcn `Command` (cmdk) inside a Popover-like layout for arrow-key
 * navigation and accessible listbox semantics. Server-side filtering is on
 * (we pass the search string to the API and disable cmdk's local filter),
 * so the list shown is exactly what the server returned.
 *
 * Selected state is held by the parent; this component just emits a single
 * `onChange(stamm)` per click/Enter.
 */
import { Check, FileSearch } from "lucide-react";
import { useState } from "react";
import useSWR from "swr";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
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

const fetcher = (url: string) => fetch(url).then((r) => r.json());

type Props = {
  value: StammRow | null;
  onChange: (s: StammRow | null) => void;
};

export function StammPicker({ value, onChange }: Props) {
  const [search, setSearch] = useState("");
  const [browsing, setBrowsing] = useState(value === null);

  const query = search.trim();
  const swrKey = browsing
    ? `/api/modules/gfgm/stamm${query ? `?q=${encodeURIComponent(query)}` : ""}`
    : null;
  const { data, isLoading } = useSWR<{ stamm: StammRow[] }>(swrKey, fetcher);
  const rows = data?.stamm ?? [];

  if (value && !browsing) {
    return (
      <div className="space-y-2 rounded-md border border-border bg-input/20 p-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium">{value.bezeichnung}</span>
              {value.casNummer && (
                <span className="text-[0.6875rem] text-muted-foreground">
                  CAS {value.casNummer}
                </span>
              )}
              {value.egNummer && (
                <span className="text-[0.6875rem] text-muted-foreground">
                  EG {value.egNummer}
                </span>
              )}
            </div>
            <GhsPictogramList codes={value.piktogramme} size={22} />
            <div className="flex flex-wrap gap-1">
              {value.signalwort && (
                <Badge variant="destructive" className="text-[0.6rem]">
                  {value.signalwort}
                </Badge>
              )}
              {value.hSaetze.map((h) => (
                <Badge key={h} variant="outline" className="text-[0.6rem]">
                  {h}
                </Badge>
              ))}
            </div>
            {value.gefahrenklassen && (
              <div className="text-[0.6875rem] text-muted-foreground">
                {value.gefahrenklassen}
              </div>
            )}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setBrowsing(true);
              setSearch("");
            }}
          >
            Auswahl ändern
          </Button>
        </div>
      </div>
    );
  }

  return (
    <Command
      shouldFilter={false}
      className="rounded-md border border-border"
    >
      <CommandInput
        placeholder="Suche nach Bezeichnung oder CAS-Nummer …"
        value={search}
        onValueChange={setSearch}
      />
      <CommandList>
        {isLoading ? (
          <div className="px-2 py-3 text-xs/relaxed text-muted-foreground">
            Lädt …
          </div>
        ) : rows.length === 0 ? (
          <CommandEmpty>
            <div className="flex flex-col items-center gap-1.5 py-4">
              <FileSearch className="size-4 text-muted-foreground" />
              <p className="text-xs/relaxed text-muted-foreground">
                Keine Treffer.
              </p>
              <p className="text-[0.6875rem] text-muted-foreground">
                Stoff fehlt im Katalog? Plattform-Admin kontaktieren.
              </p>
            </div>
          </CommandEmpty>
        ) : (
          rows.map((r) => {
            const isSelected = value?.id === r.id;
            return (
              <CommandItem
                key={r.id}
                value={r.id}
                onSelect={() => {
                  onChange(r);
                  setBrowsing(false);
                  setSearch("");
                }}
              >
                {isSelected && <Check className="size-3 text-primary" />}
                <div className="flex-1 min-w-0">
                  <div className="truncate font-medium">{r.bezeichnung}</div>
                  <div className="truncate text-muted-foreground text-[0.6875rem]">
                    {[r.casNummer && `CAS ${r.casNummer}`, r.signalwort]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </div>
                </div>
                <GhsPictogramList codes={r.piktogramme} size={14} />
              </CommandItem>
            );
          })
        )}
      </CommandList>
    </Command>
  );
}
