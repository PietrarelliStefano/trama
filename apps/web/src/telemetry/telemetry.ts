/**
 * Measuring use in the beta (docs/BETA_ADMIN.md §5, §8): a queue in memory sent every 10 seconds, at each
 * change of page and when the page is hidden. Lost when offline (no need for accounting precision). Nothing is
 * sent until `startTelemetry`; the database skips admins and those who objected anyway.
 */
import { propsProblem, routeTemplate, type EventName, type EventProps } from "./events";

export type Device = "phone" | "tablet" | "desktop";

export interface TrackBody {
  p_events: { name: EventName; props: Record<string, unknown>; route: string; at: string }[];
  p_session: string;
  p_device: Device;
  p_standalone: boolean;
  p_version: string | null;
  p_org: string | null;
}

/** How a batch reaches the database; `keepalive` when the page is going away. */
export type Transport = (body: TrackBody, keepalive: boolean) => Promise<void>;

const FLUSH_MS = 10_000;
const BATCH = 50;
const QUEUE_MAX = 500;

interface State {
  transport: Transport | null;
  session: string;
  org: string | null;
  queue: TrackBody["p_events"];
  timer: ReturnType<typeof setInterval> | null;
  lastRoute: string;
  recent: Map<string, number>;
  cleanup: (() => void)[];
}

const state: State = {
  transport: null,
  session: newId(),
  org: null,
  queue: [],
  timer: null,
  lastRoute: "",
  recent: new Map(),
  cleanup: [],
};

function newId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    // Old browsers: good enough to group the events of one visit.
    return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
      (Number(c) ^ (Math.floor(Math.random() * 16) >> (Number(c) / 4))).toString(16),
    );
  }
}

/** The short commit of the build (Vercel), or «dev». */
export const appVersion = (): string | null => (import.meta.env.VITE_APP_VERSION as string | undefined) ?? null;

export function deviceKind(): Device {
  try {
    if (!matchMedia("(pointer: coarse)").matches) return "desktop";
    return Math.min(screen.width, screen.height) < 600 ? "phone" : "tablet";
  } catch {
    return "desktop";
  }
}

export function standalone(): boolean {
  try {
    return matchMedia("(display-mode: standalone)").matches;
  } catch {
    return false;
  }
}

const currentRoute = () => routeTemplate(typeof location === "undefined" ? "#/" : location.hash);

/** Records an action. Unknown events or properties are a bug of the app: dropped here, with a warning in tests. */
export function track<N extends EventName>(name: N, props?: EventProps<N>): void {
  const p = (props ?? {}) as Record<string, unknown>;
  for (const k of Object.keys(p)) if (p[k] === undefined) delete p[k];
  const problem = propsProblem(name, p);
  if (problem) {
    if (import.meta.env.DEV || import.meta.env.MODE === "test") console.warn(`telemetria: ${problem}`);
    return;
  }
  if (state.queue.length >= QUEUE_MAX) state.queue.shift();
  state.queue.push({ name, props: p, route: currentRoute(), at: new Date().toISOString() });
}

/**
 * Records an action at most once every `ms` for the same `key` (autosaves call the same function every few
 * seconds: one «session saved» per session and quarter of an hour is enough).
 */
export function trackOnce<N extends EventName>(name: N, key: string, props?: EventProps<N>, ms = 15 * 60_000): void {
  const k = `${name}|${key}`;
  const now = Date.now();
  const last = state.recent.get(k);
  if (last !== undefined && now - last < ms) return;
  state.recent.set(k, now);
  track(name, props);
}

export function setTelemetryOrg(org: string | null): void {
  state.org = org;
}

/** What is waiting to be sent (tests). */
export const pendingEvents = (): readonly TrackBody["p_events"][number][] => state.queue;

export async function flush(keepalive = false): Promise<void> {
  const send = state.transport;
  if (!send || !state.queue.length) return;
  while (state.queue.length) {
    const batch = state.queue.splice(0, BATCH);
    const body: TrackBody = {
      p_events: batch,
      p_session: state.session,
      p_device: deviceKind(),
      p_standalone: standalone(),
      p_version: appVersion(),
      p_org: state.org,
    };
    try {
      await send(body, keepalive);
    } catch {
      // Offline or refused: the batch is lost, the app goes on.
    }
  }
}

