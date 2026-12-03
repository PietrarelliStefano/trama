/**
 * `sceneAt(doc, t)`: what to draw at second `t` (docs/BOARDMIND_PROGETTAZIONE.md §3.2, §5).
 * Pure function: same document and instant, same scene. Preview, export and tests all go through
 * here. The document is assumed valid (`validateBoard`); missing references are skipped, not thrown.
 */
import { cameraAt, type CameraRect } from "./camera";
import { DEFAULT_EASING, ease } from "./easing";
import { clamp01, lerpAngle, lerpDegrees, lerpVec, quadPoint, quadTangent, unit, type Vec } from "./geometry";
import { BALL_OFFSET_RADII, discRadius } from "./size";
import { locate, moveDuration, phaseStart, totalDuration, type TimelinePoint } from "./timeline";
import type {
  Anchor,
  Annotation,
  BoardDoc,
  BoardSettings,
  Entity,
  EntityKind,
  Phase,
  Pitch,
  Pos,
  Reveal,
  Team,
  TeamId,
} from "./types";

// ── Scene types ────────────────────────────────────────────────────────────

/** Movement just made, as a quadratic Bézier from the phase start to the current point. */
export interface SceneTrail {
  from: Vec;
  /** Control point; absent for a straight movement. */
  via?: Vec;
  to: Vec;
}

export interface SceneEntity {
  id: string;
  kind: EntityKind;
  team?: TeamId;
  label?: string;
  /** board/2 style fields, copied from the entity (§4.1). */
  labelTop?: string;
  labelBottom?: string;
  photo?: Entity["photo"];
  size?: number;
  color?: string;
  x: number;
  y: number;
  /** Degrees: the phase orientation `r` if set, otherwise the entity's `rotation`, otherwise 0. */
  rotation: number;
  /** 0–1: fades of `enter`/`exit`. Fully hidden entities are not in the scene. */
  opacity: number;
  /** Ball only: 0 on the ground, 1 at the top of a lofted pass (bigger ball, separate shadow). */
  lift: number;
  /** Only with `settings.showTrails`, for entities that move in the current phase (not the ball). */
  trail?: SceneTrail;
}

interface SceneAnnotationBase {
  id: string;
  /** 0–1, from `reveal`. */
  opacity: number;
  /**
   * `under` is drawn below the entities (zones, lines, arrows: an arrow leaves from under the
   * player, as in TrainMind), `over` above them (texts, spotlight).
   */
  layer: "under" | "over";
}

export type SceneAnnotation =
  | (SceneAnnotationBase & {
      type: "arrow";
      style: "pass" | "run" | "dribble" | "press" | "long";
      from: Vec;
      to: Vec;
      via?: Vec;
      color?: string;
      width?: number;
      shadow?: boolean;
      /** 0–1, `reveal.mode = "draw"`: share of the path drawn (1 = whole). */
      drawn?: number;
      /** Entities the ends are anchored to: the renderer stops the arrow at their edge. */
      fromEntity?: string;
      toEntity?: string;
    })
  | (SceneAnnotationBase & {
      type: "zone";
      shape: "rect" | "ellipse" | "polygon";
      points: Vec[];
      fill: string;
      fillOpacity: number;
      pattern?: "solid" | "stripes";
      stripeGap?: number;
      border?: string;
    })
  | (SceneAnnotationBase & {
      type: "line";
      points: Vec[];
      style: "solid" | "dashed";
      dashGap?: number;
      color?: string;
      width?: number;
      drawn?: number;
    })
  | (SceneAnnotationBase & {
      type: "connect";
      /** Members still on the pitch, already ordered so the line never crosses itself (§4.3). */
      members: string[];
      points: Vec[];
      mode: "open" | "closed";
      color: string;
      width: number;
      fill?: string;
      drawn?: number;
    })
  | (SceneAnnotationBase & { type: "text"; at: Vec; text: string; size: "s" | "m" | "l" })
  | (SceneAnnotationBase & {
      type: "spotlight";
      target: string;
      style: "focus" | "lightShaft";
      x: number;
      y: number;
    });

