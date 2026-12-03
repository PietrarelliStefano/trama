/**
 * Scene → draw list. Everything is computed here, in metres; the SVG and Canvas2D backends
 * only translate the primitives (docs/BOARDMIND_PROGETTAZIONE.md §3.2, §6).
 */
import type { Scene, SceneAnnotation, SceneEntity, Team, Vec } from "@trama/board-core";
import { field, pitchObjects, ui } from "@trama/tokens";
import { readableOn } from "./color";
import { cutAtCircle, ellipsePolygon, hatch, pathLength, rectPolygon, samplePath, truncate } from "./geometry";
import { it } from "./it";
import { pitchPrimitives } from "./pitch";
import type { DrawList, Paint, PathCmd, PhotoLookup, Primitive } from "./primitives";
import { rotatePrimitives, rotateScene } from "./rotate";
import { COLORS, FONT_FAMILY, metrics, SURFACES, type Metrics } from "./style";

export interface DrawOptions {
  /** Highlight these entities (editor selection). */
  selected?: readonly string[];
  /** Entities drawn faded under the scene: where they stood in the previous phase (editor). */
  ghost?: readonly SceneEntity[];
  /**
   * Portrait pitch (9:16 videos, §16.3): team A attacks upwards. Texts stay upright and labels
   * stay above/below their player. The editor always draws landscape.
   */
  rotate?: boolean;
  /** Stylised stands around the pitch: export videos only, never the editor (19/11/2026, §16.2). */
  stadium?: boolean;
  /**
   * Follow the board's phase camera (board/3) when the scene has one: player, previews and exports. The editor
   * passes false while editing (the whole pitch, to place things), and so does whoever measures the full board.
   */
  followCamera?: boolean;
  /**
   * Clock of the light effects (Focus, Faro), in seconds; default the scene's own `t`, so videos
   * stay deterministic. Editor and player pass the wall clock while the board stands still, so a
   * Focus keeps pulsing on a paused board (§16.2).
   */
  effectsTime?: number;
  /** Decoded player photos by asset (§4.1): a player whose photo is here shows it in the disc instead of the number. */
  photos?: PhotoLookup;
}

/** True when the scene has light effects that move with time (Focus, Faro): worth redrawing while still. */
export function hasLightEffects(scene: Scene): boolean {
  return scene.annotations.some((a) => a.type === "spotlight");
}

/** Colours of the stands: neutral grey Lavagna tones (§16.2). */
export const STADIUM = {
  outer: pitchObjects.standOuter,
  stand: pitchObjects.stand,
  row: pitchObjects.standRow,
  track: pitchObjects.standTrack,
} as const;

/** Stands around a `w × h` pitch, in the margin band of width `band` (metres). */
function stadium(w: number, h: number, inner: number, band: number): Primitive[] {
  const out: Primitive[] = [];
  const box = (d: number) => ({ x: -d, y: -d, w: w + 2 * d, h: h + 2 * d, rx: d * 0.9 });
  out.push({ t: "rect", ...box(inner + band), fill: STADIUM.outer });
  out.push({ t: "rect", ...box(inner + band * 0.92), fill: STADIUM.stand });
  // Rows of seats: thin concentric outlines.
  const rows = 7;
  for (let k = 1; k <= rows; k++) {
    const d = inner + band * 0.12 + (band * 0.8 * k) / (rows + 1);
    out.push({ t: "rect", ...box(d), fill: "none", stroke: STADIUM.row, lw: band * 0.025 });
  }
  out.push({ t: "rect", ...box(inner + band * 0.1), fill: STADIUM.track });
  return out;
}

/** Colour of the selection ring (§16.1: verde campo). */
export const SELECTION_COLOR = ui.dark.select;

