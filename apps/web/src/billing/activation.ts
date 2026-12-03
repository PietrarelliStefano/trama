/**
 * After the checkout (TRAINMIND_SCORPORO §12.6, docs/PIANO_VENDITA.md V3): the webhook can arrive late, so the app
 * reads its rights again every 2 s for at most 60 s. Pure: reading, waiting and the clock come from outside.
 */
export interface Polling {
  intervalMs: number;
  timeoutMs: number;
  sleep(ms: number): Promise<void>;
  now(): number;
}

export const DEFAULT_POLLING: Polling = {
  intervalMs: 2000,
  timeoutMs: 60_000,
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  now: () => Date.now(),
};

/**
 * Reads until `done` holds or the time is over; a failed read counts as «not yet». True when the rights arrived.
 * `alive` stops early (the page was closed).
 */
export async function waitForActivation<T>(
  read: () => Promise<T>,
  done: (value: T) => boolean,
  polling: Polling = DEFAULT_POLLING,
  alive: () => boolean = () => true,
): Promise<boolean> {
  const end = polling.now() + polling.timeoutMs;
  for (;;) {
    try {
      if (done(await read())) return true;
    } catch {
      // The network can drop for a moment: try again at the next round.
    }
    if (!alive() || polling.now() + polling.intervalMs > end) return false;
    await polling.sleep(polling.intervalMs);
  }
}