export interface Scene {
  /** Instant drawn, clamped to [0, duration]. */
  t: number;
  /** Total length of the board, in seconds. */
  duration: number;
  phaseIndex: number;
  phaseId: string;
  /** Progress of the movement towards the current phase, 0–1. */
  progress: number;
  pitch: Pitch;
  teams: Team[];
  settings: BoardSettings;
  /** In drawing order: equipment, then players, then the ball. */
  entities: SceneEntity[];
  /** In drawing order: zones, lines, arrows (`under`), then texts and spotlights (`over`). */
  annotations: SceneAnnotation[];
  caption?: string;
  /** The rectangle the phase camera shows (board/3); absent when the board has no camera: the whole pitch. */
  camera?: CameraRect;
}

export interface SceneOptions {
  /**
   * «Frecce prima del movimento» (§5.4): the annotations of phase i appear during the hold of
   * phase i − 1, so the explanation comes before the movement.
   */
  arrowsBeforeMove?: boolean;
}

/** Distance of the ball from the centre of `id` when it has it, in metres. */
export function ballOffset(doc: BoardDoc, id: string): number {
  const size = doc.entities.find((e) => e.id === id)?.size ?? 1;
  return discRadius(doc) * size * BALL_OFFSET_RADII;
}

/** Default `reveal` (§5.4): at the start of the phase, 0.25 s fade. */
export const DEFAULT_REVEAL = { at: 0, fade: 0.25 } as const;

/** Share of a movement over which the ball turns from the previous direction to the new one. */
const BALL_TURN = 0.25;

// ── Entity motion ──────────────────────────────────────────────────────────

/** Last position of `id` defined in phases 0..i. */
function lastPos(doc: BoardDoc, id: string, i: number): Pos | undefined {
  for (let k = i; k >= 0; k--) {
    const pos = doc.phases[k]!.positions[id];
    if (pos) return pos;
  }
  return undefined;
}

interface Pose {
  x: number;
  y: number;
  r: number | undefined;
  /** Eased local progress (§5.2). */
  q: number;
  from: Pos;
  to: Pos;
  via: Vec | undefined;
  moved: boolean;
}

/** Local progress q of an entity (§5.2): `clamp((p − start) / (end − start))`, then easing. */
function localProgress(doc: BoardDoc, phase: Phase, i: number, id: string, p: number): number {
  if (i === 0) return 1;
  const m = phase.motion?.[id];
  const start = m?.start ?? 0;
  const end = m?.end ?? 1;
  const raw = end > start ? clamp01((p - start) / (end - start)) : p >= start ? 1 : 0;
  return ease(m?.easing ?? DEFAULT_EASING, raw);
}

/** Position of `id` at progress `p` of phase `i`; undefined if it has no position yet. */
function poseAt(doc: BoardDoc, i: number, id: string, p: number): Pose | undefined {
  const phase = doc.phases[i]!;
  const target = phase.positions[id];
  const prev = i > 0 ? lastPos(doc, id, i - 1) : undefined;
  if (!target && !prev) return undefined;
  const from = prev ?? target!;
  const to = target ?? prev!;
  const q = localProgress(doc, phase, i, id, p);
  const via = target && prev ? phase.motion?.[id]?.via : undefined;
  const moved = from !== to && (from.x !== to.x || from.y !== to.y || via !== undefined);
  const at = !moved ? to : via ? quadPoint(from, via, to, q) : lerpVec(from, to, q);
  const r = from.r !== undefined && to.r !== undefined ? lerpDegrees(from.r, to.r, q) : (to.r ?? from.r);
  return { x: at.x, y: at.y, r, q, from, to, via, moved };
}

/** Direction of travel of a moving pose at its current point. */
function tangent(pose: Pose, q: number): Vec | null {
  return unit(
    pose.via
      ? quadTangent(pose.from, pose.via, pose.to, q)
      : { x: pose.to.x - pose.from.x, y: pose.to.y - pose.from.y },
  );
}

/** Direction an entity faces before phase `i`: its last movement, else its orientation, else +x. */
function directionBefore(doc: BoardDoc, i: number, id: string): number {
  for (let k = i - 1; k >= 1; k--) {
    const pose = poseAt(doc, k, id, 1);
    if (pose?.moved) {
      const d = tangent(pose, 1);
      if (d) return Math.atan2(d.y, d.x);
    }
  }
  const r = lastPos(doc, id, Math.max(i - 1, 0))?.r;
  return r !== undefined ? (r * Math.PI) / 180 : 0;
}

