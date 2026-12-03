/**
 * Saves that carry the version read (docs/PIANO_CRITICITA.md, C2): when another device saved in between, the coach
 * chooses «Ricarica» (take what is stored) or «Tieni la mia» (save this on top of it). Never a silent overwrite:
 * closing the dialog without choosing leaves the changes here, not saved, with an Italian message.
 * F5: every save goes through the register of `saves.ts` (one indicator for the whole app).
 */
import { ConflictError } from "@trama/core-data";
import type { ConflictChoice } from "@trama/ui";
import { it } from "./it";
import { conflictOpen, trackSave } from "./saves";

export type ConflictOutcome<T> = { kind: "saved"; value: T } | { kind: "reloaded" };

/** `save()` writes with the version read; `keep()` writes on top of what is stored now; `reload()` takes it. */
export async function saveOrAsk<T>(
  save: () => Promise<T>,
  opts: {
    ask: (message: string) => Promise<ConflictChoice>;
    message: string;
    keep: () => Promise<T>;
    reload: () => Promise<void> | void;
  },
): Promise<ConflictOutcome<T>> {
  try {
    return { kind: "saved", value: await trackSave(save) };
  } catch (error) {
    if (!(error instanceof ConflictError)) throw error;
    conflictOpen(true);
    let choice: ConflictChoice;
    try {
      choice = await opts.ask(opts.message);
    } finally {
      conflictOpen(false);
    }
    if (choice === "keep") return { kind: "saved", value: await trackSave(opts.keep) };
    if (choice === "reload") {
      await opts.reload();
      return { kind: "reloaded" };
    }
    throw new Error(it.conflicts.left);
  }
}
