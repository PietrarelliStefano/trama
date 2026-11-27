/**
 * Changes not saved yet kept on this device (docs/PIANO_CRITICITA.md, C2): when the page is closed while a save is on
 * its way, its answer (a conflict, an error) cannot be shown; the change stays here with the version it was made on
 * and the page asks at the next opening. Removed once saved or reloaded, and all of them at logout.
 */
const PREFIX = "trama.draft.";

export interface LocalDraft<T> {
  /** The version the change was made on (null = nothing stored then). */
  version: number | null;
  value: T;
}

export function readDraft<T>(key: string): LocalDraft<T> | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as LocalDraft<T>) : null;
  } catch {
    return null;
  }
}

export function writeDraft<T>(key: string, draft: LocalDraft<T>): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(draft));
  } catch {
    // Full or blocked storage: the save on its way is the only copy.
  }
}

export function dropDraft(key: string): void {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    // Nothing stored.
  }
}

/** At logout: nothing of the team stays on the device. */
export function clearDrafts(): void {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) localStorage.removeItem(k);
  } catch {
    // Nothing stored.
  }
}
