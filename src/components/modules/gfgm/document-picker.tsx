"use client";

/**
 * DocumentPicker — generic uploader/picker for DocMan documents of a given
 * `kind`. Shows the currently-linked document (if any) and lets the user
 * either upload a new file or remove the link.
 *
 * Designed to be COPIED into other modules' component trees rather than
 * imported across module boundaries (ESLint enforces no cross-module imports).
 * Keep the contract — props, fetch URLs — stable so copies stay in sync.
 *
 * Sync behaviour with DocMan:
 *   - "Remove" → DELETEs the doc in DocMan, then clears the link
 *   - "Replace" (upload over existing) → on successful upload, DELETEs the OLD doc
 *   - If the DELETE call fails for any reason, the LINK is still cleared/replaced
 *     locally (DocMan orphan is the lesser problem vs. broken UI state)
 *
 * The DocMan UI deep-link comes back from the metadata endpoint as `docmanUrl`,
 * so the picker doesn't need to know DOCMAN_BASE_URL itself.
 */
import { ExternalLink, FileText, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import useSWR from "swr";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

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
  /** ID of the owning module's record (e.g. gefahrstoff.id), or null for unattached uploads */
  subjectId: string | null;
  /** Currently-selected document id, or null */
  value: string | null;
  /** Called when the selection changes (new upload OR cleared) */
  onChange: (documentId: string | null, doc: DocumentSummary | null) => void;
  /** Optional helper text */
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
  onChange,
  helperText,
}: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [docDate, setDocDate] = useState("");
  const [title, setTitle] = useState("");

  // Fetch single document metadata when a value is set
  const { data: docData } = useSWR<{ document: DocumentSummary | null }>(
    value ? `/api/modules/docman/documents/${value}` : null,
    fetcher,
  );
  const current = docData?.document ?? null;

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const previousId = value;
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", f);
      form.append("kind", kind);
      if (subjectId) form.append("subjectId", subjectId);
      if (title.trim()) form.append("title", title.trim());
      if (docDate) form.append("documentDate", docDate);
      const res = await fetch("/api/modules/docman/documents", {
        method: "POST",
        body: form,
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        if (res.status === 403) {
          toast.error(data.detail || "Keine Berechtigung");
        } else if (res.status === 413) {
          toast.error("Datei zu groß (max. 20 MB).");
        } else if (res.status === 415) {
          toast.error(data.detail || "Dateityp nicht erlaubt.");
        } else {
          toast.error(data.detail || `Upload fehlgeschlagen (${res.status}).`);
        }
        return;
      }
      const json = (await res.json()) as { document: DocumentSummary };
      toast.success("Hochgeladen.");
      onChange(json.document.id, json.document);
      setTitle("");
      setDocDate("");
      // Replace flow: now that the new upload succeeded, drop the previous
      // doc on DocMan. If this fails we orphan but the UI is correct.
      if (previousId && previousId !== json.document.id) {
        tryDeleteRemote(previousId); // fire-and-forget
      }
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function clear() {
    const id = value;
    onChange(null, null); // optimistic — clear UI before the network call
    if (id) {
      await tryDeleteRemote(id);
    }
  }

  return (
    <div className="space-y-2">
      {current ? (
        <div className="flex items-center justify-between rounded-md border border-border bg-input/20 px-2.5 py-1.5">
          <a
            href={`/api/modules/docman/documents/${current.id}?download=1`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2 text-xs/relaxed hover:underline"
          >
            <FileText className="size-3.5 text-muted-foreground" />
            <span className="font-medium">{current.title}</span>
            {current.documentDate && (
              <span className="text-muted-foreground">
                · Stand {current.documentDate}
              </span>
            )}
            <span className="text-muted-foreground">· {current.filename}</span>
          </a>
          <div className="flex items-center gap-0.5">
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
              onClick={clear}
              title="Verknüpfung entfernen und Datei in DocMan löschen"
            >
              <Trash2 />
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-2 rounded-md border border-dashed border-border p-2.5">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-[0.6875rem]">Titel (optional)</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="z. B. SDB Aceton"
                disabled={busy}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[0.6875rem]">Stand (Datum)</Label>
              <Input
                type="date"
                value={docDate}
                onChange={(e) => setDocDate(e.target.value)}
                disabled={busy}
              />
            </div>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs/relaxed text-muted-foreground">
              {helperText || "PDF, max. 20 MB."}
            </span>
            <Button
              type="button"
              size="sm"
              onClick={() => fileRef.current?.click()}
              disabled={busy}
            >
              <Upload />
              {busy ? "Lädt …" : "Datei hochladen"}
            </Button>
            <input
              ref={fileRef}
              type="file"
              hidden
              accept="application/pdf"
              onChange={handleFileChange}
            />
          </div>
        </div>
      )}
    </div>
  );
}
