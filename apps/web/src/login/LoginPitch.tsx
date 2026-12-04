/**
 * The pitch behind the sign-in page (docs/BRAND.md §10-11). The camera starts from above, as in the app,
 * and tilts into the broadcast view; then the board engine plays the build-up of `loginAction` once and
 * holds the last frame. With reduced motion: the tilted pitch and the last frame, nothing moving.
 */
import { sceneAt, totalDuration } from "@trama/board-core";
import { buildDrawList, drawListToCanvas } from "@trama/board-render";
import { EntryPitch, EntryStage, EntryVeil } from "@trama/ui";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef } from "react";
import { loginAction } from "./action";

const MotionPitch = motion.create(EntryPitch);
const MotionVeil = motion.create(EntryVeil);

/** Seconds the camera takes to tilt; the action starts when it lands. */
const TILT = 1.2;
const ease = [0.65, 0, 0.35, 1] as const;

export default function LoginPitch() {
  const reduced = useReducedMotion() ?? false;
  const doc = useMemo(loginAction, []);
  const total = useMemo(() => totalDuration(doc), [doc]);
  // The view (pitch plus margin) gives the aspect ratio of the canvas.
  const view = useMemo(() => buildDrawList(sceneAt(doc, 0)).view, [doc]);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const size = () => {
      el.width = Math.round(el.offsetWidth * dpr);
      el.height = Math.round(el.offsetHeight * dpr);
    };
    const draw = (t: number) => drawListToCanvas(ctx, buildDrawList(sceneAt(doc, t)), el.width, el.height);
    size();
    let t = reduced ? total : 0;
    draw(t);
    let raf = 0;
    let start = 0;
    const frame = (now: number) => {
      if (!start) start = now + TILT * 1000;
      t = Math.min(total, Math.max(0, (now - start) / 1000));
      draw(t);
      if (t < total) raf = requestAnimationFrame(frame);
    };
    if (!reduced) raf = requestAnimationFrame(frame);
    const onResize = () => {
      size();
      draw(t);
    };
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, [doc, total, reduced]);

  // Camera, from the screen size: from above the pitch sits centred and small; tilted, its near touchline
  // rests on the bottom edge of the screen (the pitch is anchored to the bottom, origin at the bottom).
  const [vw, vh] = [window.innerWidth, window.innerHeight];
  const phone = vw <= 600;
  const pitchW = Math.min(1500, 1.5 * vw);
  const pitchH = pitchW * (view.h / view.w);
  const s0 = Math.min(0.62, (0.82 * vh) / pitchH, (0.92 * vw) / pitchW);
  const above = { rotateX: 0, y: (s0 * pitchH) / 2 - vh / 2, scale: s0 };
  // Tilted: the whole pitch fits the width, so the action ends in view (the Focus on the 9 at the far goal).
  // On a phone the pitch is small: less tilt and a little higher, in the room under the button.
  const fit = Math.min(1.18, (0.94 * vw) / pitchW);
  const tilted = phone ? { rotateX: 50, y: -0.03 * vh, scale: fit } : { rotateX: 52, y: 0.16 * vh, scale: fit };
  return (
    <EntryStage>
      <MotionPitch
        // Centred by the CSS, not by a transform: a translation after the perspective would move the vanishing point.
        style={{ transformPerspective: 1100, aspectRatio: `${view.w} / ${view.h}` }}
        initial={reduced ? tilted : above}
        animate={tilted}
        transition={{ duration: TILT, ease }}
      >
        <canvas ref={canvas} />
      </MotionPitch>
      <MotionVeil
        initial={{ opacity: reduced ? 1 : 0.55 }}
        animate={{ opacity: 1 }}
        transition={{ duration: TILT, ease }}
      />
    </EntryStage>
  );
}