/**
 * Where the ball sits when `id` has it (§5.3): 0.6 m ahead in the direction of movement.
 * At the start of a movement the direction turns smoothly from the previous one, so the ball
 * never jumps around the carrier.
 */
function feet(doc: BoardDoc, i: number, id: string, p: number): Vec | undefined {
  const pose = poseAt(doc, i, id, p);
  if (!pose) return undefined;
  let angle = directionBefore(doc, i, id);
  if (pose.moved) {
    const d = tangent(pose, pose.q);
    if (d) angle = lerpAngle(angle, Math.atan2(d.y, d.x), clamp01(pose.q / BALL_TURN));
  }
  const off = ballOffset(doc, id);
  return { x: pose.x + off * Math.cos(angle), y: pose.y + off * Math.sin(angle) };
}

// ── Ball ───────────────────────────────────────────────────────────────────

/** Who has the ball at the end of phase `j` (null: nobody, the ball is free). */
function ownerAtEnd(doc: BoardDoc, j: number, ballId: string): string | null {
  for (let k = j; k >= 0; k--) {
    const phase = doc.phases[k]!;
    const rule = phase.ball;
    if (rule?.type === "carry") return rule.owner;
    if (rule?.type === "pass") return rule.to;
    if (rule?.type === "free" || phase.positions[ballId]) return null;
  }
  return null;
}

interface BallState {
  at: Vec;
  lift: number;
}

/** Position of the main ball under the phase's ball rule (§5.3); undefined = behaves as `free`. */
function ballState(doc: BoardDoc, i: number, p: number, ballId: string): BallState | undefined {
  const phase = doc.phases[i]!;
  const rule = phase.ball;
  if (rule?.type === "free") return undefined;

  if (rule?.type === "pass") {
    const start = rule.start ?? 0;
    const end = rule.end ?? 1;
    if (p < start) return wrap(feet(doc, i, rule.from, p));
    if (p >= end) return wrap(feet(doc, i, rule.to, p));
    const a = feet(doc, i, rule.from, start);
    // The arrival point is where the receiver will be at `end`: the pass lands on their feet.
    const b = feet(doc, i, rule.to, end);
    if (!a || !b) return undefined;
    const s = (p - start) / (end - start);
    return { at: lerpVec(a, b, s), lift: rule.lofted ? 4 * s * (1 - s) : 0 };
  }

  const owner =
    rule?.type === "carry"
      ? rule.owner
      : phase.positions[ballId]
        ? null
        : i > 0
          ? ownerAtEnd(doc, i - 1, ballId)
          : null;
  return owner ? wrap(feet(doc, i, owner, p)) : undefined;
}

const wrap = (at: Vec | undefined): BallState | undefined => (at ? { at, lift: 0 } : undefined);

// ── Visibility (§4.2 enter/exit, §12 implicit enter) ───────────────────────

type Fade = "in" | "out" | null;

interface Visibility {
  /** Visible at the end of the previous phase. */
  before: boolean;
  /** Fade happening in the current phase. */
  fade: Fade;
}

/**
 * Walks phases 0..i. An entity listed in some `enter` stays hidden until that phase; otherwise it
 * appears in the first phase that gives it a position (§12). `exit` hides it until a new `enter`.
 */
function visibility(doc: BoardDoc, i: number, ballId: string | undefined): Map<string, Visibility> {
  const explicit = new Set<string>();
  for (const ph of doc.phases) for (const id of ph.enter ?? []) explicit.add(id);

  const visible = new Map<string, boolean>();
  const appeared = new Set<string>();
  const out = new Map<string, Visibility>();
  for (let k = 0; k <= i; k++) {
    const ph = doc.phases[k]!;
    const enter = new Set(ph.enter);
    const exit = new Set(ph.exit);
    const ballPlaced = ph.ball !== undefined && ph.ball.type !== "free";
    for (const e of doc.entities) {
      const was = visible.get(e.id) ?? false;
      const placed = ph.positions[e.id] !== undefined || (e.id === ballId && ballPlaced);
      let fade: Fade = null;
      if (enter.has(e.id)) fade = was ? null : "in";
      else if (exit.has(e.id)) fade = was ? "out" : null;
      else if (!was && placed && !explicit.has(e.id) && !appeared.has(e.id)) fade = "in";
      if (k === i) out.set(e.id, { before: was, fade });
      const now = fade === "in" ? true : fade === "out" ? false : was;
      if (now) appeared.add(e.id);
      visible.set(e.id, now);
    }
  }
  return out;
}