export function buildDrawList(input: Scene, options: DrawOptions = {}): DrawList {
  const scene = options.rotate ? rotateScene(input) : input;
  const m = metrics(scene.pitch, scene.settings.playerSize);
  const band = options.stadium ? Math.max(scene.pitch.w, scene.pitch.h) * 0.09 : 0;
  const edge = m.margin + band;
  // The phase camera narrows the view to its rectangle, with a little margin (the renderers zoom on it).
  const cam = options.followCamera !== false ? scene.camera : undefined;
  const pad = m.margin * 0.4;
  const view = cam
    ? { x: cam.x - pad, y: cam.y - pad, w: cam.w + 2 * pad, h: cam.h + 2 * pad }
    : { x: -edge, y: -edge, w: scene.pitch.w + 2 * edge, h: scene.pitch.h + 2 * edge };
  const teams = new Map(scene.teams.map((t) => [t.id, t]));
  const out: Primitive[] = options.stadium ? stadium(scene.pitch.w, scene.pitch.h, m.margin * 0.55, band) : [];
  out.push(
    ...(options.rotate
      ? rotatePrimitives(pitchPrimitives(input.pitch, m), input.pitch.w)
      : pitchPrimitives(scene.pitch, m)),
  );
  const byId = new Map(scene.entities.map((e) => [e.id, e]));
  const ctx: AnnotationContext = { m, view, teams, byId, t: options.effectsTime ?? scene.t };

  const over: SceneAnnotation[] = [];
  for (const a of scene.annotations) {
    // Focus rings sit under the players, so labels and numbers stay readable (§16.2).
    const focus = a.type === "spotlight" && a.style === "focus";
    if (a.layer === "under" || focus) annotation(out, a, ctx);
    else over.push(a);
  }
  for (const e of scene.entities) if (e.trail) trail(out, e, teams, m);
  const ghosts = options.rotate
    ? rotateScene({ ...input, entities: [...(options.ghost ?? [])] }).entities
    : options.ghost;
  for (const g of ghosts ?? []) entity(out, { ...g, opacity: g.opacity * 0.3 }, teams, m, false, options.photos);
  const selected = new Set(options.selected);
  for (const e of scene.entities) {
    if (selected.has(e.id)) {
      const r = m.pr * (e.size ?? 1) * 1.45;
      // Soft glow, then a solid ring (§16.1).
      out.push({ t: "circle", cx: e.x, cy: e.y, r: r + m.lw * 1.5, fill: SELECTION_COLOR, opacity: 0.28 });
      out.push({ t: "circle", cx: e.x, cy: e.y, r, fill: "none", stroke: SELECTION_COLOR, lw: m.lw * 1.6 });
    }
    entity(out, e, teams, m, scene.settings.showLabels, options.photos);
  }
  // Labels after every disc, placed so they cover no disc, ball or other label.
  if (scene.settings.showLabels) {
    for (const t of layoutTags(scene.entities, m, arrowHeadAreas(scene, m))) drawTag(out, t);
  }
  for (const a of over) annotation(out, a, ctx);

  return { view, background: options.stadium ? STADIUM.outer : SURFACES[scene.pitch.surface].base, primitives: out };
}

// ── helpers ────────────────────────────────────────────────────────────────

/** Rounds to 0.1 m, never below 0.1 (a zero dash would draw a solid line). */
const dm = (v: number) => Math.max(0.1, Math.round(v * 10) / 10);

const withOpacity = <P extends Primitive>(p: P, opacity: number): P =>
  opacity < 1 ? { ...p, opacity: (p.opacity ?? 1) * opacity } : p;

function rotate(points: Array<[number, number]>, cx: number, cy: number, deg: number): PathCmd[] {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const d: PathCmd[] = points.map(([x, y], i) => ({ c: i ? "L" : "M", x: cx + x * c - y * s, y: cy + x * s + y * c }));
  d.push({ c: "Z" });
  return d;
}

function segments(lines: Array<[number, number, number, number]>, cx: number, cy: number, deg: number): PathCmd[] {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const d: PathCmd[] = [];
  for (const [x1, y1, x2, y2] of lines) {
    d.push(
      { c: "M", x: cx + x1 * c - y1 * s, y: cy + x1 * s + y1 * c },
      { c: "L", x: cx + x2 * c - y2 * s, y: cy + x2 * s + y2 * c },
    );
  }
  return d;
}

// ── entities ───────────────────────────────────────────────────────────────

