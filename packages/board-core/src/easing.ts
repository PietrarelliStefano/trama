/** Easing curves of `Motion.easing` (§4.2, §5.2). Default `inOut`. */
import type { Motion } from "./types";

export type Easing = NonNullable<Motion["easing"]>;

export const DEFAULT_EASING: Easing = "inOut";

/**
 * `inOut` is a smoothstep: speed 0 at both ends, so consecutive phases join without jerks.
 * `out` starts fast and slows down on arrival.
 */
export function ease(kind: Easing, q: number): number {
  switch (kind) {
    case "linear":
      return q;
    case "out":
      return 1 - (1 - q) * (1 - q);
    case "inOut":
      return q * q * (3 - 2 * q);
  }
}