// ── Annotations ────────────────────────────────────────────────────────────

const ORDER: Record<EntityKind, number> = {
  goal: 0,
  minigoal: 0,
  ladder: 0,
  hurdle: 0,
  cone: 0,
  marker: 0,
  pole: 0,
  mannequin: 0,
  player: 1,
  goalkeeper: 1,
  ball: 2,
};

const ANNOTATION_ORDER: Record<SceneAnnotation["type"], number> = {
  zone: 0,
  connect: 1,
  line: 1,
  arrow: 1,
  text: 2,
  spotlight: 3,
};

function resolve(anchor: Anchor, where: Map<string, Vec>): Vec | undefined {
  if (!("entity" in anchor)) return { x: anchor.x, y: anchor.y };
  const at = where.get(anchor.entity);
  return at ? { x: at.x + (anchor.dx ?? 0), y: at.y + (anchor.dy ?? 0) } : undefined;
}

function resolveAll(anchors: Anchor[], where: Map<string, Vec>): Vec[] | undefined {
  const out: Vec[] = [];
  for (const a of anchors) {
    const v = resolve(a, where);
    if (!v) return undefined;
    out.push(v);
  }
  return out;
}

/**
 * Order of the members of a `connect` so the line never crosses itself (§4.3, criterion 15):
 * open line → along the principal axis of the group; closed zone → by angle around the centroid.
 * Recomputed at every instant, so players who swap places do not tangle the line.
 */
export function connectOrder(points: readonly Vec[], mode: "open" | "closed"): number[] {
  const n = points.length;
  const idx = points.map((_, k) => k);
  if (n < 3) return idx;
  let cx = 0;
  let cy = 0;
  for (const p of points) {
    cx += p.x / n;
    cy += p.y / n;
  }
  if (mode === "closed") {
    const angle = (p: Vec) => Math.atan2(p.y - cy, p.x - cx);
    return idx.sort((a, b) => angle(points[a]!) - angle(points[b]!) || a - b);
  }
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const p of points) {
    sxx += (p.x - cx) ** 2;
    syy += (p.y - cy) ** 2;
    sxy += (p.x - cx) * (p.y - cy);
  }
  // Direction of the largest eigenvalue of the covariance matrix.
  const theta = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const ax = Math.cos(theta);
  const ay = Math.sin(theta);
  const proj = (p: Vec) => (p.x - cx) * ax + (p.y - cy) * ay;
  return idx.sort((a, b) => proj(points[a]!) - proj(points[b]!) || a - b);
}

