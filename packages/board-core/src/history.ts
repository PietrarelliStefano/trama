/**
 * Undo/redo (§7.2, criterion 8 of §13): one entry per user action, phase operations included.
 * Documents are immutable and edits share untouched parts, so keeping snapshots is cheap.
 * A gesture (a drag) updates the document many times but becomes a single entry when it ends.
 */
import type { BoardDoc } from "./types";

export interface HistoryEntry {
  doc: BoardDoc;
  /** What the action did, for «Annulla …» tooltips. */
  label: string;
}

export const HISTORY_LIMIT = 200;

export class History {
  private past: HistoryEntry[] = [];
  private future: HistoryEntry[] = [];
  private current: BoardDoc;
  /** Document before the gesture in progress, if any. */
  private gestureStart: BoardDoc | null = null;
  private readonly limit: number;

  constructor(doc: BoardDoc, limit = HISTORY_LIMIT) {
    this.current = doc;
    this.limit = limit;
  }

  get doc(): BoardDoc {
    return this.current;
  }

  get canUndo(): boolean {
    return this.past.length > 0 && !this.gestureStart;
  }

  get canRedo(): boolean {
    return this.future.length > 0 && !this.gestureStart;
  }

  /** Label of the action `undo()` would revert. */
  get undoLabel(): string | undefined {
    return this.past.at(-1)?.label;
  }

  get redoLabel(): string | undefined {
    return this.future.at(-1)?.label;
  }

  /** Applies one complete action. No entry is recorded when nothing changed. */
  apply(label: string, edit: (doc: BoardDoc) => BoardDoc): BoardDoc {
    this.end();
    const next = edit(this.current);
    if (next === this.current) return next;
    this.push({ doc: this.current, label });
    this.current = next;
    return next;
  }

  /** Starts a gesture: following `update` calls are not recorded until `end`. */
  begin(): void {
    if (!this.gestureStart) this.gestureStart = this.current;
  }

  /** Updates the document during a gesture (each pointer move). */
  update(edit: (doc: BoardDoc) => BoardDoc): BoardDoc {
    if (!this.gestureStart) this.begin();
    this.current = edit(this.current);
    return this.current;
  }

  /** Ends the gesture as one action (nothing is recorded if the document did not change). */
  end(label = ""): void {
    const start = this.gestureStart;
    if (!start) return;
    this.gestureStart = null;
    if (start !== this.current) this.push({ doc: start, label });
  }

  /** Abandons the gesture and restores the document it started from. */
  cancel(): BoardDoc {
    if (this.gestureStart) {
      this.current = this.gestureStart;
      this.gestureStart = null;
    }
    return this.current;
  }

  undo(): BoardDoc {
    this.cancel();
    const entry = this.past.pop();
    if (!entry) return this.current;
    this.future.push({ doc: this.current, label: entry.label });
    this.current = entry.doc;
    return this.current;
  }

  redo(): BoardDoc {
    this.cancel();
    const entry = this.future.pop();
    if (!entry) return this.current;
    this.past.push({ doc: this.current, label: entry.label });
    this.current = entry.doc;
    return this.current;
  }

  /** Replaces the document without history (e.g. loading another board). */
  reset(doc: BoardDoc): void {
    this.past = [];
    this.future = [];
    this.gestureStart = null;
    this.current = doc;
  }

  private push(entry: HistoryEntry): void {
    this.past.push(entry);
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
  }
}
