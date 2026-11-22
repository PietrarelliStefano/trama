/**
 * The AI's week proposal as a job of the app, not of a page (22/11: «se cambio pagina si interrompe»): it keeps going
 * when the coach moves to another section, and the result waits for them in Train › Settimana. The finished draft is
 * also kept in this browser (no names in it), so a reload does not lose it. Tiny on purpose: the suite's rail reads it
 * without loading Train's code.
 */
import { useEffect, useState, useSyncExternalStore } from "react";

export interface WeekJob<D = unknown> {
  status: "idle" | "running" | "done" | "error";
  teamId: string | null;
  /** Monday of the week the proposal starts from (the draft is for the week after). */
  monday: string | null;
  startedAt: number | null;
  draft: D | null;
  error: string;
}

const KEY = "trama.ai.week";
const IDLE: WeekJob = { status: "idle", teamId: null, monday: null, startedAt: null, draft: null, error: "" };

function load(): WeekJob {
  try {
    const raw = localStorage.getItem(KEY);
    const saved = raw ? (JSON.parse(raw) as WeekJob) : null;
    return saved?.status === "done" && saved.draft ? saved : IDLE;
  } catch {
    return IDLE;
  }
}

let state: WeekJob = typeof localStorage === "undefined" ? IDLE : load();
const listeners = new Set<() => void>();

function set(next: WeekJob): void {
  state = next;
  try {
    if (next.status === "done") localStorage.setItem(KEY, JSON.stringify(next));
    else if (next.status === "idle") localStorage.removeItem(KEY);
  } catch {
    // Private windows: the draft lives until the page is closed.
  }
  for (const l of listeners) l();
}

export function weekJob<D>(): WeekJob<D> {
  return state as WeekJob<D>;
}

/** Starts a proposal (one at a time); `run` does the work and gives the draft. */
export function startWeekJob<D>(teamId: string, monday: string, run: () => Promise<D>): void {
  if (state.status === "running") return;
  set({ status: "running", teamId, monday, startedAt: Date.now(), draft: null, error: "" });
  run().then(
    (draft) => set({ ...state, status: "done", draft }),
    (e: unknown) => set({ ...state, status: "error", error: (e as Error).message }),
  );
}

export function clearWeekJob(): void {
  set(IDLE);
}

export function useWeekJob<D>(): WeekJob<D> {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state as WeekJob<D>,
  );
}

/** Seconds since the job started, ticking while it runs. */
export function useElapsed(job: WeekJob): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (job.status !== "running") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [job.status]);
  return job.status === "running" && job.startedAt ? Math.max(0, Math.round((now - job.startedAt) / 1000)) : 0;
}