function sceneAnnotation(
  a: Annotation,
  opacity: number,
  where: Map<string, Vec>,
  visible: ReadonlySet<string>,
  drawn: number | undefined,
): SceneAnnotation | undefined {
  const draw = drawn !== undefined ? { drawn } : {};
  switch (a.type) {
    case "arrow": {
      const from = resolve(a.from, where);
      const to = resolve(a.to, where);
      if (!from || !to) return undefined;
      return {
        id: a.id,
        type: "arrow",
        style: a.style,
        from,
        to,
        ...(a.via ? { via: { x: a.via.x, y: a.via.y } } : {}),
        ...(a.color ? { color: a.color } : {}),
        ...(a.width !== undefined ? { width: a.width } : {}),
        ...(a.shadow !== undefined ? { shadow: a.shadow } : {}),
        ...("entity" in a.from ? { fromEntity: a.from.entity } : {}),
        ...("entity" in a.to ? { toEntity: a.to.entity } : {}),
        ...draw,
        opacity,
        layer: "under",
      };
    }
    case "zone": {
      const points = resolveAll(a.points, where);
      if (!points) return undefined;
      return {
        id: a.id,
        type: "zone",
        shape: a.shape,
        points,
        fill: a.fill,
        fillOpacity: a.opacity,
        ...(a.pattern ? { pattern: a.pattern } : {}),
        ...(a.stripeGap !== undefined ? { stripeGap: a.stripeGap } : {}),
        ...(a.border ? { border: a.border } : {}),
        opacity,
        layer: "under",
      };
    }
    case "line": {
      const points = resolveAll(a.points, where);
      if (!points) return undefined;
      return {
        id: a.id,
        type: "line",
        points,
        style: a.style,
        ...(a.dashGap !== undefined ? { dashGap: a.dashGap } : {}),
        ...(a.color ? { color: a.color } : {}),
        ...(a.width !== undefined ? { width: a.width } : {}),
        ...draw,
        opacity,
        layer: "under",
      };
    }
    case "connect": {
      // §12: the link goes on between the members still on the pitch; under 2 it disappears.
      const members = a.members.filter((m) => visible.has(m) && where.has(m));
      if (members.length < 2) return undefined;
      const pts = members.map((m) => where.get(m)!);
      const order = connectOrder(pts, a.mode);
      return {
        id: a.id,
        type: "connect",
        members: order.map((k) => members[k]!),
        points: order.map((k) => ({ x: pts[k]!.x, y: pts[k]!.y })),
        mode: a.mode,
        color: a.color,
        width: a.width,
        ...(a.fill ? { fill: a.fill } : {}),
        ...draw,
        opacity,
        layer: "under",
      };
    }
    case "text": {
      const at = resolve(a.at, where);
      if (!at) return undefined;
      return { id: a.id, type: "text", at, text: a.text, size: a.size, opacity, layer: "over" };
    }
    case "spotlight": {
      const at = where.get(a.target);
      if (!at) return undefined;
      return {
        id: a.id,
        type: "spotlight",
        target: a.target,
        style: a.style ?? "focus",
        x: at.x,
        y: at.y,
        opacity,
        layer: "over",
      };
    }
  }
}

/** Second at which the annotations of phase `k` start to appear (§5.4). */
function revealTime(doc: BoardDoc, k: number, at: number, before: boolean): number {
  if (before && k > 0) {
    // During the hold of the previous phase.
    const holdStart = phaseStart(doc, k - 1) + moveDuration(doc, k - 1);
    return holdStart + at * doc.phases[k - 1]!.hold;
  }
  return phaseStart(doc, k) + at * moveDuration(doc, k);
}

/**
 * Share of a «draw» annotation still drawn while it retracts on leaving phase `i` (§4.3): 1 until
 * the last `fade` seconds of the phase, then down to 0 at its end. It never starts before the
 * drawing is complete. No retraction in the last phase (the board ends there) or when the next
 * phase has an annotation with the same id (it stays on the pitch).
 */
function retraction(doc: BoardDoc, i: number, id: string, from: number, fade: number, t: number): number {
  if (fade <= 0 || i >= doc.phases.length - 1) return 1;
  if (doc.phases[i + 1]!.annotations.some((a) => a.id === id)) return 1;
  const end = phaseStart(doc, i) + moveDuration(doc, i) + doc.phases[i]!.hold;
  const start = Math.max(end - fade, from + fade);
  if (end <= start) return 1;
  return clamp01((end - t) / (end - start));
}

function fadeIn(t: number, from: number, fade: number): number {
  if (fade <= 0) return t >= from ? 1 : 0;
  return clamp01((t - from) / fade);
}

// ── sceneAt ────────────────────────────────────────────────────────────────

export function sceneAt(doc: BoardDoc, t: number, options: SceneOptions = {}): Scene {
  return buildScene(doc, locate(doc, t), options, false);
}

/**
 * Phase `i` as a still image (thumbnails, PDF pages, TrainMind exercises): movement completed and
 * every annotation of the phase fully visible, whatever its `reveal`.
 */
export function stillScene(doc: BoardDoc, i: number): Scene {
  const index = Math.min(Math.max(Math.trunc(i), 0), doc.phases.length - 1);
  const start = phaseStart(doc, index);
  return buildScene(doc, { t: start + moveDuration(doc, index), index, p: 1, start }, {}, true);
}

