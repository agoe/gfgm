"use client";

/**
 * DocumentPicker — eager-persisting uploader for DocMan documents.
 *
 * IMPORTANT — behavior change vs. the previous version:
 *
 *   Upload and clear are now PERSISTED IMMEDIATELY via the `onPersist`
 *   callback. They no longer wait for the parent form's "Speichern" click.
 *   Rationale: if the user closes the form or cancels after uploading, we
 *   must NOT leave an orphan in DocMan with no Gefahrstoff referring to it.
 *
 *   The picker is generic — it doesn't know about Gefahrstoff. The parent
 *   provides `onPersist(newDocumentId | null)` which writes the change to
 *   the parent's backing record (e.g. PATCH .../gefahrstoffe/:id/sdb).
 *   If `onPersist` throws, the picker cleans up the just-uploaded doc in
 *   DocMan (no orphans on persistence failure).
 *
 * Validation rules:
 *   - Title and Stand (Datum) are REQUIRED before upload is allowed.
 *   - Upload/clear are blocked when the parent sets `disabled=true`.
 *   - Upload/clear are blocked when `subjectId` is null (no record yet).
 *   - Delete shows a confirmation dialog via `useConfirm()`.
 *
 * Designed to be COPIED into other modules' component trees rather than
 * imported across module boundaries (ESLint enforces no cross-module imports).
 */
import { ExternalLink, FileText, Lock, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import useSWR from "swr";

import { useConfirm } from "@/components/core/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export type DocumentSummary = {
  id: string;
  kind: string;
  subjectId: string | null;
  title: string;
  description: string | null;
  documentDate: string | null;
  filename: string;
  mimeType: string;
  sizeBytes: string;
  createdAt: string;
  /** Optional: deep link into DocMan's UI (added by GFGM proxy). */
  docmanUrl?: string | null;
};

type Props = {
  /** Document kind tag, e.g. "gefahrstoff_sdb" */
  kind: string;
  /**
   * ID of the owning record (e.g. gefahrstoff.id). Null = no saved record
   * yet → picker shows a disabled state with an explanatory message.
   */
  subjectId: string | null;
  /** Currently-linked document id, or null. */
  value: string | null;
  /**
   * Called AFTER successful upload OR clear, to persist the change to the
   * caller's backing record. Picker passes the NEW document id (or null
   * for clear). Must THROW on persistence failure — picker will then
   * clean up the just-uploaded doc in DocMan.
   */
  onPersist: (newDocumentId: string | null) => Promise<void>;
  /**
   * Set to true when the parent form is in an invalid state (missing
   * required fields, etc.). Picker disables upload + clear with the
   * reason shown inline.
   */
  disabled?: boolean;
  /** Shown to the user when the picker is disabled. */
  disabledReason?: string;
  /** Helper text shown in the empty state. */
  helperText?: string;
};

const fetcher = (url: string) => fetch(url).then((r) => r.json());

/** Fire-and-forget DocMan delete. Logs on failure, never throws. */
async function tryDeleteRemote(id: string): Promise<void> {
  try {
    const res = await fetch(`/api/modules/docman/documents/${id}`, {
      method: "DELETE",
    });
    if (!res.ok && res.status !== 404) {
      console.warn(
        `DocMan delete returned ${res.status} for doc ${id} — leaving orphan in DocMan.`,
      );
    }
  } catch (err) {
    console.warn(`DocMan delete failed for doc ${id}:`, err);
  }
}

