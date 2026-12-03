/**
 * F5: the register of the saves. Without network the saves wait (in order, each reading the version when it starts)
 * and the indicator counts them with the field queue; back online they go and the count goes back to zero.
 */
import type * as Saves from "./saves";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const net = new EventTarget();
const nav = { onLine: true };
let saves: typeof Saves;

const setOnline = (on: boolean) => {
  nav.onLine = on;
  net.dispatchEvent(new Event(on ? "online" : "offline"));
};
const settle = () => new Promise((r) => setTimeout(r, 5));

beforeAll(async () => {
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("navigator", nav);
  vi.stubGlobal("addEventListener", net.addEventListener.bind(net));
  saves = await import("./saves");
});
afterAll(() => vi.unstubAllGlobals());

describe("register of the saves (F5)", () => {
  it("online: saving, then saved with the time", async () => {
    saves.resetSaves();
    let done!: (v: number) => void;
    const p = saves.trackSave(() => new Promise<number>((r) => (done = r)));
    expect(stateOf()).toEqual({ kind: "saving" });
    done(1);
    expect(await p).toBe(1);
    expect(stateOf().kind).toBe("saved");
  });

  it("offline: saves wait, counted with the field queue; back online they run in order and the count is zero", async () => {
    saves.resetSaves();
    setOnline(false);
    let version = 1;
    const order: number[] = [];
    // Each save reads the version when it starts, as the pages do (`version.current`).
    const save = () =>
      saves.trackSave(async () => {
        order.push(version);
        version += 1;
        return version;
      });
    const a = save();
    const b = save();
    saves.reportFieldQueue(1);
    expect(stateOf()).toEqual({ kind: "offline", waiting: 3 });
    expect(order).toEqual([]);
    expect(saves.savesWaiting()).toBe(2);

    let flushed = false;
    saves.reportFieldQueue(1, async () => {
      flushed = true;
      saves.reportFieldQueue(0);
    });
    setOnline(true);
    expect(await a).toBe(2);
    expect(await b).toBe(3);
    await settle();
    expect(order).toEqual([1, 2]);
    expect(flushed).toBe(true);
    expect(saves.savesWaiting()).toBe(0);
    expect(stateOf().kind).toBe("saved");
  });

  it("a save that fails for the network waits; a refusal is an error and is not retried", async () => {
    saves.resetSaves();
    let calls = 0;
    const p = saves.trackSave(async () => {
      calls++;
      if (calls === 1) {
        nav.onLine = false;
        throw new TypeError("Failed to fetch");
      }
      return "ok";
    });
    await settle();
    expect(stateOf()).toEqual({ kind: "offline", waiting: 1 });
    setOnline(true);
    expect(await p).toBe("ok");
    expect(calls).toBe(2);

    await expect(saves.trackSave(() => Promise.reject(new Error("permesso negato")))).rejects.toThrow("permesso");
    expect(stateOf()).toEqual({ kind: "error", message: "permesso negato" });
  });

  it("while the conflict dialog is open the indicator says so", () => {
    saves.resetSaves();
    saves.conflictOpen(true);
    expect(stateOf()).toEqual({ kind: "conflict" });
    saves.conflictOpen(false);
    expect(stateOf()).toEqual({ kind: "idle" });
  });
});

const stateOf = () => saves.saveStatus();