function entity(
  out: Primitive[],
  e: SceneEntity,
  teams: Map<string, Team>,
  m: Metrics,
  showLabels: boolean,
  photos?: PhotoLookup,
): void {
  const { pr, lw } = m;
  const { x, y } = e;
  const push = (p: Primitive) => out.push(withOpacity(p, e.opacity));
  const team = e.team ? teams.get(e.team) : undefined;
  const photo = e.photo ? photos?.get(e.photo.asset) : undefined;
  if (photo && e.photo && (e.kind === "player" || e.kind === "goalkeeper")) {
    // §16.2: the photo cropped in the disc, with a ring in the team's colour; no number on top of the face.
    const r = pr * (e.size ?? 1);
    const ring = e.color ?? (e.kind === "goalkeeper" ? COLORS.goalkeeper : (team?.primary ?? COLORS.white));
    push({ t: "circle", cx: x, cy: y, r, fill: ring, stroke: team?.secondary ?? COLORS.white, lw: lw * 1.2 });
    push({ t: "image", cx: x, cy: y, r: r - lw * 1.6, src: photo, crop: e.photo.crop });
    return;
  }

  switch (e.kind) {
    case "player": {
      const r = pr * (e.size ?? 1);
      const fill = e.color ?? team?.primary ?? COLORS.white;
      push({ t: "circle", cx: x, cy: y, r, fill, stroke: team?.secondary ?? COLORS.white, lw: lw * 1.2 });
      // §12: on light shirts the number turns dark, whatever the team's text colour.
      if (showLabels && e.label) push(label(x, y, e.label, r, readableOn(fill, team?.text)));
      break;
    }
    case "goalkeeper": {
      const r = pr * (e.size ?? 1);
      const fill = e.color ?? COLORS.goalkeeper;
      push({ t: "circle", cx: x, cy: y, r, fill, stroke: team?.secondary ?? COLORS.white, lw: lw * 1.2 });
      if (showLabels) push(label(x, y, e.label ?? it.goalkeeper, r, readableOn(fill, COLORS.white)));
      break;
    }
    case "ball": {
      const r = pr * 0.5 * (1 + 0.6 * e.lift);
      if (e.lift > 0) push({ t: "ellipse", cx: x, cy: y, rx: pr * 0.5, ry: pr * 0.35, fill: COLORS.shadow });
      push({
        t: "circle",
        cx: x,
        cy: y - e.lift * pr * 2,
        r,
        fill: COLORS.white,
        stroke: COLORS.ballBorder,
        lw: lw * 0.9,
      });
      break;
    }
    case "cone": {
      const s = pr * 0.75;
      push({
        t: "path",
        d: [
          { c: "M", x, y: y - s },
          { c: "L", x: x - s * 0.8, y: y + s * 0.6 },
          { c: "L", x: x + s * 0.8, y: y + s * 0.6 },
          { c: "Z" },
        ],
        fill: COLORS.cone,
        stroke: COLORS.coneBorder,
        lw: lw * 0.6,
      });
      break;
    }
    case "marker":
      push({ t: "circle", cx: x, cy: y, r: pr * 0.45, fill: COLORS.marker, stroke: COLORS.coneBorder, lw: lw * 0.5 });
      break;
    case "pole":
      push({ t: "circle", cx: x, cy: y, r: pr * 0.25, fill: COLORS.pole, stroke: COLORS.white, lw: lw * 0.6 });
      break;
    case "mannequin": {
      push({
        t: "path",
        d: rotate(
          [
            [-0.35 * pr, -0.8 * pr],
            [0.35 * pr, -0.8 * pr],
            [0.35 * pr, 0.8 * pr],
            [-0.35 * pr, 0.8 * pr],
          ],
          x,
          y,
          e.rotation,
        ),
        fill: COLORS.mannequin,
        stroke: COLORS.white,
        lw: lw * 0.6,
        join: "round",
      });
      push({ t: "circle", cx: x, cy: y, r: pr * 0.35, fill: COLORS.mannequin, stroke: COLORS.white, lw: lw * 0.6 });
      break;
    }
    case "ladder": {
      const L = 4;
      const W = 0.5;
      const lines: Array<[number, number, number, number]> = [
        [-L / 2, -W / 2, L / 2, -W / 2],
        [-L / 2, W / 2, L / 2, W / 2],
      ];
      for (let k = 0; k <= 8; k++) lines.push([-L / 2 + (k * L) / 8, -W / 2, -L / 2 + (k * L) / 8, W / 2]);
      push({
        t: "path",
        d: segments(lines, x, y, e.rotation),
        fill: "none",
        stroke: COLORS.equipment,
        lw: lw * 0.8,
        cap: "round",
      });
      break;
    }
    case "hurdle": {
      const half = Math.max(0.5, pr * 0.6);
      push({
        t: "path",
        d: segments([[0, -half, 0, half]], x, y, e.rotation),
        fill: "none",
        stroke: COLORS.equipment,
        lw: lw * 2,
        cap: "round",
      });
      break;
    }
    case "goal":
    case "minigoal": {
      // Local frame: the mouth looks towards +x (rotation 0), the net is behind, towards −x.
      const gh = e.kind === "goal" ? 7.32 : Math.max(2, pr * 2.2);
      const gd = e.kind === "goal" ? Math.max(1.2, pr * 0.9) : pr * 0.7;
      push({
        t: "path",
        d: rotate(
          [
            [-gd, -gh / 2],
            [0, -gh / 2],
            [0, gh / 2],
            [-gd, gh / 2],
          ],
          x,
          y,
          e.rotation,
        ),
        fill: COLORS.goalFill,
        stroke: COLORS.white,
        lw: lw * 1.3,
      });
      break;
    }
  }
}

/** Longest label drawn before «…» (§12: the inspector keeps the whole text). */
const TAG_CHARS = 18;
/** Pill colour of the top label (§16.2). */
export const TAG_FILL = field.tagPill;

const clip = (text: string) => (text.length > TAG_CHARS ? `${text.slice(0, TAG_CHARS - 1)}…` : text);

export interface TagBox {
  entity: string;
  /** `top`: yellow pill (§16.2); `bottom`: outlined text. */
  kind: "top" | "bottom";
  text: string;
  size: number;
  /** Centre and size of the box, in metres. */
  cx: number;
  cy: number;
  w: number;
  h: number;
  opacity: number;
}

export interface Circle {
  x: number;
  y: number;
  r: number;
}

const rectHitsCircle = (b: TagBox, c: Circle) => {
  const nx = Math.max(b.cx - b.w / 2, Math.min(c.x, b.cx + b.w / 2));
  const ny = Math.max(b.cy - b.h / 2, Math.min(c.y, b.cy + b.h / 2));
  return Math.hypot(nx - c.x, ny - c.y) < c.r;
};

const rectsOverlap = (a: TagBox, b: TagBox, pad: number) =>
  Math.abs(a.cx - b.cx) * 2 < a.w + b.w + pad * 2 && Math.abs(a.cy - b.cy) * 2 < a.h + b.h + pad * 2;

/** Discs and the ball, which labels must not cover. */
function obstacles(entities: readonly SceneEntity[], m: Metrics): Circle[] {
  const out: Circle[] = [];
  for (const e of entities) {
    if (e.kind === "player" || e.kind === "goalkeeper")
      out.push({ x: e.x, y: e.y, r: m.pr * (e.size ?? 1) + m.lw * 0.6 });
    else if (e.kind === "ball") out.push({ x: e.x, y: e.y - e.lift * m.pr * 2, r: m.pr * 0.5 * (1 + 0.6 * e.lift) });
  }
  return out;
}

