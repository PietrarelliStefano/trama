/**
 * The background of the sign-in page (docs/BRAND.md §10-11): the Faro. A tactical board from above,
 * drawn by the board engine, sits almost black; the light follows the mouse and shows what is under it.
 * Under the light the arrows of the plan draw themselves, and the nearest player of ours gets the Focus
 * with his open passing lanes. Without a mouse the light walks the action once and rests on the 9;
 * a finger moves it. With reduced motion it does not move on its own.
 */
import { stillScene, type BoardDoc } from "@trama/board-core";
import { buildDrawList, drawListToCanvas, metrics, type Viewport } from "@trama/board-render";
import { field, ui } from "@trama/tokens";
import { useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef } from "react";
import { loginAction } from "./action";
import { lengthOf, nearest, passingLanes, placedPlayers, PLAN, toPolyline, type Placed, type Pt } from "./faro";

/** Seconds an arrow takes to draw itself once the light is on it. */
const DRAW = 0.7;
/** Path of the light without a mouse: along the action, then on the 9. */
const WALK: Pt[] = [
  { x: 8, y: 34 },
  { x: 16, y: 20 },
  { x: 29, y: 28 },
  { x: 50, y: 14 },
  { x: 72, y: 9 },
  { x: 86, y: 14 },
  { x: 93, y: 34 },
];
const WALK_SECONDS = 14;

function pointAlong(pts: readonly Pt[], f: number): Pt {
  const total = lengthOf(pts);
  let left = Math.max(0, Math.min(1, f)) * total;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= seg) return { x: a.x + ((b.x - a.x) * left) / seg, y: a.y + ((b.y - a.y) * left) / seg };
    left -= seg;
  }
  return pts[pts.length - 1]!;
}

/** The part of a polyline up to `f` of its length. */
function partOf(pts: readonly Pt[], f: number): Pt[] {
  const total = lengthOf(pts);
  let left = f * total;
  const out: Pt[] = [pts[0]!];
  for (let i = 1; i < pts.length && left > 0; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    if (left >= seg) out.push(b);
    else out.push({ x: a.x + ((b.x - a.x) * left) / seg, y: a.y + ((b.y - a.y) * left) / seg });
    left -= seg;
  }
  return out;
}

