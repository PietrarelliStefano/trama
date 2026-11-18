/** Key-value backends for the local archive: in memory (tests) and IndexedDB (browser). */
import { it } from "./it";

export type Collection = "boards" | "folders";

export interface KeyValueBackend {
  get<T>(collection: Collection, key: string): Promise<T | undefined>;
  getAll<T>(collection: Collection): Promise<T[]>;
  put<T>(collection: Collection, key: string, value: T): Promise<void>;
  delete(collection: Collection, key: string): Promise<void>;
}

export class MemoryBackend implements KeyValueBackend {
  private data: Record<Collection, Map<string, unknown>> = { boards: new Map(), folders: new Map() };

  async get<T>(c: Collection, key: string): Promise<T | undefined> {
    const v = this.data[c].get(key);
    return v === undefined ? undefined : (structuredClone(v) as T);
  }

  async getAll<T>(c: Collection): Promise<T[]> {
    return [...this.data[c].values()].map((v) => structuredClone(v) as T);
  }

  async put<T>(c: Collection, key: string, value: T): Promise<void> {
    this.data[c].set(key, structuredClone(value));
  }

  async delete(c: Collection, key: string): Promise<void> {
    this.data[c].delete(key);
  }
}

const promised = <T>(req: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(new Error(it.errors.storage(req.error?.message ?? "IndexedDB")));
  });

/** IndexedDB database `mind-boardmind` with one object store per collection. */
export class IndexedDbBackend implements KeyValueBackend {
  private db: Promise<IDBDatabase>;

  constructor(name = "mind-boardmind", factory: IDBFactory = indexedDB) {
    this.db = new Promise((resolve, reject) => {
      const req = factory.open(name, 1);
      req.onupgradeneeded = () => {
        for (const c of ["boards", "folders"])
          if (!req.result.objectStoreNames.contains(c)) req.result.createObjectStore(c);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(new Error(it.errors.storage(req.error?.message ?? "IndexedDB")));
    });
  }

  private async store(c: Collection, mode: IDBTransactionMode): Promise<IDBObjectStore> {
    return (await this.db).transaction(c, mode).objectStore(c);
  }

  async get<T>(c: Collection, key: string): Promise<T | undefined> {
    return promised((await this.store(c, "readonly")).get(key)) as Promise<T | undefined>;
  }

  async getAll<T>(c: Collection): Promise<T[]> {
    return promised((await this.store(c, "readonly")).getAll()) as Promise<T[]>;
  }

  async put<T>(c: Collection, key: string, value: T): Promise<void> {
    await promised((await this.store(c, "readwrite")).put(value, key));
  }

  async delete(c: Collection, key: string): Promise<void> {
    await promised((await this.store(c, "readwrite")).delete(key));
  }
}