/**
 * Where the heads of arrows anchored to a player end up (at the disc's edge): labels keep clear
 * of them too, so a pass never ends under a name.
 */
export function arrowHeadAreas(scene: Scene, m: Metrics): Circle[] {
  const byId = new Map(scene.entities.map((e) => [e.id, e]));
  const out: Circle[] = [];
  for (const a of scene.annotations) {
    if (a.type !== "arrow" || !a.toEntity) continue;
    const target = byId.get(a.toEntity);
    const r = discRadius(target, m);
    if (!target || r === undefined) continue;
    const sw = a.width ?? (a.style === "press" ? m.lw * 2 : m.lw * 1.6);
    const tail = a.via ?? a.from;
    const len = Math.hypot(tail.x - target.x, tail.y - target.y) || 1;
    const head = 4 * sw;
    const d = r + m.lw * 1.6 + head / 2;
    out.push({
      x: target.x + ((tail.x - target.x) / len) * d,
      y: target.y + ((tail.y - target.y) / len) * d,
      r: head * 0.7,
    });
  }
  return out;
}

/** Steps of the font size when no place fits (§12: shrink before overlapping). */
const TAG_SCALES = [1, 0.82, 0.68];

/**
 * Places the labels above/below the players (19/11/2026: nothing may cover a disc, the ball or
 * another label). Each label tries its own side, then the opposite one, then right and left, then
 * the same with a smaller font; if nothing is free it takes the place that covers the least.
 */
export function layoutTags(entities: readonly SceneEntity[], m: Metrics, extra: readonly Circle[] = []): TagBox[] {
  const circles = [...obstacles(entities, m), ...extra];
  const placed: TagBox[] = [];
  const gap = m.lw * 2;
  for (const e of entities) {
    if (e.kind !== "player" && e.kind !== "goalkeeper") continue;
    const r = m.pr * (e.size ?? 1);
    const wanted: Array<["top" | "bottom", string]> = [];
    if (e.labelTop) wanted.push(["top", clip(e.labelTop.toUpperCase())]);
    if (e.labelBottom) wanted.push(["bottom", clip(e.labelBottom)]);
    for (const [kind, text] of wanted) {
      const box = (scale: number, side: "above" | "below" | "right" | "left"): TagBox => {
        const size = m.pr * 0.72 * scale;
        const w = kind === "top" ? text.length * size * 0.56 + size * 0.9 : text.length * size * 0.56 + size * 0.4;
        const h = kind === "top" ? size * 1.35 : size * 1.25;
        const at =
          side === "above"
            ? { cx: e.x, cy: e.y - r - gap - h / 2 }
            : side === "below"
              ? { cx: e.x, cy: e.y + r + gap + h / 2 }
              : side === "right"
                ? { cx: e.x + r + gap + w / 2, cy: e.y }
                : { cx: e.x - r - gap - w / 2, cy: e.y };
        return { entity: e.id, kind, text, size, w, h, ...at, opacity: e.opacity };
      };
      const sides: Array<"above" | "below" | "right" | "left"> =
        kind === "top" ? ["above", "below", "right", "left"] : ["below", "above", "right", "left"];
      // First free place in order of preference; when none is free (players crowded together),
      // the place that covers the least: discs and the ball count double.
      let chosen: TagBox | undefined;
      let best: { box: TagBox; cost: number } | undefined;
      for (const scale of TAG_SCALES) {
        for (const side of sides) {
          const b = box(scale, side);
          const cost =
            circles.filter((c) => rectHitsCircle(b, c)).length * 2 +
            placed.filter((p) => rectsOverlap(b, p, m.lw)).length;
          if (cost === 0) {
            chosen = b;
            break;
          }
          if (!best || cost < best.cost) best = { box: b, cost };
        }
        if (chosen) break;
      }
      placed.push(chosen ?? best!.box);
    }
  }
  return placed;
}

function drawTag(out: Primitive[], t: TagBox): void {
  const push = (p: Primitive) => out.push(withOpacity(p, t.opacity));
  if (t.kind === "top") {
    push({ t: "rect", x: t.cx - t.w / 2, y: t.cy - t.h / 2, w: t.w, h: t.h, rx: t.h * 0.3, fill: TAG_FILL });
    push({
      t: "text",
      x: t.cx,
      y: t.cy,
      text: t.text,
      size: t.size,
      weight: 700,
      family: FONT_FAMILY,
      anchor: "middle",
      fill: readableOn(TAG_FILL),
    });
    return;
  }
  push({
    t: "text",
    x: t.cx,
    y: t.cy,
    text: t.text,
    size: t.size,
    weight: 700,
    family: FONT_FAMILY,
    anchor: "middle",
    fill: COLORS.white,
    stroke: COLORS.textOutline,
    lw: t.size * 0.22,
    join: "round",
  });
}

function label(x: number, y: number, text: string, pr: number, fill: string): Primitive {
  const size = text.length > 2 ? pr * 0.95 : pr * 1.2;
  return { t: "text", x, y, text, size, weight: 700, family: FONT_FAMILY, anchor: "middle", fill };
}

