/**
 * The background of the sign-in page (docs/BRAND.md §11): one big tactical arrow round the texts.
 * At first only its shadow, almost invisible, and a little more of it near the mouse; moving the mouse
 * along the path draws the arrow up to that point, tip included, and back again. Drawn to the end,
 * the amber ring of the Focus lights on its target. Without a mouse it draws itself once; with
 * reduced motion it is already drawn.
 */
import { useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { arrowPath, progressAt, tipAt, type ArrowPath } from "./arrow";

const AUTO_DELAY = 0.8;
const AUTO_SECONDS = 2.4;
const smooth = (t: number) => t * t * (3 - 2 * t);

export default function LoginArrow() {
  const reduced = useReducedMotion() ?? false;
  const stage = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const hint = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const root = stage.current;
    const main = svg.current;
    const ghost = hint.current;
    if (!root || !main || !ghost) return;
    const q = <T extends Element>(el: Element, sel: string) => el.querySelector(sel) as T;
    const shadow = q<SVGPathElement>(main, ".arrow-shadow");
    const drawn = q<SVGPathElement>(main, ".arrow-drawn");
    const head = q<SVGPolygonElement>(main, ".arrow-head");
    const start = q<SVGCircleElement>(main, ".arrow-start");
    const goal = q<SVGCircleElement>(main, ".arrow-goal");
    const hinted = q<SVGPathElement>(ghost, "path");

    let path: ArrowPath = arrowPath(1, 1);
    let reach = 100;
    const layout = () => {
      const w = root.clientWidth;
      const h = root.clientHeight;
      for (const s of [main, ghost]) s.setAttribute("viewBox", `0 0 ${w} ${h}`);
      path = arrowPath(w, h);
      reach = Math.max(90, 0.13 * Math.min(w, h));
      for (const p of [shadow, drawn, hinted]) p.setAttribute("d", path.d);
      drawn.style.strokeDasharray = `${path.length} ${path.length}`;
      const a = path.samples[0]!;
      const b = path.samples[path.samples.length - 1]!;
      start.setAttribute("cx", String(a.x));
      start.setAttribute("cy", String(a.y));
      // The ring sits just past the tip, in the direction of the run, so the arrow points into it.
      const end = tipAt(path, 1).angle;
      goal.setAttribute("cx", String(b.x + Math.cos(end) * 20));
      goal.setAttribute("cy", String(b.y + Math.sin(end) * 20));
    };

    let f = reduced ? 1 : 0;
    let target = f;
    const hover = window.matchMedia("(hover: hover)").matches;
    let auto = !hover && !reduced;
    let autoFrom = 0;
    const paint = () => {
      drawn.style.strokeDashoffset = String(path.length * (1 - f));
      const tip = tipAt(path, f);
      head.setAttribute("transform", `translate(${tip.at.x} ${tip.at.y}) rotate(${(tip.angle * 180) / Math.PI})`);
      head.style.opacity = f > 0.03 ? "1" : "0";
      root.classList.toggle("arrow-done", f > 0.985);
    };

    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      if (auto) {
        if (!autoFrom) autoFrom = now;
        const t = ((now - autoFrom) / 1000 - AUTO_DELAY) / AUTO_SECONDS;
        target = smooth(Math.max(0, Math.min(1, t)));
        if (t >= 1) auto = false;
      }
      f += (target - f) * (reduced || auto ? 1 : 1 - Math.exp(-dt / 0.09));
      paint();
      raf = auto || Math.abs(target - f) > 0.0005 ? requestAnimationFrame(tick) : 0;
      if (!raf) last = 0;
    };
    const wake = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" && e.buttons === 0) return;
      const r = root.getBoundingClientRect();
      const p = { x: e.clientX - r.left, y: e.clientY - r.top };
      root.style.setProperty("--arrow-x", `${p.x}px`);
      root.style.setProperty("--arrow-y", `${p.y}px`);
      root.classList.add("arrow-near");
      if (reduced) return;
      const g = progressAt(path, p, reach);
      if (g === null) return;
      auto = false;
      target = g;
      wake();
    };
    const onLeave = () => root.classList.remove("arrow-near");
    const onResize = () => {
      layout();
      paint();
    };
    layout();
    paint();
    wake();
    window.addEventListener("pointermove", onMove);
    document.addEventListener("pointerleave", onLeave);
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("resize", onResize);
    };
  }, [reduced]);

  return (
    <div className="login-stage" ref={stage} aria-hidden="true">
      <svg ref={hint} className="arrow-hint">
        <path />
      </svg>
      <svg ref={svg} className="arrow-svg">
        <path className="arrow-shadow" />
        <path className="arrow-drawn" />
        <polygon className="arrow-head" points="2,0 -16,-9 -16,9" />
        <circle className="arrow-start" r="5" />
        <circle className="arrow-goal" r="14" />
      </svg>
    </div>
  );
}
