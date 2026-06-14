"use client";

/**
 * GefahrstoffFormDialog — create/edit a per-tenant Gefahrstoff inventory row.
 *
 * Layout: shadcn `<Field>` family for accessible field rendering + error
 * surfacing. Section grouping uses plain <section> + <h3> (not <FieldSet>),
 * to avoid the grey separator-bar overlap on section headings.
 *
 * Validation: client runs the SAME Zod schema (`GefahrstoffInputSchema`)
 * the server uses, before submitting — issues are mapped per-field and
 * rendered via `<FieldError>`. Server is still the source of truth and
 * surfaces any 400-with-issues as fallback.
 *
 * SDB lifecycle: the DocumentPicker eager-persists every upload and every
 * delete via PATCH /api/modules/gfgm/gefahrstoffe/[id]/sdb — those changes
 * don't wait for the user to click "Speichern". Gated on isFormValid +
 * editing (no SDB attach to unsaved Gefahrstoffe).
 */
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useSWRConfig } from "swr";

import { DocumentPicker } from "@/components/modules/gfgm/document-picker";
import {
  StammPicker,
  type StammRow,
} from "@/components/modules/gfgm/stamm-picker";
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
  FieldLabel,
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
import { MENGENBEREICH_VALUES, type Mengenbereich } from "@/db/schema";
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
  const { mutate } = useSWRConfig();
  const [form, setForm] = useState<FormState>(() =>
    editing ? rowToForm(editing) : EMPTY_FORM,
  );
  const [errors, setErrors] = useState<FieldIssueMap>({});
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);

  // Memoized validity check — same schema the server runs on PUT. Gates
  // SDB upload/delete: the picker is only enabled when the form payload
  // would round-trip cleanly.
  const isFormValid = useMemo(
    () => GefahrstoffInputSchema.safeParse(buildPayload(form)).success,
    [form],
  );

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
        if (res.status === 403)
          toast.error(data.detail || "Keine Berechtigung.");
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
        } else
          toast.error(data.detail || `Speichern fehlgeschlagen (${res.status}).`);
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

      <div
        ref={formRef}
        className="max-h-[70vh] space-y-6 overflow-y-auto px-1 py-2"
      >
        {/* ──────────────────────────── Section 1: Stoff aus Katalog */}
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-foreground">
            1. Stoff aus Katalog
          </h3>
          <Field data-invalid={!!errors.stammId}>
            <StammPicker
              value={form.stamm}
              onChange={(s) => setForm((f) => ({ ...f, stamm: s }))}
            />
            <FieldError errors={errors.stammId} />
          </Field>
        </section>

        {/* ──────────────────────────── Section 2: Bestellung & Lagerung */}
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-foreground">
            2. Bestellung &amp; Lagerung
          </h3>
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
        </section>

        {/* ──────────────────────────── Section 3: Arbeitsbereiche */}
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-foreground">
            3. Arbeitsbereiche
          </h3>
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
        </section>

        {/* ──────────────────────────── Section 4: SDB */}
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-foreground">
            4. Sicherheitsdatenblatt (SDB)
          </h3>
          <Field data-invalid={!!errors.currentSdbId}>
            <DocumentPicker
              kind="gefahrstoff_sdb"
              subjectId={editing?.id ?? null}
              value={form.currentSdbId}
              disabled={!editing || !isFormValid}
              disabledReason={
                !editing
                  ? "Erst Gefahrstoff speichern, dann SDB hochladen."
                  : !isFormValid
                    ? "Bitte zuerst alle Pflichtfelder ausfüllen."
                    : undefined
              }
              onPersist={async (newId) => {
                if (!editing) {
                  throw new Error("Kein Gefahrstoff zum Aktualisieren.");
                }
                const res = await fetch(
                  `/api/modules/gfgm/gefahrstoffe/${editing.id}/sdb`,
                  {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ sdbId: newId }),
                  },
                );
                if (!res.ok) {
                  const data = await res.json().catch(() => ({}));
                  throw new Error(
                    data.detail || `PATCH fehlgeschlagen (${res.status})`,
                  );
                }
                // Reflect persisted change locally so the picker re-renders
                // its linked state with the new id; refresh the list view's
                // SWR cache so the table reflects the new SDB linkage.
                setForm((f) => ({ ...f, currentSdbId: newId }));
                mutate("/api/modules/gfgm/gefahrstoffe");
              }}
              helperText="PDF des SDB hochladen — wird sofort gespeichert."
            />
            <FieldError errors={errors.currentSdbId} />
          </Field>
        </section>

        {/* ──────────────────────────── Notizen */}
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-foreground">Notizen</h3>
          <Field data-invalid={!!errors.notizen}>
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
        </section>
      </div>

      <DialogFooter>
        <Button
          variant="outline"
          onClick={() => onOpenChange(false)}
          disabled={busy}
        >
          Abbrechen
        </Button>
        <Button onClick={save} disabled={busy}>
          {busy ? "Speichert …" : "Speichern"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
