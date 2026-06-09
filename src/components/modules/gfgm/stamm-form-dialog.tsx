"use client";

/**
 * Edit/create form for a Gefahrstoff-Stamm catalog entry.
 *
 * Platform-admin only — the API enforces this, but the page that mounts
 * this dialog also gates the entry points.
 *
 * Validation: runs the SAME Zod schema (GefahrstoffStammInputSchema) that
 * the server uses, before the request is sent. Issues are mapped per-field
 * and rendered with shadcn <FieldError>. The server still validates and
 * surfaces 400-with-issues if anything sneaks through.
 */
import { X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import {
  GhsPictogram,
  pictogramLabel,
} from "@/components/modules/gfgm/ghs-pictogram";
import {
  GHS_PIKTOGRAMME,
  SIGNALWORT_VALUES,
  type GhsPiktogramm,
  type Signalwort,
} from "@/db/schema";
import { issuesByField, type FieldIssueMap } from "@/lib/core/form-errors";
import { GefahrstoffStammInputSchema } from "@/lib/modules/gfgm/validators";

import type { StammRow } from "./stamm-table";

type FormState = {
  bezeichnung: string;
  casNummer: string;
  egNummer: string;
  signalwort: "" | Signalwort;
  piktogramme: GhsPiktogramm[];
  hSaetze: string[];
  pSaetze: string[];
  gefahrenklassen: string;
};

const EMPTY: FormState = {
  bezeichnung: "",
  casNummer: "",
  egNummer: "",
  signalwort: "",
  piktogramme: [],
  hSaetze: [],
  pSaetze: [],
  gefahrenklassen: "",
};

function rowToForm(r: StammRow): FormState {
  return {
    bezeichnung: r.bezeichnung,
    casNummer: r.casNummer ?? "",
    egNummer: r.egNummer ?? "",
    signalwort: (r.signalwort as "" | Signalwort) ?? "",
    piktogramme: r.piktogramme,
    hSaetze: r.hSaetze,
    pSaetze: r.pSaetze,
    gefahrenklassen: r.gefahrenklassen ?? "",
  };
}

function buildPayload(form: FormState) {
  return {
    bezeichnung: form.bezeichnung.trim(),
    casNummer: form.casNummer.trim() || null,
    egNummer: form.egNummer.trim() || null,
    signalwort: form.signalwort || null,
    piktogramme: form.piktogramme,
    hSaetze: form.hSaetze,
    pSaetze: form.pSaetze,
    gefahrenklassen: form.gefahrenklassen.trim() || null,
  };
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: StammRow | null;
  onSaved: () => void;
};

export function StammFormDialog(props: Props) {
  const bodyKey = props.editing?.id ?? "new";
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      {props.open && <StammFormBody key={bodyKey} {...props} />}
    </Dialog>
  );
}

