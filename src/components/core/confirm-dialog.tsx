"use client";

/**
 * Promise-based confirm() replacement using shadcn AlertDialog.
 *
 * Usage:
 *
 *   const confirm = useConfirm();
 *   // ...
 *   const ok = await confirm({
 *     title: "Gefahrstoff löschen?",
 *     description: "Diese Aktion kann nicht rückgängig gemacht werden.",
 *     confirmLabel: "Löschen",
 *     variant: "destructive",
 *   });
 *   if (!ok) return;
 *
 * The host must render <ConfirmDialogHost /> once (we put it in the GFGM
 * layout) so the resolver knows where to mount.
 *
 * Why a hook+host pattern instead of inline <AlertDialog>: it removes the
 * boilerplate around managing local open state + a deferred action callback
 * per call site (we had this same pattern five times). The store is in-module
 * (a single mutable ref), not React context — keeps the API call-site clean.
 */
import { useEffect, useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export type ConfirmOptions = {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "default" | "destructive";
};

type State = {
  open: boolean;
  options: ConfirmOptions;
  resolve: ((ok: boolean) => void) | null;
};

const DEFAULTS: ConfirmOptions = {
  title: "",
  description: "",
  confirmLabel: "Bestätigen",
  cancelLabel: "Abbrechen",
  variant: "default",
};

// Module-singleton store. There's only ever one confirm dialog visible at a
// time, so global state is fine here and simpler than React context.
let state: State = { open: false, options: DEFAULTS, resolve: null };
const subscribers = new Set<() => void>();

function setState(next: State) {
  state = next;
  for (const fn of subscribers) fn();
}

export function useConfirm() {
  return (options: ConfirmOptions): Promise<boolean> => {
    return new Promise<boolean>((resolve) => {
      setState({ open: true, options: { ...DEFAULTS, ...options }, resolve });
    });
  };
}

/**
 * Render once near the root of a route. We mount it in src/app/(modules)/gfgm/layout.tsx.
 */
export function ConfirmDialogHost() {
  const [, force] = useState(0);
  useEffect(() => {
    const fn = () => force((n) => n + 1);
    subscribers.add(fn);
    return () => {
      subscribers.delete(fn);
    };
  }, []);

  function close(ok: boolean) {
    state.resolve?.(ok);
    setState({ open: false, options: state.options, resolve: null });
  }

  const { open, options } = state;
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && close(false)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{options.title}</AlertDialogTitle>
          {options.description && (
            <AlertDialogDescription>{options.description}</AlertDialogDescription>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => close(false)}>
            {options.cancelLabel}
          </AlertDialogCancel>
          <AlertDialogAction
            variant={options.variant === "destructive" ? "destructive" : "default"}
            onClick={() => close(true)}
          >
            {options.confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