function trail(out: Primitive[], e: SceneEntity, teams: Map<string, Team>, m: Metrics): void {
  const tr = e.trail!;
  const color = (e.team && teams.get(e.team)?.primary) || COLORS.white;
  const d: PathCmd[] = [
    { c: "M", x: tr.from.x, y: tr.from.y },
    tr.via ? { c: "Q", cx: tr.via.x, cy: tr.via.y, x: tr.to.x, y: tr.to.y } : { c: "L", x: tr.to.x, y: tr.to.y },
  ];
  out.push({
    t: "path",
    d,
    fill: "none",
    stroke: color,
    lw: m.lw * 0.8,
    cap: "round",
    opacity: 0.55 * e.opacity,
  });
}

// ── annotations ────────────────────────────────────────────────────────────

/** Point at arc length `dist` along a straight or quadratic path (sampled). */
function curve(from: Vec, to: Vec, via?: Vec) {
  const N = via ? 48 : 1;
  const pts: Vec[] = [];
  for (let k = 0; k <= N; k++) {
    const s = k / N;
    const u = 1 - s;
    pts.push(
      via
        ? { x: u * u * from.x + 2 * u * s * via.x + s * s * to.x, y: u * u * from.y + 2 * u * s * via.y + s * s * to.y }
        : { x: from.x + (to.x - from.x) * s, y: from.y + (to.y - from.y) * s },
    );
  }
  const cum = [0];
  for (let k = 1; k < pts.length; k++)
    cum.push(cum[k - 1]! + Math.hypot(pts[k]!.x - pts[k - 1]!.x, pts[k]!.y - pts[k - 1]!.y));
  const length = cum[cum.length - 1]!;
  const at = (dist: number): { p: Vec; dir: Vec } => {
    let k = 1;
    while (k < cum.length - 1 && cum[k]! < dist) k++;
    const a = pts[k - 1]!;
    const b = pts[k]!;
    const seg = cum[k]! - cum[k - 1]!;
    const s = seg > 0 ? (dist - cum[k - 1]!) / seg : 0;
    const dir = seg > 0 ? { x: (b.x - a.x) / seg, y: (b.y - a.y) / seg } : { x: 1, y: 0 };
    return { p: { x: a.x + (b.x - a.x) * s, y: a.y + (b.y - a.y) * s }, dir };
  };
  return { length, at };
}

/** The dribble line: a sine wave along the path, straight for the last stretch (TrainMind's `wavy`). */
function wavy(from: Vec, to: Vec, via: Vec | undefined, pr: number): PathCmd[] {
  const c = curve(from, to, via);
  const amp = pr * 0.32;
  const wl = pr * 1.3;
  const end = Math.max(0, c.length - pr * 1.1);
  const d: PathCmd[] = [{ c: "M", x: from.x, y: from.y }];
  for (let t = wl / 4; t < end; t += wl / 4) {
    const { p, dir } = c.at(t);
    const s = Math.sin((t / wl) * 2 * Math.PI) * amp;
    d.push({ c: "L", x: p.x - dir.y * s, y: p.y + dir.x * s });
  }
  d.push({ c: "L", x: to.x, y: to.y });
  return d;
}

/** The dribble wave along any polyline (used when the arrow is cut at a player's edge). */
function wavyAlong(points: readonly Vec[], pr: number): PathCmd[] {
  const { pts, cum } = samplePath(points);
  const length = cum[cum.length - 1]!;
  const at = (dist: number) => {
    let k = 1;
    while (k < cum.length - 1 && cum[k]! < dist) k++;
    const a = pts[k - 1]!;
    const b = pts[k]!;
    const seg = cum[k]! - cum[k - 1]!;
    const s = seg > 0 ? (dist - cum[k - 1]!) / seg : 0;
    const dir = seg > 0 ? { x: (b.x - a.x) / seg, y: (b.y - a.y) / seg } : { x: 1, y: 0 };
    return { p: { x: a.x + (b.x - a.x) * s, y: a.y + (b.y - a.y) * s }, dir };
  };
  const amp = pr * 0.32;
  const wl = pr * 1.3;
  const end = Math.max(0, length - pr * 1.1);
  const d: PathCmd[] = [{ c: "M", x: pts[0]!.x, y: pts[0]!.y }];
  for (let t = wl / 4; t < end; t += wl / 4) {
    const { p, dir } = at(t);
    const s = Math.sin((t / wl) * 2 * Math.PI) * amp;
    d.push({ c: "L", x: p.x - dir.y * s, y: p.y + dir.x * s });
  }
  d.push({ c: "L", x: pts[pts.length - 1]!.x, y: pts[pts.length - 1]!.y });
  return d;
}

/** Radius of a player's disc, or undefined for entities arrows may end on (cones, goals…). */
function discRadius(e: SceneEntity | undefined, m: Metrics): number | undefined {
  return e && (e.kind === "player" || e.kind === "goalkeeper") ? m.pr * (e.size ?? 1) : undefined;
}