function pageView(): void {
  const route = currentRoute();
  if (route === state.lastRoute) return;
  state.lastRoute = route;
  track("page.view");
}

/** Starts sending: «app opened», the first page, then every change of page. Calling it twice does nothing. */
export function startTelemetry(transport: Transport): void {
  if (state.transport) return;
  state.transport = transport;
  const entry = standalone() ? "pwa" : document.referrer || location.hash.length > 2 ? "link" : "direct";
  track("app.open", { entry });
  pageView();
  const onHash = () => {
    pageView();
    void flush();
  };
  const onHide = () => {
    if (document.visibilityState === "hidden") void flush(true);
  };
  addEventListener("hashchange", onHash);
  document.addEventListener("visibilitychange", onHide);
  state.timer = setInterval(() => void flush(), FLUSH_MS);
  state.cleanup = [
    () => removeEventListener("hashchange", onHash),
    () => document.removeEventListener("visibilitychange", onHide),
  ];
}

/** Stops and forgets what was waiting (sign-out, objection, admin). */
export function stopTelemetry(): void {
  state.cleanup.forEach((f) => f());
  state.cleanup = [];
  if (state.timer) clearInterval(state.timer);
  state.timer = null;
  state.transport = null;
  state.queue = [];
  state.lastRoute = "";
  state.recent.clear();
}

// ── errors ──────────────────────────────────────────────────────────────

export interface ErrorReport {
  fingerprint: string;
  message: string;
  stack: string | null;
  route: string;
  version: string | null;
  device: Device;
  browser: string;
}

/** Same error, same fingerprint: the message without numbers and quotes, plus the first frame without positions. */
export function fingerprint(message: string, stack?: string | null): string {
  const msg = message
    .replace(/(["'`]).*?\1/g, "_")
    .replace(/\d+/g, "0")
    .slice(0, 200);
  const frame = (stack ?? "")
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith(message.slice(0, 20)) && /[@(]|at /.test(l));
  const where = (frame ?? "")
    .replace(/https?:\/\/[^/]+/g, "")
    .replace(/[:\d)]+$/g, "")
    .replace(/-[A-Za-z0-9_]{8}\.js/, ".js");
  let h = 2166136261;
  for (const ch of `${msg}|${where}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export function browserName(ua = typeof navigator === "undefined" ? "" : navigator.userAgent): string {
  if (/Edg\//.test(ua)) return "edge";
  if (/Firefox\//.test(ua)) return "firefox";
  if (/CriOS|Chrome\//.test(ua)) return "chrome";
  if (/Safari\//.test(ua)) return "safari";
  return "altro";
}

export function errorReport(error: unknown): ErrorReport {
  const e = error instanceof Error ? error : new Error(typeof error === "string" ? error : "Errore sconosciuto");
  const message = `${e.name === "Error" ? "" : `${e.name}: `}${e.message}`.slice(0, 300);
  const stack = e.stack ? e.stack.slice(0, 4000) : null;
  return {
    fingerprint: fingerprint(message, stack),
    message,
    stack,
    route: currentRoute(),
    version: appVersion(),
    device: deviceKind(),
    browser: browserName(),
  };
}

const MAX_ERRORS = 20;

/** Sends the errors nobody caught (at most 20 per visit, the same one once). Returns the function that stops. */
export function captureErrors(report: (r: ErrorReport) => Promise<void>): () => void {
  let sent = 0;
  const seen = new Set<string>();
  const send = (error: unknown) => {
    if (sent >= MAX_ERRORS) return;
    const r = errorReport(error);
    if (seen.has(r.fingerprint)) return;
    seen.add(r.fingerprint);
    sent++;
    report(r).catch(() => undefined);
  };
  const onError = (e: ErrorEvent) => send(e.error ?? e.message);
  const onRejection = (e: PromiseRejectionEvent) => send(e.reason);
  addEventListener("error", onError);
  addEventListener("unhandledrejection", onRejection);
  errorSink = send;
  return () => {
    removeEventListener("error", onError);
    removeEventListener("unhandledrejection", onRejection);
    errorSink = null;
  };
}

let errorSink: ((error: unknown) => void) | null = null;

/** For the error boundary of the shell: an error React caught. */
export function reportError(error: unknown): void {
  errorSink?.(error);
}