export function DocumentPicker({
  kind,
  subjectId,
  value,
  onPersist,
  disabled,
  disabledReason,
  helperText,
}: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [docDate, setDocDate] = useState("");
  const [title, setTitle] = useState("");
  const [showValidation, setShowValidation] = useState(false);
  const confirm = useConfirm();

  const { data: docData } = useSWR<{ document: DocumentSummary | null }>(
    value ? `/api/modules/docman/documents/${value}` : null,
    fetcher,
  );
  const current = docData?.document ?? null;

  // Combine the two block sources. subjectId=null is a hard block (no record
  // to persist to). `disabled` is a soft block from the parent (form invalid).
  const hardBlocked = !subjectId;
  const blocked = hardBlocked || !!disabled;
  const blockedReason =
    hardBlocked
      ? "Erst Gefahrstoff speichern, dann SDB hochladen."
      : disabledReason;

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;

    // Defensive — should never trigger since the button is disabled, but
    // guard against drag-drop bypass or programmatic clicks.
    if (blocked) {
      if (fileRef.current) fileRef.current.value = "";
      toast.error(blockedReason || "Aktion derzeit nicht möglich.");
      return;
    }
    if (!title.trim() || !docDate) {
      setShowValidation(true);
      toast.error("Bitte Titel und Stand ausfüllen.");
      if (fileRef.current) fileRef.current.value = "";
      return;
    }

    setBusy(true);
    try {
      // 1. Upload to DocMan
      const form = new FormData();
      form.append("file", f);
      form.append("kind", kind);
      if (subjectId) form.append("subjectId", subjectId);
      form.append("title", title.trim());
      form.append("documentDate", docDate);

      const res = await fetch("/api/modules/docman/documents", {
        method: "POST",
        body: form,
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        if (res.status === 403) toast.error(data.detail || "Keine Berechtigung");
        else if (res.status === 413) toast.error("Datei zu groß (max. 20 MB).");
        else if (res.status === 415) toast.error(data.detail || "Dateityp nicht erlaubt.");
        else toast.error(data.detail || `Upload fehlgeschlagen (${res.status}).`);
        return;
      }
      const json = (await res.json()) as { document: DocumentSummary };
      const newId = json.document.id;

      // 2. Persist via parent. If this fails, the just-uploaded doc is an
      // orphan — clean it up so we don't leak files into DocMan.
      try {
        await onPersist(newId);
      } catch (err) {
        console.warn("onPersist failed after upload; cleaning up DocMan doc:", err);
        await tryDeleteRemote(newId);
        toast.error("Speichern fehlgeschlagen. Datei wurde wieder gelöscht.");
        return;
      }

      // 3. Replace flow: the OLD doc (if any) is now unreferenced. Delete
      // fire-and-forget — failure is harmless (orphan, console warning).
      const oldId = value;
      if (oldId && oldId !== newId) {
        tryDeleteRemote(oldId);
      }

      toast.success("SDB hochgeladen und gespeichert.");
      setTitle("");
      setDocDate("");
      setShowValidation(false);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function handleClear() {
    if (busy || blocked) {
      if (blocked) toast.error(blockedReason || "Aktion derzeit nicht möglich.");
      return;
    }

    const ok = await confirm({
      title: "SDB entfernen?",
      description:
        "Die Datei wird auch in DocMan gelöscht. Diese Aktion kann nicht rückgängig gemacht werden.",
      confirmLabel: "Entfernen",
      cancelLabel: "Abbrechen",
      variant: "destructive",
    });
    if (!ok) return;

    const oldId = value;
    setBusy(true);
    try {
      // 1. Persist sdbId = null via parent. If this fails, the doc stays
      // referenced and we DON'T delete from DocMan (consistent state).
      try {
        await onPersist(null);
      } catch (err) {
        console.warn("onPersist failed on clear:", err);
        toast.error("Entfernen fehlgeschlagen.");
        return;
      }

      // 2. Persist succeeded → drop the doc in DocMan. Fire-and-forget.
      if (oldId) {
        tryDeleteRemote(oldId);
      }
      toast.success("SDB entfernt.");
    } finally {
      setBusy(false);
    }
  }

  // --- linked state -----------------------------------------------------

  if (current) {
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-input/20 px-2.5 py-1.5">
          <a
            href={`/api/modules/docman/documents/${current.id}?download=1`}
            target="_blank"
            rel="noreferrer"
            className="flex min-w-0 items-center gap-2 text-xs/relaxed hover:underline"
          >
            <FileText className="size-3.5 flex-shrink-0 text-muted-foreground" />
            <span className="truncate font-medium">{current.title}</span>
            {current.documentDate && (
              <span className="flex-shrink-0 text-muted-foreground">
                · Stand {current.documentDate}
              </span>
            )}
            <span className="truncate text-muted-foreground">
              · {current.filename}
            </span>
          </a>
          <div className="flex flex-shrink-0 items-center gap-0.5">
            {current.docmanUrl && (
              <a
                href={current.docmanUrl}
                target="_blank"
                rel="noreferrer"
                title="In DocMan öffnen"
                aria-label="In DocMan öffnen"
                className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ExternalLink className="size-3.5" />
              </a>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={handleClear}
              disabled={busy || blocked}
              title={blocked ? blockedReason : "SDB entfernen (löscht auch in DocMan)"}
            >
              <Trash2 />
            </Button>
          </div>
        </div>
        {blocked && blockedReason && (
          <p className="flex items-center gap-1 text-[0.6875rem] text-muted-foreground">
            <Lock className="size-3" />
            {blockedReason}
          </p>
        )}
      </div>
    );
  }

  // --- empty state ------------------------------------------------------

  const titleInvalid = showValidation && !title.trim();
  const dateInvalid = showValidation && !docDate;
  const canUpload =
    !blocked && !busy && title.trim().length > 0 && docDate.length > 0;

  return (
    <div className="space-y-2">
      <div
        className={cn(
          "space-y-2 rounded-md p-2.5",
          blocked
            ? "border border-border bg-muted/30"
            : "border border-dashed border-border",
        )}
      >
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label className="text-[0.6875rem]">
              Titel <span className="text-destructive">*</span>
            </Label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="z. B. SDB Aceton"
              disabled={busy || blocked}
              aria-invalid={titleInvalid}
              className={cn(titleInvalid && "border-destructive")}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[0.6875rem]">
              Stand <span className="text-destructive">*</span>
            </Label>
            <Input
              type="date"
              value={docDate}
              onChange={(e) => setDocDate(e.target.value)}
              disabled={busy || blocked}
              aria-invalid={dateInvalid}
              className={cn(dateInvalid && "border-destructive")}
            />
          </div>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1 text-xs/relaxed text-muted-foreground">
            {blocked && blockedReason ? (
              <>
                <Lock className="size-3" />
                {blockedReason}
              </>
            ) : (
              helperText || "PDF, max. 20 MB."
            )}
          </span>
          <Button
            type="button"
            size="sm"
            onClick={() => fileRef.current?.click()}
            disabled={!canUpload}
            title={canUpload ? undefined : "Titel und Stand ausfüllen"}
          >
            <Upload />
            {busy ? "Lädt …" : "Datei hochladen"}
          </Button>
          <input
            ref={fileRef}
            type="file"
            hidden
            accept="application/pdf"
            onChange={handleFileSelect}
          />
        </div>
      </div>
    </div>
  );
}
