import { describe, expect, it } from "vitest";
import { waitForActivation, type Polling } from "./activation";

/** A clock that moves only when the code waits. */
function fakeClock(): Polling & { waits: number } {
  let t = 0;
  const p = {
    waits: 0,
    intervalMs: 2000,
    timeoutMs: 60_000,
    now: () => t,
    sleep: async (ms: number) => {
      p.waits++;
      t += ms;
    },
  };
  return p;
}

describe("waiting for the rights after the checkout", () => {
  it("stops as soon as the right arrives (third read)", async () => {
    const clock = fakeClock();
    let reads = 0;
    const ok = await waitForActivation(
      async () => ++reads,
      (n) => n >= 3,
      clock,
    );
    expect([ok, reads, clock.waits]).toEqual([true, 3, 2]);
  });

  it("gives up after 60 s, reading every 2 s", async () => {
    const clock = fakeClock();
    let reads = 0;
    const ok = await waitForActivation(
      async () => ++reads,
      () => false,
      clock,
    );
    expect(ok).toBe(false);
    expect(reads).toBe(31);
    expect(clock.now()).toBe(60_000);
  });

  it("treats a failed read as not yet", async () => {
    const clock = fakeClock();
    let reads = 0;
    const ok = await waitForActivation(
      async () => {
        if (++reads === 1) throw new Error("rete");
        return reads;
      },
      (n) => n === 2,
      clock,
    );
    expect(ok).toBe(true);
  });

  it("stops when the page is closed", async () => {
    const clock = fakeClock();
    const ok = await waitForActivation(
      async () => 0,
      () => false,
      clock,
      () => false,
    );
    expect([ok, clock.waits]).toEqual([false, 0]);
  });
});
