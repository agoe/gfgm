"use client";

/**
 * GefahrstoffFormDialog — create/edit a per-tenant Gefahrstoff inventory row.
 *
 * Layout: shadcn `<Field>` family for accessible field rendering + error
 * surfacing. Validation: client runs the SAME Zod schema
 * (`GefahrstoffInputSchema`) the server uses, before submitting — issues
 * are mapped per-field and rendered via `<FieldError>`. Server is still the
 * source of truth and surfaces any 400-with-issues as fallback.
 */
import { useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { DocumentPicker } from "@/components/modules/gfgm/document-picker";
import {
  StammPicker,
  type StammRow,
} from "@/components/modules/gfgm/stamm-picker";
import {
  MENGENBEREICH_VALUES,
  type Mengenbereich,
} from "@/db/schema";
import { issuesByField, type FieldIssueMap } from "@/lib/core/form-errors";
import { MENGENBEREICH_LABELS } from "@/lib/modules/gfgm/labels";
import { GefahrstoffInputSchema } from "@/lib/modules/gfgm/validators";

import type { GefahrstoffRow } from "./gefahrstoff-table";

export type ArbeitsbereichOption = {
  id: string;
  name: string;
  standortName: string | null;
  abteilungName: string | null;
};

type FormState = {
  stamm: StammRow | null;
  handelsname: string;
  hersteller: string;
  lagerort: string;
  mengenbereich: Mengenbereich;
  currentSdbId: string | null;
  sdbStand: string;
  notizen: string;
  arbeitsbereichIds: string[];
};

const EMPTY_FORM: FormState = {
  stamm: null,
  handelsname: "",
  hersteller: "",
  lagerort: "",
  mengenbereich: "lt_1",
  currentSdbId: null,
  sdbStand: "",
  notizen: "",
  arbeitsbereichIds: [],
};

function rowToForm(row: GefahrstoffRow): FormState {
  return {
    stamm: row.stamm,
    handelsname: row.handelsname ?? "",
    hersteller: row.hersteller ?? "",
    lagerort: row.lagerort ?? "",
    mengenbereich: row.mengenbereich,
    currentSdbId: row.currentSdbId,
    sdbStand: row.sdbStand ?? "",
    notizen: row.notizen ?? "",
    arbeitsbereichIds: row.arbeitsbereiche.map((a) => a.id),
  };
}

function buildPayload(form: FormState) {
  return {
    stammId: form.stamm?.id ?? "",
    handelsname: form.handelsname.trim() || null,
    hersteller: form.hersteller.trim() || null,
    lagerort: form.lagerort.trim() || null,
    mengenbereich: form.mengenbereich,
    currentSdbId: form.currentSdbId,
    sdbStand: form.sdbStand || null,
    notizen: form.notizen.trim() || null,
    arbeitsbereichIds: form.arbeitsbereichIds,
  };
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: GefahrstoffRow | null;
  arbeitsbereiche: ArbeitsbereichOption[];
  onSaved: () => void;
};

export function GefahrstoffFormDialog(props: Props) {
  // Re-mount the body on switch between create/edit/different edit target.
  // Lazy useState initialiser + render key avoids a syncing useEffect.
  const bodyKey = props.editing?.id ?? "new";
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      {props.open && <GefahrstoffFormBody key={bodyKey} {...props} />}
    </Dialog>
  );
}

