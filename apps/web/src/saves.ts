/**
 * One register of the saves (docs/PIANO_FUNZIONALITA.md, F5): session, match plan and week (through `saveOrAsk`)
 * and the field mode's queue report here, and one indicator in the rail (and in the phone's strip) tells whether
 * what is on screen is stored: «Salvato alle…», «Salvataggio…», «Senza rete: 3 modifiche in attesa», «Conflitto».
 *
 * Without network a save is not tried: it waits in memory (the change is still on the page) and is sent, in order,
 * when the network is back; each save reads the version when it starts, so two waiting saves of the same page do
 * not collide with each other. A save that fails for the network also waits. The field mode's queue stays on the
 * device (`field/queue.ts`) and is sent from here too when the network is back.
 */
import type { SaveState } from "@trama/ui";
import { useSyncExternalStore } from "react";

interface Waiting {
  run: () => Promise<unknown>;
  resolve: (v: unknown) => void;
  reject: (e: unknown) => void;
}

let inFlight = 0;
let conflicts = 0;
let savedAt: Date | null = null;
let error: string | null = null;
let fieldQueued = 0;
// `navigator.onLine` is false only when the browser knows there is no network (undefined in Node).
const browserOnline = () => typeof navigator === "undefined" || navigator.onLine !== false;
let online = browserOnline();
const waiting: Waiting[] = [];
let state: SaveState = { kind: "idle" };
const listeners = new Set<() => void>();
let fieldFlush: (() => Promise<void>) | null = null;

function compute(): SaveState {
  if (conflicts) return { kind: "conflict" };
  const pending = waiting.length + fieldQueued;
  if (!online) return { kind: "offline", waiting: pending };
  if (inFlight || waiting.length) return { kind: "saving" };
  if (fieldQueued) return { kind: "saving" };
  if (error) return { kind: "error", message: error };
  return savedAt ? { kind: "saved", at: savedAt } : { kind: "idle" };
}

function emit() {
  state = compute();
  for (const l of listeners) l();
}

/** A network failure (the request never reached the server), not a refusal. */
export function isNetworkError(e: unknown): boolean {
  if (!browserOnline()) return true;
  const m = e instanceof Error ? `${e.name} ${e.message}` : String(e);
  return /Failed to fetch|NetworkError|Load failed|network|ERR_INTERNET_DISCONNECTED/i.test(m);
}

async function attempt<T>(run: () => Promise<T>): Promise<T> {
  inFlight++;
  emit();
  try {
    const v = await run();
    savedAt = new Date();
    error = null;
    return v;
  } catch (e) {
    if (!isNetworkError(e)) error = e instanceof Error ? e.message : String(e);
    throw e;
  } finally {
    inFlight--;
    emit();
  }
}

/**
 * Runs a save and reports it. Without network (or when the network fails during it) the save waits and runs when
 * the network is back; the returned promise settles then.
 */
export function trackSave<T>(run: () => Promise<T>): Promise<T> {
  const wait = () =>
    new Promise<T>((resolve, reject) => {
      waiting.push({ run, resolve: resolve as (v: unknown) => void, reject });
      emit();
    });
  if (!online) return wait();
  return attempt(run).catch((e: unknown) => {
    if (isNetworkError(e)) {
      online = browserOnline();
      return wait();
    }
    throw e;
  });
}

let draining = false;
async function drain() {
  if (draining) return;
  draining = true;
  try {
    while (online && waiting.length) {
      const w = waiting[0]!;
      try {
        const v = await attempt(w.run);
        waiting.shift();
        w.resolve(v);
      } catch (e) {
        if (isNetworkError(e)) break; // still no network: everything keeps waiting
        waiting.shift();
        w.reject(e);
      }
      // The caller of the save that just ended updates its version before the next save reads it.
      await new Promise((r) => setTimeout(r, 0));
    }
    if (online && fieldFlush) await fieldFlush().catch(() => undefined);
  } finally {
    draining = false;
    emit();
  }
}

/** While the «Ricarica / Tieni la mia» dialog is open. */
export function conflictOpen(open: boolean): void {
  conflicts = Math.max(0, conflicts + (open ? 1 : -1));
  emit();
}

/** Actions of the field mode still on the device, and how to send them (from the field mode's queue). */
export function reportFieldQueue(count: number, flush?: () => Promise<void>): void {
  fieldQueued = count;
  if (flush) fieldFlush = flush;
  emit();
}

/** Saves waiting for the network: a page must not read the stored copy over them. */
export const savesWaiting = () => waiting.length;

/** The state now (outside React). */
export const saveStatus = (): SaveState => state;

export function useSaveStatus(): SaveState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
}

if (typeof window !== "undefined") {
  const net = () => {
    online = browserOnline();
    emit();
    if (online) void drain();
  };
  addEventListener("online", net);
  addEventListener("offline", net);
  // Closing the page with saves waiting loses them: the browser asks first.
  addEventListener("beforeunload", (e) => {
    if (waiting.length) e.preventDefault();
  });
}

/** For tests: back to the start. */
export function resetSaves(): void {
  inFlight = conflicts = fieldQueued = 0;
  savedAt = null;
  error = null;
  online = true;
  waiting.length = 0;
  fieldFlush = null;
  emit();
}