function arrowHead(to: Vec, dir: Vec, sw: number, paint: Paint): Primitive {
  // Like TrainMind's SVG marker: 4 stroke widths long and wide, tip slightly past the end point.
  const L = 4 * sw;
  const tip = { x: to.x + dir.x * 0.6 * sw, y: to.y + dir.y * 0.6 * sw };
  const base = { x: tip.x - dir.x * L, y: tip.y - dir.y * L };
  const n = { x: -dir.y * (L / 2), y: dir.x * (L / 2) };
  return {
    t: "path",
    d: [
      { c: "M", x: tip.x, y: tip.y },
      { c: "L", x: base.x + n.x, y: base.y + n.y },
      { c: "L", x: base.x - n.x, y: base.y - n.y },
      { c: "Z" },
    ],
    ...paint,
  };
}

interface AnnotationContext {
  m: Metrics;
  view: DrawList["view"];
  teams: Map<string, Team>;
  byId: Map<string, SceneEntity>;
  /** Instant of the scene: the lights of Focus and Faro move with it (same t, same picture). */
  t: number;
}

/** A light that breathes: 0–1 with a period of `period` seconds. */
/** Seconds between two pulses of the Focus ring (§16.2). */
export const FOCUS_PULSE = 1.2;

const pulse = (t: number, period: number) => 0.5 + 0.5 * Math.sin((2 * Math.PI * t) / period);

const polyline = (pts: readonly Vec[], close = false): PathCmd[] => {
  const d: PathCmd[] = pts.map((p, k) => ({ c: k ? "L" : "M", x: p.x, y: p.y }));
  if (close) d.push({ c: "Z" });
  return d;
};

/** Offset of the arrow shadow (§16.2: «ombra leggera sotto»), in metres. */
const SHADOW = { dx: 0.18, dy: 0.28, color: pitchObjects.arrowShadow };

function arrow(out: Primitive[], a: Extract<SceneAnnotation, { type: "arrow" }>, ctx: AnnotationContext): void {
  const { m } = ctx;
  const { pr, lw } = m;
  const push = (p: Primitive) => out.push(withOpacity(p, a.opacity));
  const color = a.color ?? (a.style === "press" ? COLORS.press : COLORS.white);
  const sw = a.width ?? (a.style === "press" ? lw * 2 : lw * 1.6);
  if (Math.hypot(a.to.x - a.from.x, a.to.y - a.from.y) < 0.01) return;
  const drawn = a.drawn ?? 1;
  if (drawn <= 0) return;

  // Ends anchored to a player stop at the disc's edge (19/11/2026): the head is never hidden
  // under the disc. The head's tip sticks out 0.6 stroke widths past the end, hence the margin.
  const fromR = discRadius(a.fromEntity ? ctx.byId.get(a.fromEntity) : undefined, m);
  const toR = discRadius(a.toEntity ? ctx.byId.get(a.toEntity) : undefined, m);
  let cut: Vec[] | null = null;
  if (fromR !== undefined || toR !== undefined) {
    let pts = samplePath([a.from, a.to], a.via).pts;
    const fromE = a.fromEntity ? ctx.byId.get(a.fromEntity) : undefined;
    const toE = a.toEntity ? ctx.byId.get(a.toEntity) : undefined;
    if (fromR !== undefined && fromE) pts = cutAtCircle(pts, fromE, fromR + lw * 1.6, "start");
    if (toR !== undefined && toE && pts.length) pts = cutAtCircle(pts, toE, toR + lw * 1.6 + sw * 0.6, "end");
    // Players almost touching: keep the full arrow rather than a stub.
    if (pts.length >= 2 && pathLength(pts) >= Math.max(0.6, sw * 5)) cut = pts;
  }

  // The path, cut at `drawn` for the draw-in reveal; the head goes at the drawn end.
  let to = a.to;
  let dir: Vec;
  let d: PathCmd[];
  if (cut) {
    const pts = truncate(cut, drawn);
    to = pts[pts.length - 1]!;
    const prev = pts[Math.max(0, pts.length - 2)]!;
    const len = Math.hypot(to.x - prev.x, to.y - prev.y) || 1;
    dir = { x: (to.x - prev.x) / len, y: (to.y - prev.y) / len };
    d = a.style === "dribble" ? wavyAlong(pts, pr) : polyline(pts);
  } else if (drawn < 1) {
    const pts = truncate(samplePath([a.from, a.to], a.via).pts, drawn);
    to = pts[pts.length - 1]!;
    const prev = pts[Math.max(0, pts.length - 2)]!;
    const len = Math.hypot(to.x - prev.x, to.y - prev.y) || 1;
    dir = { x: (to.x - prev.x) / len, y: (to.y - prev.y) / len };
    d = a.style === "dribble" ? wavy(a.from, to, undefined, pr) : polyline(pts);
  } else {
    const tail = a.via ?? a.from;
    const len = Math.hypot(a.to.x - tail.x, a.to.y - tail.y) || 1;
    dir = { x: (a.to.x - tail.x) / len, y: (a.to.y - tail.y) / len };
    d =
      a.style === "dribble"
        ? wavy(a.from, a.to, a.via, pr)
        : [
            { c: "M", x: a.from.x, y: a.from.y },
            a.via ? { c: "Q", cx: a.via.x, cy: a.via.y, x: a.to.x, y: a.to.y } : { c: "L", x: a.to.x, y: a.to.y },
          ];
  }
  // Dashes rounded to 0.1 m, as TrainMind does.
  const dash =
    a.style === "run" ? [dm(pr * 0.55), dm(pr * 0.38)] : a.style === "long" ? [dm(pr * 1.1), dm(pr * 0.5)] : undefined;
  const stroke = { fill: "none", lw: sw, join: "round" as const, ...(dash ? { dash } : {}) };
  if (a.shadow) {
    const shift = (c: PathCmd): PathCmd =>
      c.c === "M" || c.c === "L"
        ? { ...c, x: c.x + SHADOW.dx, y: c.y + SHADOW.dy }
        : c.c === "Q"
          ? { ...c, cx: c.cx + SHADOW.dx, cy: c.cy + SHADOW.dy, x: c.x + SHADOW.dx, y: c.y + SHADOW.dy }
          : c;
    push({ t: "path", d: d.map(shift), stroke: SHADOW.color, ...stroke });
    push(arrowHead({ x: to.x + SHADOW.dx, y: to.y + SHADOW.dy }, dir, sw, { fill: SHADOW.color }));
  }
  push({ t: "path", d, stroke: color, ...stroke });
  push(arrowHead(to, dir, sw, { fill: color }));
}