function GefahrstoffFormBody({
  onOpenChange,
  editing,
  arbeitsbereiche,
  onSaved,
}: Props) {
  const [form, setForm] = useState<FormState>(() =>
    editing ? rowToForm(editing) : EMPTY_FORM,
  );
  const [errors, setErrors] = useState<FieldIssueMap>({});
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);

  function toggleArbeitsbereich(id: string) {
    setForm((f) => ({
      ...f,
      arbeitsbereichIds: f.arbeitsbereichIds.includes(id)
        ? f.arbeitsbereichIds.filter((x) => x !== id)
        : [...f.arbeitsbereichIds, id],
    }));
  }

  async function save() {
    const payload = buildPayload(form);
    const parsed = GefahrstoffInputSchema.safeParse(payload);
    if (!parsed.success) {
      setErrors(issuesByField(parsed.error));
      toast.error("Bitte Eingaben prüfen.");
      formRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setErrors({});
    setBusy(true);
    const url = editing
      ? `/api/modules/gfgm/gefahrstoffe/${editing.id}`
      : `/api/modules/gfgm/gefahrstoffe`;
    const method = editing ? "PUT" : "POST";
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      if (res.ok) {
        toast.success(editing ? "Aktualisiert." : "Angelegt.");
        onOpenChange(false);
        onSaved();
      } else {
        const data = await res.json().catch(() => ({}));
        if (res.status === 403) toast.error(data.detail || "Keine Berechtigung.");
        else if (res.status === 409) toast.error(data.detail || "Konflikt.");
        else if (res.status === 400 && Array.isArray(data.issues)) {
          const next: FieldIssueMap = {};
          for (const issue of data.issues) {
            const key = String(issue.path?.[0] ?? "_root");
            if (!next[key]) next[key] = [];
            next[key].push({ message: issue.message });
          }
          setErrors(next);
          toast.error("Eingaben ungültig.");
        } else toast.error(data.detail || `Speichern fehlgeschlagen (${res.status}).`);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <DialogContent className="max-w-2xl sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>
          {editing ? "Gefahrstoff bearbeiten" : "Neuer Gefahrstoff"}
        </DialogTitle>
        <DialogDescription>
          Stoff aus dem Katalog wählen — Einstufung wird automatisch übernommen.
        </DialogDescription>
      </DialogHeader>

      <div ref={formRef} className="max-h-[70vh] space-y-4 overflow-y-auto px-1 py-2">
        <FieldSet>
          <FieldLegend variant="label">1. Stoff aus Katalog</FieldLegend>
          <Field data-invalid={!!errors.stammId}>
            <StammPicker
              value={form.stamm}
              onChange={(s) => setForm((f) => ({ ...f, stamm: s }))}
            />
            <FieldError errors={errors.stammId} />
          </Field>
        </FieldSet>

        <FieldSeparator />

        <FieldSet>
          <FieldLegend variant="label">2. Bestellung &amp; Lagerung</FieldLegend>
          <FieldGroup>
            <div className="grid grid-cols-2 gap-3">
              <Field data-invalid={!!errors.handelsname}>
                <FieldLabel htmlFor="gs-handelsname">Handelsname</FieldLabel>
                <Input
                  id="gs-handelsname"
                  value={form.handelsname}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, handelsname: e.target.value }))
                  }
                  placeholder="optional"
                  aria-invalid={!!errors.handelsname}
                />
                <FieldError errors={errors.handelsname} />
              </Field>
              <Field data-invalid={!!errors.hersteller}>
                <FieldLabel htmlFor="gs-hersteller">Hersteller</FieldLabel>
                <Input
                  id="gs-hersteller"
                  value={form.hersteller}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, hersteller: e.target.value }))
                  }
                  placeholder="optional"
                  aria-invalid={!!errors.hersteller}
                />
                <FieldError errors={errors.hersteller} />
              </Field>
              <Field data-invalid={!!errors.lagerort}>
                <FieldLabel htmlFor="gs-lagerort">Lagerort</FieldLabel>
                <Input
                  id="gs-lagerort"
                  value={form.lagerort}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, lagerort: e.target.value }))
                  }
                  placeholder="z. B. Lager A · Regal 3"
                  aria-invalid={!!errors.lagerort}
                />
                <FieldError errors={errors.lagerort} />
              </Field>
              <Field data-invalid={!!errors.mengenbereich}>
                <FieldLabel htmlFor="gs-mengenbereich">Mengenbereich *</FieldLabel>
                <Select
                  value={form.mengenbereich}
                  onValueChange={(v) =>
                    setForm((f) => ({
                      ...f,
                      mengenbereich: (v ?? "lt_1") as Mengenbereich,
                    }))
                  }
                >
                  <SelectTrigger id="gs-mengenbereich" className="w-full">
                    <SelectValue>
                      {(v: string) =>
                        MENGENBEREICH_LABELS[v as Mengenbereich] ?? v
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {MENGENBEREICH_VALUES.map((v) => (
                      <SelectItem key={v} value={v}>
                        {MENGENBEREICH_LABELS[v]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError errors={errors.mengenbereich} />
              </Field>
            </div>
          </FieldGroup>
        </FieldSet>

        <FieldSeparator />

        <FieldSet>
          <FieldLegend variant="label">3. Arbeitsbereiche</FieldLegend>
          {arbeitsbereiche.length === 0 ? (
            <FieldDescription>
              Noch keine Arbeitsbereiche angelegt — siehe Seitenleiste.
            </FieldDescription>
          ) : (
            <Field data-invalid={!!errors.arbeitsbereichIds}>
              <ul className="grid grid-cols-2 gap-1">
                {arbeitsbereiche.map((a) => {
                  const checked = form.arbeitsbereichIds.includes(a.id);
                  return (
                    <li
                      key={a.id}
                      className="flex items-center gap-2 rounded-md border border-border bg-input/20 px-2 py-1"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => toggleArbeitsbereich(a.id)}
                      />
                      <div className="flex-1 text-xs/relaxed">
                        <div className="font-medium">{a.name}</div>
                        {(a.standortName || a.abteilungName) && (
                          <div className="text-muted-foreground">
                            {[a.standortName, a.abteilungName]
                              .filter(Boolean)
                              .join(" · ")}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
              <FieldError errors={errors.arbeitsbereichIds} />
            </Field>
          )}
        </FieldSet>

        <FieldSeparator />

        <FieldSet>
          <FieldLegend variant="label">4. Sicherheitsdatenblatt (SDB)</FieldLegend>
          <FieldGroup>
            <Field data-invalid={!!errors.currentSdbId}>
              <DocumentPicker
                kind="gefahrstoff_sdb"
                subjectId={editing?.id ?? null}
                value={form.currentSdbId}
                onChange={(id, doc) =>
                  setForm((f) => ({
                    ...f,
                    currentSdbId: id,
                    sdbStand:
                      f.sdbStand ||
                      doc?.documentDate ||
                      new Date().toISOString().slice(0, 10),
                  }))
                }
                helperText="PDF des SDB hochladen oder vorhandenes Dokument verlinken."
              />
              <FieldError errors={errors.currentSdbId} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field data-invalid={!!errors.sdbStand}>
                <FieldLabel htmlFor="gs-sdb-stand">SDB-Stand (Datum)</FieldLabel>
                <Input
                  id="gs-sdb-stand"
                  type="date"
                  value={form.sdbStand}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, sdbStand: e.target.value }))
                  }
                  aria-invalid={!!errors.sdbStand}
                />
                <FieldError errors={errors.sdbStand} />
              </Field>
            </div>
          </FieldGroup>
        </FieldSet>

        <FieldSeparator />

        <Field data-invalid={!!errors.notizen}>
          <FieldLabel htmlFor="gs-notizen">Notizen</FieldLabel>
          <Textarea
            id="gs-notizen"
            value={form.notizen}
            onChange={(e) =>
              setForm((f) => ({ ...f, notizen: e.target.value }))
            }
            rows={3}
            aria-invalid={!!errors.notizen}
          />
          <FieldError errors={errors.notizen} />
        </Field>
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
          Abbrechen
        </Button>
        <Button onClick={save} disabled={busy}>
          {busy ? "Speichert …" : "Speichern"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
