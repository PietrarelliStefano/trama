/**
 * Saves that carry the version read (docs/PIANO_CRITICITA.md, C2): when another device saved in between, the coach
 * chooses «Ricarica» (take what is stored) or «Tieni la mia» (save this on top of it). Never a silent overwrite:
 * closing the dialog without choosing leaves the changes here, not saved, with an Italian message.
 */
import { ConflictError } from "@trama/core-data";
import type { ConflictChoice } from "@trama/ui";
import { it } from "./it";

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
    return { kind: "saved", value: await save() };
  } catch (error) {
    if (!(error instanceof ConflictError)) throw error;
    const choice = await opts.ask(opts.message);
    if (choice === "keep") return { kind: "saved", value: await opts.keep() };
    if (choice === "reload") {
      await opts.reload();
      return { kind: "reloaded" };
    }
    throw new Error(it.conflicts.left);
  }
}
