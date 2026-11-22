/**
 * Field mode storage on the device (docs/TRAIN_STAGIONE_E_GIOCATORI.md §2 F6, §8): IndexedDB holds only the
 * data of the session (session, squad names and numbers, attendance, drawings) and the queue of actions
 * taken offline. Never wellness values. Everything is deleted at logout (`clearField`). Where IndexedDB is
 * missing (private windows) a memory store keeps the page working until it closes.
 */
import type { FieldOp, FieldOpResult } from "@trama/core-data";
import { core } from "../../../store";

const DB = "trama-field";
const STORES = ["ops", "cache"] as const;
type Store = (typeof STORES)[number];

const memory: Record<Store, Map<string, unknown>> = { ops: new Map(), cache: new Map() };

function open(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => {
        for (const s of STORES) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function tx<T>(
  store: Store,
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T | undefined> {
  const db = await open();
  if (!db) return undefined;
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => {
      db.close();
      resolve(req.result);
    };
    t.onerror = () => {
      db.close();
      reject(t.error);
    };
  });
}

async function put(store: Store, key: string, value: unknown) {
  memory[store].set(key, value);
  await tx(store, "readwrite", (s) => s.put(value, key)).catch(() => undefined);
}

async function del(store: Store, key: string) {
  memory[store].delete(key);
  await tx(store, "readwrite", (s) => s.delete(key)).catch(() => undefined);
}

async function all<T>(store: Store): Promise<T[]> {
  const v = await tx<T[]>(store, "readonly", (s) => s.getAll() as IDBRequest<T[]>).catch(() => undefined);
  return v ?? ([...memory[store].values()] as T[]);
}

export async function getCache<T>(key: string): Promise<T | null> {
  const v = await tx<T>("cache", "readonly", (s) => s.get(key) as IDBRequest<T>).catch(() => undefined);
  return v ?? (memory.cache.get(key) as T | undefined) ?? null;
}

export const setCache = (key: string, value: unknown) => put("cache", key, value);

/** This device's id, for the log of the actions. */
export function deviceId(): string {
  try {
    let id = localStorage.getItem("trama.field.device");
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem("trama.field.device", id);
    }
    return id;
  } catch {
    return "browser";
  }
}

/** Puts an action in the queue (applied locally by the caller). */
export async function enqueue(kind: FieldOp["kind"], payload: FieldOp["payload"]): Promise<FieldOp> {
  const op: FieldOp = {
    opId: crypto.randomUUID(),
    deviceId: deviceId(),
    clientAt: new Date().toISOString(),
    kind,
    payload,
  };
  await put("ops", op.opId, op);
  return op;
}

export const pending = () => all<FieldOp>("ops");

/**
 * Sends the queue once; applied, duplicate and rejected actions leave it (rejected ones are returned with the
 * reason, to show). With no network the queue stays as it is.
 */
export async function flush(): Promise<{ sent: number; rejected: FieldOpResult[] }> {
  const ops = await pending();
  if (!ops.length) return { sent: 0, rejected: [] };
  const results = await core.applyFieldOps(ops);
  for (const r of results) await del("ops", r.opId);
  return { sent: results.length, rejected: results.filter((r) => r.result === "rejected") };
}

/** At logout: nothing of the field mode stays on the device. */
export async function clearField(): Promise<void> {
  memory.ops.clear();
  memory.cache.clear();
  try {
    indexedDB.deleteDatabase(DB);
  } catch {
    // Nothing stored.
  }
  try {
    localStorage.removeItem("trama.field.device");
  } catch {
    // Nothing stored.
  }
}