function zone(out: Primitive[], a: Extract<SceneAnnotation, { type: "zone" }>, m: Metrics): void {
  const push = (p: Primitive) => out.push(withOpacity(p, a.opacity));
  const border = a.border ?? a.fill;
  const polygon =
    a.shape === "polygon"
      ? a.points
      : a.shape === "rect"
        ? rectPolygon(a.points[0]!, a.points[1]!)
        : ellipsePolygon(a.points[0]!, a.points[1]!);
  const stroke = { fill: "none", stroke: border, lw: m.lw, opacity: 0.9 };
  if (a.pattern === "stripes") {
    // Diagonal stripes in the border colour (§16.2), a light veil underneath.
    const gap = a.stripeGap ?? Math.max(0.8, m.pr * 0.9);
    const d = hatch(polygon, gap).flatMap(([p, q]): PathCmd[] => [
      { c: "M", x: p.x, y: p.y },
      { c: "L", x: q.x, y: q.y },
    ]);
    push({ t: "path", d: polyline(polygon, true), fill: a.fill, opacity: a.fillOpacity * 0.5 });
    if (d.length)
      push({ t: "path", d, fill: "none", stroke: border, lw: Math.min(gap * 0.35, m.lw * 1.4), opacity: 0.85 });
    push({ t: "path", d: polyline(polygon, true), ...stroke, join: "round" });
    return;
  }
  const fill = { fill: a.fill, opacity: a.fillOpacity };
  if (a.shape === "polygon") {
    const d = polyline(a.points, true);
    push({ t: "path", d, ...fill });
    push({ t: "path", d, ...stroke, join: "round" });
    return;
  }
  const [p, q] = a.points as [Vec, Vec];
  const x = Math.min(p.x, q.x);
  const y = Math.min(p.y, q.y);
  const w = Math.abs(p.x - q.x);
  const h = Math.abs(p.y - q.y);
  if (a.shape === "rect") {
    push({ t: "rect", x, y, w, h, ...fill });
    push({ t: "rect", x, y, w, h, ...stroke });
  } else {
    push({ t: "ellipse", cx: x + w / 2, cy: y + h / 2, rx: w / 2, ry: h / 2, ...fill });
    push({ t: "ellipse", cx: x + w / 2, cy: y + h / 2, rx: w / 2, ry: h / 2, ...stroke });
  }
}

