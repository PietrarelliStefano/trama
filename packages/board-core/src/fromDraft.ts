/**
 * «Lavagna da testo» (Trama Board v0.3, BOARDMIND_PROGETTAZIONE.md §11): what the AI writes from a coach's
 * description — entities and, phase by phase, their positions in metres, the ball and a few arrows — becomes a
 * `board/2` document. Pure and defensive: unknown ids are dropped, positions kept inside the pitch's margin,
 * whoever is not placed in a phase stays where they were, and the result is validated.
 */
import { createBoard } from "./create";
import { LIMITS } from "./limits";
import type { BoardDoc } from "./types";
import { validateBoard } from "./validate";

export interface BoardDraft {
  title: string;
  pitch: "full" | "half";
  entities: { id: string; kind: "player" | "goalkeeper" | "ball" | "cone"; team: "A" | "B" | null; label: string }[];
  phases: {
    caption: string;
    positions: { id: string; x: number; y: number }[];
    ball: { owner: string | null; passTo: string | null };
    arrows: {
      style: "pass" | "run" | "dribble" | "press";
      from: string | null;
      fromX: number;
      fromY: number;
      to: string | null;
      toX: number;
      toY: number;
    }[];
  }[];
}

const PITCHES = {
  full: { kind: "full", w: 105, h: 68 },
  half: { kind: "half", w: 52.5, h: 68 },
} as const;

const safeId = (s: string, k: number) => {
  const id = String(s ?? "")
    .trim()
    .replace(/[^\w-]/g, "")
    .slice(0, 24);
  return id || `e${k + 1}`;
};

export function boardFromDraft(draft: BoardDraft, options: { id?: string; now?: string } = {}): BoardDoc {
  const pitchOf = PITCHES[draft.pitch === "half" ? "half" : "full"];
  const base = createBoard({
    title:
      String(draft.title ?? "")
        .trim()
        .slice(0, 120) || "Lavagna",
    ...(options.id ? { id: options.id } : {}),
    ...(options.now ? { now: options.now } : {}),
  });
  const m = LIMITS.outOfPitchMargin;
  const clamp = (v: number, max: number) => Math.round(Math.min(max + m, Math.max(-m, Number(v) || 0)) * 10) / 10;

  // Entities: unique ids, one ball at most, within the limit.
  const seen = new Set<string>();
  let balls = 0;
  const entities: BoardDoc["entities"] = [];
  const idMap = new Map<string, string>();
  (draft.entities ?? []).forEach((e, k) => {
    if (entities.length >= LIMITS.maxEntities) return;
    let id = safeId(e.id, k);
    while (seen.has(id)) id = `${id}x`;
    const kind = ["player", "goalkeeper", "ball", "cone"].includes(e.kind) ? e.kind : "player";
    if (kind === "ball" && balls++) return;
    seen.add(id);
    // A repeated id of the draft keeps pointing at its first entity; the new id points at itself.
    if (!idMap.has(String(e.id))) idMap.set(String(e.id), id);
    idMap.set(id, id);
    const label = String(e.label ?? "").slice(0, 4);
    entities.push({
      id,
      kind,
      ...((kind === "player" || kind === "goalkeeper") && (e.team === "A" || e.team === "B") ? { team: e.team } : {}),
      ...(label && kind !== "ball" && kind !== "cone" ? { label } : {}),
    });
  });
  const known = (id: string | null) => (id === null ? null : (idMap.get(String(id)) ?? null));

  // Phases: positions carried over, ball and arrows only between known entities.
  const last = new Map<string, { x: number; y: number }>();
  const phases: BoardDoc["phases"] = (draft.phases ?? []).slice(0, LIMITS.maxPhases).map((p, k) => {
    for (const pos of p.positions ?? []) {
      const id = known(pos.id);
      if (id) last.set(id, { x: clamp(pos.x, pitchOf.w), y: clamp(pos.y, pitchOf.h) });
    }
    const positions = Object.fromEntries(
      entities.flatMap((e) => (last.has(e.id) ? [[e.id, { ...last.get(e.id)! }]] : [])),
    );
    const owner = known(p.ball?.owner ?? null);
    const to = known(p.ball?.passTo ?? null);
    const ballRule =
      owner && to && owner !== to
        ? { ball: { type: "pass" as const, from: owner, to } }
        : owner
          ? { ball: { type: "carry" as const, owner } }
          : {};
    const annotations = (p.arrows ?? []).slice(0, Math.min(8, LIMITS.maxAnnotationsPerPhase)).map((a, n) => {
      const from = known(a.from);
      const toId = known(a.to);
      return {
        id: `a${k + 1}_${n + 1}`,
        type: "arrow" as const,
        style: ["pass", "run", "dribble", "press"].includes(a.style) ? a.style : ("run" as const),
        from: from ? { entity: from } : { x: clamp(a.fromX, pitchOf.w), y: clamp(a.fromY, pitchOf.h) },
        to: toId ? { entity: toId } : { x: clamp(a.toX, pitchOf.w), y: clamp(a.toY, pitchOf.h) },
      };
    });
    const caption = String(p.caption ?? "")
      .trim()
      .slice(0, 200);
    return {
      id: `f${k + 1}`,
      duration: k === 0 ? 0 : 2,
      hold: 1,
      positions,
      annotations,
      ...ballRule,
      ...(caption ? { caption } : {}),
    };
  });
  // An entity never placed cannot stay in the document.
  const placed = new Set(phases.flatMap((p) => Object.keys(p.positions)));
  const kept = entities.filter((e) => placed.has(e.id));
  const doc: BoardDoc = {
    ...base,
    pitch: { ...base.pitch, ...pitchOf },
    entities: kept,
    phases: phases.length
      ? phases.map((p) => {
          const ball = p.ball;
          const ok =
            !ball ||
            (ball.type === "carry" && placed.has(ball.owner)) ||
            (ball.type === "pass" && placed.has(ball.from) && placed.has(ball.to));
          const { ball: _b, ...rest } = p;
          return ok ? p : rest;
        })
      : base.phases,
    settings: { ...base.settings, showTrails: true },
  };
  const checked = validateBoard(doc);
  if (!checked.ok) throw new Error(checked.errors.map((e) => e.message).join("; "));
  return checked.doc;
}
