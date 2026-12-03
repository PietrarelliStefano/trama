import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { IndexedDbPhotoStore, MemoryPhotoStore, SupabasePhotoStore, type PhotoStore } from "./photos";

const jpeg = () => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3])], { type: "image/jpeg" });

describe.each([
  ["in memoria", () => new MemoryPhotoStore()],
  ["IndexedDB", () => new IndexedDbPhotoStore(`photos-${Math.random()}`)],
])("photo store %s", (_name, make: () => PhotoStore) => {
  it("stores, reads back and removes a photo", async () => {
    const store = make();
    const asset = await store.put(jpeg());
    expect(asset).toMatch(/^ph-/);
    const back = await store.get(asset);
    expect(back?.type).toBe("image/jpeg");
    expect(new Uint8Array(await back!.arrayBuffer())).toEqual(new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]));
    await store.remove(asset);
    expect(await store.get(asset)).toBeNull();
    expect(await store.get("ph-none")).toBeNull();
  });
});

describe("photo store in the account", () => {
  /** The calls a Supabase client would get. */
  function fakeClient(uid: string | null) {
    const calls: Array<[string, ...unknown[]]> = [];
    const listed: string[] = [];
    const bucket = {
      upload: async (path: string, _b: Blob, o: unknown) => (calls.push(["upload", path, o]), { error: null }),
      download: async (path: string) => (calls.push(["download", path]), { data: jpeg(), error: null }),
      remove: async (paths: string[]) => (calls.push(["remove", ...paths]), { error: null }),
      list: async (folder: string) => {
        calls.push(["list", folder]);
        const page = listed.splice(0, 100);
        return { data: page.map((name) => ({ name })), error: null };
      },
    };
    const db = {
      auth: { getSession: async () => ({ data: { session: uid ? { user: { id: uid } } : null } }) },
      storage: { from: (b: string) => (calls.push(["from", b]), bucket) },
    };
    return { db: db as never, calls, listed };
  }

  it("writes under the account's folder of the private bucket", async () => {
    const { db, calls } = fakeClient("u-1");
    const store = new SupabasePhotoStore(db);
    const asset = await store.put(jpeg());
    await store.get(asset);
    await store.remove(asset);
    expect(calls).toEqual([
      ["from", "board-photos"],
      ["upload", `u-1/${asset}.jpg`, { contentType: "image/jpeg", upsert: false }],
      ["from", "board-photos"],
      ["download", `u-1/${asset}.jpg`],
      ["from", "board-photos"],
      ["remove", `u-1/${asset}.jpg`],
    ]);
  });

  it("removes every photo of the account, page by page", async () => {
    const { db, calls, listed } = fakeClient("u-2");
    listed.push(...Array.from({ length: 130 }, (_, i) => `ph-${i}.jpg`));
    await new SupabasePhotoStore(db).removeAll();
    const removed = calls.filter((c) => c[0] === "remove").flatMap((c) => c.slice(1));
    expect(removed).toHaveLength(130);
    expect(removed[0]).toBe("u-2/ph-0.jpg");
    expect(calls.filter((c) => c[0] === "list").every((c) => c[1] === "u-2")).toBe(true);
  });

  it("refuses without a session and files over the limit, in Italian", async () => {
    await expect(new SupabasePhotoStore(fakeClient(null).db).put(jpeg())).rejects.toThrow(/Accedi di nuovo/);
    const big = new Blob([new Uint8Array(400 * 1024)], { type: "image/jpeg" });
    await expect(new SupabasePhotoStore(fakeClient("u").db).put(big)).rejects.toThrow(/troppo pesante/);
  });
});
