/**
 * Tiny helper to convert a Zod `safeParse` failure into a map of
 * `path[0] -> Array<{ message }>` consumable by shadcn `<FieldError>`.
 *
 * Why: keeps the same Zod schema as the source of truth on both client and
 * server (Option C from the form-library discussion). The client runs the
 * *exact* schema the server runs, so validation can never drift.
 */
import type { ZodError, ZodIssue } from "zod";

export type FieldIssueMap = Record<string, Array<{ message: string }>>;

export function issuesByField(err: ZodError | undefined): FieldIssueMap {
  if (!err) return {};
  const out: FieldIssueMap = {};
  for (const issue of err.issues as ZodIssue[]) {
    const key =
      issue.path.length === 0 ? "_root" : String(issue.path[0]);
    if (!out[key]) out[key] = [];
    out[key].push({ message: issue.message });
  }
  return out;
}