function arrow(ctx: CanvasRenderingContext2D, pts: readonly Pt[], px: (p: Pt) => Pt, head: boolean, unit: number) {
  ctx.beginPath();
  pts.forEach((p, i) => {
    const q = px(p);
    if (i) ctx.lineTo(q.x, q.y);
    else ctx.moveTo(q.x, q.y);
  });
  ctx.stroke();
  if (!head || pts.length < 2) return;
  const b = px(pts[pts.length - 1]!);
  const a = px(pts[pts.length - 2]!);
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  const s = unit * 1.6;
  ctx.save();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(b.x, b.y);
  ctx.lineTo(b.x - s * Math.cos(ang - 0.45), b.y - s * Math.sin(ang - 0.45));
  ctx.lineTo(b.x - s * Math.cos(ang + 0.45), b.y - s * Math.sin(ang + 0.45));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export default function LoginFaro() {
  const reduced = useReducedMotion() ?? false;
  const doc: BoardDoc = useMemo(loginAction, []);
  const players: Placed[] = useMemo(() => placedPlayers(doc), [doc]);
  const stage = useRef<HTMLDivElement>(null);
  const dim = useRef<HTMLCanvasElement>(null);
  const lit = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const root = stage.current;
    const [c1, c2, c3] = [dim.current, lit.current, over.current];
    const [x1, x2, x3] = [c1?.getContext("2d"), c2?.getContext("2d"), c3?.getContext("2d")];
    if (!root || !c1 || !c2 || !c3 || !x1 || !x2 || !x3) return;
    const scene = { ...stillScene(doc, 0), annotations: [] };
    const pr = metrics(scene.pitch, scene.settings.playerSize).pr;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let vp: Viewport = { scale: 1, ox: 0, oy: 0 };
    let radius = 220;

    // The board covers the screen (cropped on narrow screens), drawn once per size.
    const layout = () => {
      const w = Math.round(root.clientWidth * dpr);
      const h = Math.round(root.clientHeight * dpr);
      for (const c of [c1, c2, c3]) {
        c.width = w;
        c.height = h;
      }
      const list = buildDrawList(scene);
      const aspect = list.view.w / list.view.h;
      const [vw, vh] = w / h > aspect ? [w, w / aspect] : [h * aspect, h];
      vp = drawListToCanvas(x1, list, vw, vh, undefined, { x: (w - vw) / 2, y: (h - vh) / 2 });
      x2.clearRect(0, 0, w, h);
      x2.drawImage(c1, 0, 0);
      radius = Math.max(170, Math.min(280, 0.24 * Math.min(root.clientWidth, root.clientHeight)));
      root.style.setProperty("--faro-r", `${radius}px`);
    };
    const toPx = (p: Pt): Pt => ({ x: vp.ox + p.x * vp.scale, y: vp.oy + p.y * vp.scale });
    const toM = (x: number, y: number): Pt => ({ x: (x * dpr - vp.ox) / vp.scale, y: (y * dpr - vp.oy) / vp.scale });
    const toCss = (p: Pt): Pt => ({ x: (vp.ox + p.x * vp.scale) / dpr, y: (vp.oy + p.y * vp.scale) / dpr });

    layout();
    const reveal: number[] = PLAN.map(() => (reduced ? 1 : 0));
    const hover = window.matchMedia("(hover: hover)").matches;
    // Where the light starts: on the 5, out of the texts' way, so it shows at once that it is there.
    const start = toCss({ x: 19, y: 46 });
    let target = { ...start };
    let pos = { ...start };
    let walking = !hover && !reduced;
    let walkFrom = 0;
    let focus: Placed | null = null;

    const drawOver = () => {
      x3.clearRect(0, 0, c3.width, c3.height);
      const unit = vp.scale;
      x3.lineCap = "round";
      x3.strokeStyle = field.line;
      x3.fillStyle = field.line;
      PLAN.forEach((a, i) => {
        const f = reveal[i]!;
        if (f <= 0) return;
        x3.lineWidth = unit * (a.kind === "pass" ? 0.35 : 0.3);
        x3.setLineDash(a.kind === "pass" ? [unit * 1.1, unit * 0.9] : []);
        arrow(x3, partOf(a.points, f), toPx, f >= 1, unit);
      });
      if (!focus) return;
      // The Focus on the nearest player of ours, and his open passing lanes.
      const c = toPx(focus);
      x3.setLineDash([unit * 0.7, unit * 0.7]);
      x3.lineWidth = unit * 0.28;
      for (const mate of passingLanes(players, focus)) {
        const d = Math.hypot(mate.x - focus.x, mate.y - focus.y);
        const k = (pr * 1.6) / d;
        const from = { x: focus.x + (mate.x - focus.x) * k, y: focus.y + (mate.y - focus.y) * k };
        const to = { x: mate.x - (mate.x - focus.x) * k, y: mate.y - (mate.y - focus.y) * k };
        arrow(x3, [from, to], toPx, true, unit * 0.8);
      }
      x3.setLineDash([]);
      x3.strokeStyle = ui.dark.accent;
      x3.lineWidth = unit * 0.45;
      x3.beginPath();
      x3.arc(c.x, c.y, pr * 1.45 * unit, 0, Math.PI * 2);
      x3.stroke();
    };

    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      if (walking) {
        if (!walkFrom) walkFrom = now;
        const f = (now - walkFrom) / 1000 / WALK_SECONDS;
        target = toCss(pointAlong(WALK, f));
        if (f >= 1) walking = false;
      }
      // The light follows with a short delay, like a spotlight operator.
      const k = reduced ? 1 : 1 - Math.exp(-dt / 0.08);
      pos = { x: pos.x + (target.x - pos.x) * k, y: pos.y + (target.y - pos.y) * k };
      root.style.setProperty("--faro-x", `${pos.x}px`);
      root.style.setProperty("--faro-y", `${pos.y}px`);
      const m = toM(pos.x, pos.y);
      const reach = (radius * dpr) / vp.scale;
      let drawing = false;
      PLAN.forEach((a, i) => {
        if (reveal[i]! < 1 && toPolyline(m, a.points) < reach * 0.6) {
          reveal[i] = Math.min(1, reveal[i]! + dt / DRAW);
          drawing = true;
        }
      });
      focus = nearest(players, m, "A", reach * 0.55);
      drawOver();
      const moving = Math.hypot(target.x - pos.x, target.y - pos.y) > 0.5;
      raf = moving || drawing || walking ? requestAnimationFrame(tick) : 0;
      if (!raf) last = 0;
    };
    const wake = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" && e.buttons === 0) return;
      walking = false;
      const r = root.getBoundingClientRect();
      target = { x: e.clientX - r.left, y: e.clientY - r.top };
      wake();
    };
    const onResize = () => {
      layout();
      target = { ...target };
      wake();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("resize", onResize);
    wake();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("resize", onResize);
    };
  }, [doc, players, reduced]);

  return (
    <div className="login-stage" ref={stage} aria-hidden="true">
      <canvas ref={dim} className="faro-dim" />
      <div className="faro-glow" />
      <canvas ref={lit} className="faro-lit" />
      <canvas ref={over} className="faro-lit" />
      <div className="login-veil" />
    </div>
  );
}