function buildScene(doc: BoardDoc, point: TimelinePoint, options: SceneOptions, still: boolean): Scene {
  const { t: time, index: i, p } = point;
  const phase = doc.phases[i]!;
  const ballId = doc.entities.find((e) => e.kind === "ball")?.id;
  const vis = visibility(doc, i, ballId);
  const ball = ballId ? ballState(doc, i, p, ballId) : undefined;

  // Positions of every placed entity, hidden ones included: annotations may be anchored to them.
  const where = new Map<string, Vec>();
  const visible = new Set<string>();
  const entities: SceneEntity[] = [];
  for (const e of doc.entities) {
    const pose = poseAt(doc, i, e.id, p);
    const isMainBall = e.id === ballId && ball !== undefined;
    if (!pose && !isMainBall) continue;
    const at = isMainBall ? ball.at : { x: pose!.x, y: pose!.y };
    where.set(e.id, at);

    const v = vis.get(e.id);
    const q = pose ? pose.q : localProgress(doc, phase, i, e.id, p);
    const opacity = v?.fade === "in" ? q : v?.fade === "out" ? 1 - q : v?.before ? 1 : 0;
    if (opacity <= 0) continue;
    visible.add(e.id);
    entities.push(sceneEntity(e, at, pose, opacity, isMainBall ? ball.lift : 0, doc.settings.showTrails));
  }
  entities.sort((a, b) => ORDER[a.kind] - ORDER[b.kind]);

  const annotations: SceneAnnotation[] = [];
  const before = options.arrowsBeforeMove === true;
  const shown = before && i + 1 < doc.phases.length ? [i, i + 1] : [i];
  for (const k of shown) {
    for (const a of doc.phases[k]!.annotations) {
      const reveal: Reveal = a.reveal ?? DEFAULT_REVEAL;
      const from = revealTime(doc, k, reveal.at, before);
      const progress = still ? 1 : fadeIn(time, from, reveal.fade);
      if (progress <= 0) continue;
      // «draw» (§4.3, v0.2): fully opaque, drawn along its path while `progress` goes 0 → 1.
      const drawMode = reveal.mode === "draw" && (a.type === "arrow" || a.type === "line" || a.type === "connect");
      // …and retracted along the same path at the end of the phase, unless the next phase keeps it.
      const drawn =
        drawMode && !still && k === i
          ? Math.min(progress, retraction(doc, i, a.id, from, reveal.fade, time))
          : progress;
      if (drawn <= 0) continue;
      const item = sceneAnnotation(a, drawMode ? 1 : progress, where, visible, drawMode ? drawn : undefined);
      if (item) annotations.push(item);
    }
  }
  annotations.sort((a, b) => ANNOTATION_ORDER[a.type] - ANNOTATION_ORDER[b.type]);

  return {
    t: time,
    duration: totalDuration(doc),
    phaseIndex: i,
    phaseId: phase.id,
    progress: p,
    pitch: doc.pitch,
    teams: doc.teams,
    settings: doc.settings,
    entities,
    annotations,
    ...(phase.caption !== undefined ? { caption: phase.caption } : {}),
    ...cameraOf(doc, i, p, ballId ? where.get(ballId) : undefined),
  };
}

function cameraOf(doc: BoardDoc, i: number, p: number, ball: Vec | undefined): { camera?: CameraRect } {
  const camera = cameraAt(doc, i, p, ball);
  return camera ? { camera } : {};
}

function sceneEntity(
  e: Entity,
  at: Vec,
  pose: Pose | undefined,
  opacity: number,
  lift: number,
  trails: boolean,
): SceneEntity {
  const out: SceneEntity = {
    id: e.id,
    kind: e.kind,
    x: at.x,
    y: at.y,
    rotation: pose?.r ?? e.rotation ?? 0,
    opacity,
    lift,
  };
  if (e.team !== undefined) out.team = e.team;
  if (e.label !== undefined) out.label = e.label;
  if (e.labelTop !== undefined) out.labelTop = e.labelTop;
  if (e.labelBottom !== undefined) out.labelBottom = e.labelBottom;
  if (e.photo !== undefined) out.photo = e.photo;
  if (e.size !== undefined) out.size = e.size;
  if (e.color !== undefined) out.color = e.color;
  if (trails && e.kind !== "ball" && pose?.moved && pose.q > 0) {
    const from = { x: pose.from.x, y: pose.from.y };
    // De Casteljau: the first part of the curve, up to q, is again a quadratic Bézier.
    out.trail = pose.via
      ? { from, via: lerpVec(pose.from, pose.via, pose.q), to: { x: at.x, y: at.y } }
      : { from, to: { x: at.x, y: at.y } };
  }
  return out;
}