function annotation(out: Primitive[], a: SceneAnnotation, ctx: AnnotationContext): void {
  const { m, view } = ctx;
  const { pr, lw } = m;
  const push = (p: Primitive) => out.push(withOpacity(p, a.opacity));
  switch (a.type) {
    case "arrow":
      arrow(out, a, ctx);
      break;
    case "zone":
      zone(out, a, m);
      break;
    case "line": {
      const pts = truncate(a.points, a.drawn ?? 1);
      if (pts.length < 2) break;
      const gap = a.dashGap ?? pr * 0.35;
      push({
        t: "path",
        d: polyline(pts),
        fill: "none",
        stroke: a.color ?? COLORS.white,
        lw: a.width ?? lw * 1.4,
        cap: "round",
        join: "round",
        ...(a.style === "dashed" ? { dash: [pr * 0.5, gap] } : {}),
      });
      break;
    }
    case "connect": {
      const closed = a.mode === "closed" && a.points.length >= 3;
      const drawn = a.drawn ?? 1;
      if (closed && a.fill && drawn >= 1) push({ t: "path", d: polyline(a.points, true), fill: a.fill, opacity: 0.25 });
      // Each stretch runs from ring to ring, not from centre to centre (19/11/2026).
      const ring = (id: string | undefined) => {
        const e = id ? ctx.byId.get(id) : undefined;
        return e ? m.pr * (e.size ?? 1) * 1.3 + lw * 0.65 : 0;
      };
      const ids = closed ? [...a.members, a.members[0]] : a.members;
      const path = closed ? [...a.points, a.points[0]!] : a.points;
      const stretches: Vec[][] = [];
      for (let k = 1; k < path.length; k++) {
        let seg: Vec[] = [path[k - 1]!, path[k]!];
        const ra = ring(ids[k - 1]);
        const rb = ring(ids[k]);
        if (pathLength(seg) <= ra + rb + lw) continue;
        seg = cutAtCircle(seg, path[k - 1]!, ra, "start");
        seg = cutAtCircle(seg, path[k]!, rb, "end");
        stretches.push(seg);
      }
      // Progressive drawing over the visible stretches only.
      let budget = drawn * stretches.reduce((sum, seg) => sum + pathLength(seg), 0);
      const d: PathCmd[] = [];
      for (const seg of stretches) {
        if (budget <= 0) break;
        const len = pathLength(seg);
        const part = budget >= len ? seg : truncate(seg, budget / len);
        budget -= len;
        d.push(...polyline(part));
      }
      if (d.length) push({ t: "path", d, fill: "none", stroke: a.color, lw: a.width, cap: "round", join: "round" });
      // The linked players are ringed in the link colour (§16.2).
      for (const id of a.members) {
        const e = ctx.byId.get(id);
        if (!e) continue;
        const r = pr * (e.size ?? 1) * 1.3;
        push({ t: "circle", cx: e.x, cy: e.y, r, fill: "none", stroke: a.color, lw: lw * 1.3 });
      }
      break;
    }
    case "text": {
      const size = { s: pr * 1.1, m: pr * 1.6, l: pr * 2.4 }[a.size];
      push({
        t: "text",
        x: a.at.x,
        y: a.at.y,
        text: a.text,
        size,
        weight: 700,
        family: FONT_FAMILY,
        anchor: "middle",
        fill: COLORS.white,
        stroke: COLORS.textOutline,
        lw: size * 0.18,
        join: "round",
      });
      break;
    }
    case "spotlight": {
      const target = ctx.byId.get(a.target);
      const r = pr * (target?.size ?? 1) * 2.2;
      const team = target?.team ? ctx.teams.get(target.team) : undefined;
      const glow = target?.color ?? team?.primary ?? COLORS.white;
      if (a.style === "lightShaft") {
        // The rest of the pitch darkened, a cone of light from above, a pool on the grass (§16.2).
        const pad = Math.max(view.w, view.h) * 10;
        const x = view.x - pad;
        const y = view.y - pad;
        const w = view.w + 2 * pad;
        const h = view.h + 2 * pad;
        push({
          t: "path",
          d: [
            { c: "M", x, y },
            { c: "L", x: x + w, y },
            { c: "L", x: x + w, y: y + h },
            { c: "L", x, y: y + h },
            { c: "Z" },
            { c: "M", x: a.x + r, y: a.y },
            { c: "A", cx: a.x, cy: a.y, r, a0: 0, a1: Math.PI },
            { c: "A", cx: a.x, cy: a.y, r, a0: Math.PI, a1: 2 * Math.PI },
            { c: "Z" },
          ],
          fill: COLORS.spotlight,
          fillRule: "evenodd",
        });
        const top = view.y;
        // The beam sways a little and the pool breathes (MatchMind's «faro 3D»).
        const spread = r * (0.33 + 0.06 * pulse(ctx.t, 2.4));
        push({
          t: "path",
          d: [
            { c: "M", x: a.x - spread, y: top },
            { c: "L", x: a.x + spread, y: top },
            { c: "L", x: a.x + r, y: a.y },
            { c: "L", x: a.x - r, y: a.y },
            { c: "Z" },
          ],
          fill: COLORS.white,
          opacity: 0.16,
        });
        push({
          t: "ellipse",
          cx: a.x,
          cy: a.y,
          rx: r,
          ry: r * 0.8,
          fill: COLORS.white,
          opacity: 0.15 + 0.07 * pulse(ctx.t, 1.6),
        });
        break;
      }
      // Focus: a glowing ring in the player's colour that breathes, with two arcs of light turning around it
      // (§16.2, MatchMind's «luce che ruota»).
      push({ t: "circle", cx: a.x, cy: a.y, r: r * (1.12 + 0.08 * pulse(ctx.t, 1.2)), fill: glow, opacity: 0.18 });
      // The pulse: a ring that leaves the player and fades as it widens, once every 1.2 s.
      const ping = (((ctx.t / FOCUS_PULSE) % 1) + 1) % 1;
      push({
        t: "circle",
        cx: a.x,
        cy: a.y,
        r: r * (1 + 0.55 * ping),
        fill: "none",
        stroke: glow,
        lw: lw * (1.6 - ping),
        opacity: 0.7 * (1 - ping),
      });
      const turn = ctx.t * 1.6;
      for (const start of [turn, turn + Math.PI]) {
        const R = r * 1.28;
        push({
          t: "path",
          d: [
            { c: "M", x: a.x + R * Math.cos(start), y: a.y + R * Math.sin(start) },
            { c: "A", cx: a.x, cy: a.y, r: R, a0: start, a1: start + Math.PI / 3 },
          ],
          fill: "none",
          stroke: glow,
          lw: lw * 1.6,
          cap: "round",
          opacity: 0.9,
        });
      }
      push({ t: "circle", cx: a.x, cy: a.y, r, fill: "none", stroke: glow, lw: lw * 2.2 });
      push({
        t: "circle",
        cx: a.x,
        cy: a.y,
        r: r * 0.8,
        fill: "none",
        stroke: COLORS.white,
        lw: lw * 0.8,
        opacity: 0.8,
      });
      break;
    }
  }
}