function StammFormBody({ onOpenChange, editing, onSaved }: Props) {
  const [form, setForm] = useState<FormState>(() =>
    editing ? rowToForm(editing) : EMPTY,
  );
  const [errors, setErrors] = useState<FieldIssueMap>({});
  const [busy, setBusy] = useState(false);
  const [hInput, setHInput] = useState("");
  const [pInput, setPInput] = useState("");
  const hRef = useRef<HTMLInputElement>(null);
  const pRef = useRef<HTMLInputElement>(null);

  function togglePiktogramm(code: GhsPiktogramm) {
    setForm((f) => ({
      ...f,
      piktogramme: f.piktogramme.includes(code)
        ? f.piktogramme.filter((c) => c !== code)
        : [...f.piktogramme, code],
    }));
  }

  function addCode(
    raw: string,
    pattern: RegExp,
    list: string[],
    setList: (xs: string[]) => void,
    setInput: (s: string) => void,
    ref: React.RefObject<HTMLInputElement | null>,
    errorMsg: string,
  ) {
    const v = raw.trim().toUpperCase();
    if (!v) return;
    if (!pattern.test(v)) {
      toast.error(errorMsg);
      return;
    }
    if (list.includes(v)) return;
    setList([...list, v]);
    setInput("");
    ref.current?.focus();
  }

  function addHSatz() {
    addCode(
      hInput,
      /^(EU)?H\d{3,4}[A-Z]?$/,
      form.hSaetze,
      (xs) => setForm((f) => ({ ...f, hSaetze: xs })),
      setHInput,
      hRef,
      "Format z. B. H225 oder EUH210.",
    );
  }
  function addPSatz() {
    addCode(
      pInput,
      /^P\d{3}(\+P\d{3})*[A-Z]?$/,
      form.pSaetze,
      (xs) => setForm((f) => ({ ...f, pSaetze: xs })),
      setPInput,
      pRef,
      "Format z. B. P210 oder P301+P310.",
    );
  }

  async function save() {
    const payload = buildPayload(form);
    // Client-side validation with the exact schema the server uses.
    const parsed = GefahrstoffStammInputSchema.safeParse(payload);
    if (!parsed.success) {
      setErrors(issuesByField(parsed.error));
      toast.error("Bitte Eingaben prüfen.");
      return;
    }
    setErrors({});
    setBusy(true);
    const url = editing
      ? `/api/modules/gfgm/stamm/${editing.id}`
      : `/api/modules/gfgm/stamm`;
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
          // Defense in depth — surface any server-side Zod issues as field errors.
          const next: FieldIssueMap = {};
          for (const issue of data.issues) {
            const key = String(issue.path?.[0] ?? "_root");
            if (!next[key]) next[key] = [];
            next[key].push({ message: issue.message });
          }
          setErrors(next);
          toast.error("Eingaben ungültig.");
        } else toast.error(data.detail || `Fehler (${res.status}).`);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <DialogContent className="max-w-2xl sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>
          {editing ? "Katalog-Eintrag bearbeiten" : "Neuer Katalog-Eintrag"}
        </DialogTitle>
        <DialogDescription>
          Stammdaten gelten global für alle Mandanten.
        </DialogDescription>
      </DialogHeader>

      <div className="max-h-[70vh] space-y-4 overflow-y-auto px-1 py-2">
        <FieldSet>
          <FieldLegend variant="label">Identifikation</FieldLegend>
          <FieldGroup>
            <Field data-invalid={!!errors.bezeichnung}>
              <FieldLabel htmlFor="stamm-bezeichnung">Bezeichnung *</FieldLabel>
              <Input
                id="stamm-bezeichnung"
                value={form.bezeichnung}
                onChange={(e) =>
                  setForm((f) => ({ ...f, bezeichnung: e.target.value }))
                }
                placeholder="z. B. Aceton"
                aria-invalid={!!errors.bezeichnung}
              />
              <FieldError errors={errors.bezeichnung} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field data-invalid={!!errors.casNummer}>
                <FieldLabel htmlFor="stamm-cas">CAS-Nummer</FieldLabel>
                <Input
                  id="stamm-cas"
                  value={form.casNummer}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, casNummer: e.target.value }))
                  }
                  placeholder="z. B. 67-64-1"
                  aria-invalid={!!errors.casNummer}
                />
                <FieldError errors={errors.casNummer} />
              </Field>
              <Field data-invalid={!!errors.egNummer}>
                <FieldLabel htmlFor="stamm-eg">EG-Nummer</FieldLabel>
                <Input
                  id="stamm-eg"
                  value={form.egNummer}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, egNummer: e.target.value }))
                  }
                  placeholder="z. B. 200-662-2"
                  aria-invalid={!!errors.egNummer}
                />
                <FieldError errors={errors.egNummer} />
              </Field>
            </div>
          </FieldGroup>
        </FieldSet>

        <FieldSeparator />

        <FieldSet>
          <FieldLegend variant="label">Einstufung</FieldLegend>
          <FieldGroup>
            <Field data-invalid={!!errors.piktogramme}>
              <FieldLabel>Gefahrenpiktogramme</FieldLabel>
              <div className="grid grid-cols-9 gap-1.5">
                {GHS_PIKTOGRAMME.map((code) => {
                  const active = form.piktogramme.includes(code);
                  return (
                    <button
                      type="button"
                      key={code}
                      onClick={() => togglePiktogramm(code)}
                      title={pictogramLabel(code)}
                      className={
                        "flex flex-col items-center gap-0.5 rounded-md border p-1 transition-colors " +
                        (active
                          ? "border-primary bg-primary/10"
                          : "border-border bg-input/20 opacity-60 hover:opacity-100")
                      }
                    >
                      <GhsPictogram code={code} size={32} />
                      <span className="text-[0.625rem] font-medium">{code}</span>
                    </button>
                  );
                })}
              </div>
              <FieldError errors={errors.piktogramme} />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field data-invalid={!!errors.signalwort}>
                <FieldLabel htmlFor="stamm-signalwort">Signalwort</FieldLabel>
                <Select
                  value={form.signalwort || "_none"}
                  onValueChange={(v) =>
                    setForm((f) => ({
                      ...f,
                      signalwort: v === "_none" ? "" : (v as Signalwort),
                    }))
                  }
                >
                  <SelectTrigger id="stamm-signalwort" className="w-full">
                    <SelectValue>
                      {(v: string) =>
                        v === "_none" || !v ? "— keins —" : v
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="_none">— keins —</SelectItem>
                    {SIGNALWORT_VALUES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError errors={errors.signalwort} />
              </Field>
              <Field data-invalid={!!errors.gefahrenklassen}>
                <FieldLabel htmlFor="stamm-gefahrenklassen">
                  Gefahrenklassen / -kategorien
                </FieldLabel>
                <Input
                  id="stamm-gefahrenklassen"
                  value={form.gefahrenklassen}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      gefahrenklassen: e.target.value,
                    }))
                  }
                  placeholder="z. B. Flam. Liq. 2; Eye Irrit. 2"
                  aria-invalid={!!errors.gefahrenklassen}
                />
                <FieldError errors={errors.gefahrenklassen} />
              </Field>
            </div>

            <Field data-invalid={!!errors.hSaetze}>
              <FieldLabel htmlFor="stamm-h-input">H-Sätze</FieldLabel>
              <div className="flex flex-wrap items-center gap-1.5">
                {form.hSaetze.map((code) => (
                  <Badge
                    key={code}
                    variant="secondary"
                    className="gap-1 py-0.5 pr-1"
                  >
                    {code}
                    <button
                      type="button"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          hSaetze: f.hSaetze.filter((c) => c !== code),
                        }))
                      }
                      className="rounded-sm hover:bg-muted-foreground/20"
                    >
                      <X className="size-2.5" />
                    </button>
                  </Badge>
                ))}
                <Input
                  id="stamm-h-input"
                  ref={hRef}
                  className="h-6 w-28"
                  placeholder="H225"
                  value={hInput}
                  onChange={(e) => setHInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      addHSatz();
                    }
                  }}
                  onBlur={addHSatz}
                />
              </div>
              <FieldError errors={errors.hSaetze} />
            </Field>

            <Field data-invalid={!!errors.pSaetze}>
              <FieldLabel htmlFor="stamm-p-input">P-Sätze</FieldLabel>
              <div className="flex flex-wrap items-center gap-1.5">
                {form.pSaetze.map((code) => (
                  <Badge
                    key={code}
                    variant="secondary"
                    className="gap-1 py-0.5 pr-1"
                  >
                    {code}
                    <button
                      type="button"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          pSaetze: f.pSaetze.filter((c) => c !== code),
                        }))
                      }
                      className="rounded-sm hover:bg-muted-foreground/20"
                    >
                      <X className="size-2.5" />
                    </button>
                  </Badge>
                ))}
                <Input
                  id="stamm-p-input"
                  ref={pRef}
                  className="h-6 w-32"
                  placeholder="P210 oder P301+P310"
                  value={pInput}
                  onChange={(e) => setPInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      addPSatz();
                    }
                  }}
                  onBlur={addPSatz}
                />
              </div>
              <FieldError errors={errors.pSaetze} />
            </Field>
          </FieldGroup>
        </FieldSet>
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
