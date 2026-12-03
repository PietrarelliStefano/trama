/**
 * The editor's brain (§7.2), with no DOM: tools, selection, gestures in metres, shortcuts and
 * the commands of the inspector and the phase strip. Every change of the document goes through
 * `History`, so each user action can be undone (criterion 8).
 */
import {
  addAnnotation,
  addEntity,
  addPhase,
  applyFormation,
  applySpace,
  clampToPitch,
  clearPosition,
  connectEntities,
  duplicateEntities,
  duplicatePhase,
  ensureTeam,
  History,
  moveEntities,
  movePhase,
  positionAt,
  removeAnnotations,
  removeEntities,
  removePhase,
  setBall,
  setMotion,
  setPhase,
  setPhaseCamera,
  type PhaseCamera,
  setPitch,
  setPresence,
  setSettings,
  setTitle,
  snap as snapValue,
  spaceLabel,
  type SpaceKey,
  stillScene,
  updateAnnotation,
  updateAnnotationEverywhere,
  updateEntity,
  type Anchor,
  type Annotation,
  type BallMotion,
  type BoardDoc,
  type BoardSettings,
  type Entity,
  type FormationKey,
  type Motion,
  type NewAnnotation,
  type NewEntity,
  type Patch,
  type PhasePatch,
  type Pitch,
  type Pos,
  type Scene,
  type SceneAnnotation,
  type Vec,
} from "@trama/board-core";
import { pitchObjects } from "@trama/tokens";
import { metrics } from "@trama/board-render";
import { entitiesInBox, hitEntity, hitTest, type Hit } from "./hit";
import { it } from "./it";
import { TOOLS, toolByKey, type ArrowStyle, type Tool } from "./tools";

export interface Modifiers {
  shift?: boolean;
  alt?: boolean;
  meta?: boolean;
  ctrl?: boolean;
}

export interface Selection {
  entities: string[];
  annotation: string | null;
}

/** Minimum pointer travel, in metres, before a press becomes a drag. */
const DRAG_THRESHOLD = 0.3;
/** Shortest arrow, line or zone side that is kept, in metres. */
const MIN_SIZE = 0.8;

type Drag =
  | { kind: "move"; start: Vec; grab: string; origin: Map<string, Pos>; moved: boolean }
  | { kind: "box"; start: Vec; end: Vec; base: string[] }
  | { kind: "arrow"; style: ArrowStyle; from: Anchor; fromPt: Vec; to: Vec }
  | { kind: "pass"; from: string; fromPt: Vec; to: Vec }
  | { kind: "zone"; shape: "rect" | "ellipse"; start: Vec; end: Vec }
  | { kind: "line"; from: Anchor; fromPt: Vec; to: Vec }
  | { kind: "handle"; id: string; part: "from" | "to"; moved: boolean }
  | { kind: "shift"; id: string; start: Vec; original: Annotation; moved: boolean }
  | { kind: "via"; id: string; moved: boolean };

export interface EditorControllerOptions {
  /** Snap positions to the 0.5 m grid (§7.2); Alt inverts it during a drag. */
  snap?: boolean;
}

export class EditorController {
  readonly history: History;
  phase = 0;
  tool: Tool = { kind: "select" };
  toolId = "select";
  selection: Selection = { entities: [], annotation: null };
  snap: boolean;
  /** Box selection rectangle while dragging (for drawing). */
  box: { a: Vec; b: Vec } | null = null;

  private drag: Drag | null = null;
  private polygon: { anchors: Anchor[]; points: Vec[]; cursor: Vec | null } | null = null;
  private listeners = new Set<() => void>();
  private cache: { doc: BoardDoc; phase: number; scene: Scene } | null = null;

  constructor(doc: BoardDoc, options: EditorControllerOptions = {}) {
    this.history = new History(doc);
    this.snap = options.snap ?? true;
  }

  // ── state ────────────────────────────────────────────────────────────────

  get doc(): BoardDoc {
    return this.history.doc;
  }

  /** Subscribes to any change (document, phase, tool, selection, gesture). */
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  /** Loads another board, clearing history and selection. */
  load(doc: BoardDoc): void {
    this.history.reset(doc);
    this.phase = 0;
    this.selection = { entities: [], annotation: null };
    this.drag = null;
    this.polygon = null;
    this.box = null;
    this.emit();
  }

  /** The current phase as edited: movement completed, every annotation visible, trails on. */
  editScene(): Scene {
    const doc = this.doc;
    if (this.cache && this.cache.doc === doc && this.cache.phase === this.phase) return this.cache.scene;
    const scene = stillScene({ ...doc, settings: { ...doc.settings, showTrails: true } }, this.phase);
    this.cache = { doc, phase: this.phase, scene };
    return scene;
  }

  /** Where entities stood in the previous phase, for those that moved (drawn faded). */
  ghosts(): Scene["entities"] {
    if (this.phase === 0) return [];
    const prev = stillScene(this.doc, this.phase - 1).entities;
    const now = new Map(this.editScene().entities.map((e) => [e.id, e]));
    return prev.filter((g) => {
      const e = now.get(g.id);
      return e && (Math.abs(e.x - g.x) > 0.05 || Math.abs(e.y - g.y) > 0.05) && g.kind !== "ball";
    });
  }

  /** What is being drawn right now (arrow, pass, zone, line, polygon), for the preview. */
  preview(): SceneAnnotation | null {
    const d = this.drag;
    const base = { opacity: 0.85, layer: "under" as const };
    if (d?.kind === "arrow")
      return { ...base, id: "_preview", type: "arrow", style: d.style, from: d.fromPt, to: d.to };
    if (d?.kind === "pass") return { ...base, id: "_preview", type: "arrow", style: "pass", from: d.fromPt, to: d.to };
    if (d?.kind === "line") return { ...base, id: "_preview", type: "line", points: [d.fromPt, d.to], style: "solid" };
    if (d?.kind === "zone")
      return {
        ...base,
        id: "_preview",
        type: "zone",
        shape: d.shape,
        points: [d.start, d.end],
        fill: pitchObjects.zone,
        fillOpacity: 0.25,
      };
    if (this.polygon) {
      const pts = this.polygon.cursor ? [...this.polygon.points, this.polygon.cursor] : this.polygon.points;
      if (pts.length >= 2) return { ...base, id: "_preview", type: "line", points: pts, style: "dashed" };
    }
    return null;
  }

  private label(id: string): string {
    const e = this.doc.entities.find((x) => x.id === id);
    return e?.label ?? id;
  }

  // ── tools, phases, selection ─────────────────────────────────────────────

  setTool(id: string): void {
    const def = TOOLS.find((t) => t.id === id);
    if (!def) return;
    this.cancelGesture();
    this.tool = def.tool;
    this.toolId = def.id;
    this.emit();
  }

  setPhase(i: number): void {
    const next = Math.min(Math.max(i, 0), this.doc.phases.length - 1);
    if (next === this.phase) return;
    this.cancelGesture();
    this.phase = next;
    this.selection = { entities: this.selection.entities, annotation: null };
    this.emit();
  }

  select(selection: Partial<Selection>): void {
    this.selection = { entities: selection.entities ?? [], annotation: selection.annotation ?? null };
    this.emit();
  }

  clearSelection(): void {
    this.select({});
  }

  /** The selected annotation in the current phase. */
  selectedAnnotation(): Annotation | undefined {
    const id = this.selection.annotation;
    return id ? this.doc.phases[this.phase]!.annotations.find((a) => a.id === id) : undefined;
  }

  private act(label: string, edit: (doc: BoardDoc) => BoardDoc): void {
    this.history.apply(label, edit);
    this.phase = Math.min(this.phase, this.doc.phases.length - 1);
    this.pruneSelection();
    this.emit();
  }

  private pruneSelection(): void {
    const ids = new Set(this.doc.entities.map((e) => e.id));
    const anns = new Set(this.doc.phases[this.phase]!.annotations.map((a) => a.id));
    this.selection = {
      entities: this.selection.entities.filter((id) => ids.has(id)),
      annotation: this.selection.annotation && anns.has(this.selection.annotation) ? this.selection.annotation : null,
    };
  }

  undo(): void {
    this.cancelGesture();
    this.history.undo();
    this.phase = Math.min(this.phase, this.doc.phases.length - 1);
    this.pruneSelection();
    this.emit();
  }

  redo(): void {
    this.cancelGesture();
    this.history.redo();
    this.phase = Math.min(this.phase, this.doc.phases.length - 1);
    this.pruneSelection();
    this.emit();
  }

  // ── pointer gestures (metres) ────────────────────────────────────────────

  private place(p: Vec, mods: Modifiers): Vec {
    const snapOn = this.snap !== Boolean(mods.alt);
    const q = snapOn
      ? { x: snapValue(p.x), y: snapValue(p.y) }
      : { x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 };
    return clampToPitch(this.doc.pitch, q);
  }

  /** An anchor on the entity under `p`, or a fixed (snapped) point. */
  private anchorAt(p: Vec, mods: Modifiers, exclude?: ReadonlySet<string>): { anchor: Anchor; point: Vec } {
    const scene = this.editScene();
    const { pr } = metrics(scene.pitch, scene.settings.playerSize);
    const e = hitEntity(scene, p, pr, exclude);
    if (e && e.kind !== "ball") return { anchor: { entity: e.id }, point: { x: e.x, y: e.y } };
    const q = this.place(p, mods);
    return { anchor: q, point: q };
  }

  pointerDown(p: Vec, mods: Modifiers = {}): void {
    const tool = this.tool;
    switch (tool.kind) {
      case "select":
        this.downSelect(p, mods);
        break;
      case "entity":
        this.addEntityAt(tool.entity, p, mods);
        break;
      case "arrow":
      case "line": {
        const { anchor, point } = this.anchorAt(p, mods);
        this.drag =
          tool.kind === "arrow"
            ? { kind: "arrow", style: tool.style, from: anchor, fromPt: point, to: point }
            : { kind: "line", from: anchor, fromPt: point, to: point };
        break;
      }
      case "pass": {
        const scene = this.editScene();
        const e = hitEntity(scene, p, metrics(scene.pitch, scene.settings.playerSize).pr);
        if (e && (e.kind === "player" || e.kind === "goalkeeper"))
          this.drag = { kind: "pass", from: e.id, fromPt: { x: e.x, y: e.y }, to: { x: e.x, y: e.y } };
        break;
      }
      case "zone":
        if (tool.shape === "polygon") this.polygonClick(p, mods);
        else {
          const q = this.place(p, mods);
          this.drag = { kind: "zone", shape: tool.shape, start: q, end: q };
        }
        break;
      case "text":
        this.addAnnotationNow(it.actions.text, {
          type: "text",
          at: this.place(p, mods),
          text: it.defaultText,
          size: "m",
        });
        this.setTool("select");
        break;
      case "spotlight": {
        const scene = this.editScene();
        const e = hitEntity(scene, p, metrics(scene.pitch, scene.settings.playerSize).pr);
        if (e) this.addAnnotationNow(it.actions.spotlight, { type: "spotlight", target: e.id });
        break;
      }
    }
    this.emit();
  }

  /**
   * The control point of the selected player's curved path in this phase (§3 v0.2): where it is, and the two ends of the
   * movement for the guide lines. Null when one player is not selected or the path is straight.
   */
  viaHandle(): { id: string; via: Vec; from: Vec; to: Vec } | null {
    if (this.selection.entities.length !== 1 || this.phase === 0) return null;
    const id = this.selection.entities[0]!;
    const via = this.doc.phases[this.phase]!.motion?.[id]?.via;
    const from = positionAt(this.doc, id, this.phase - 1);
    const to = positionAt(this.doc, id, this.phase);
    return via && from && to ? { id, via, from, to } : null;
  }

  private downSelect(p: Vec, mods: Modifiers): void {
    const handle = this.viaHandle();
    if (handle) {
      const scene = this.editScene();
      const { pr } = metrics(scene.pitch, scene.settings.playerSize);
      if (Math.hypot(p.x - handle.via.x, p.y - handle.via.y) <= pr * 0.9) {
        this.drag = { kind: "via", id: handle.id, moved: false };
        return;
      }
    }
    const hit: Hit | undefined = hitTest(this.editScene(), p);
    if (hit?.kind === "entity") {
      let ids = this.selection.entities;
      if (mods.shift) ids = ids.includes(hit.id) ? ids.filter((x) => x !== hit.id) : [...ids, hit.id];
      else if (!ids.includes(hit.id)) ids = [hit.id];
      this.selection = { entities: ids, annotation: null };
      if (!ids.includes(hit.id)) return;
      const origin = new Map<string, Pos>();
      for (const id of ids) {
        const pos = this.editScene().entities.find((e) => e.id === id);
        if (pos) origin.set(id, { x: pos.x, y: pos.y });
      }
      this.drag = { kind: "move", start: p, grab: hit.id, origin, moved: false };
      return;
    }
    if (hit?.kind === "annotation") {
      this.selection = { entities: [], annotation: hit.id };
      const a = this.selectedAnnotation()!;
      if (hit.part !== "body") this.drag = { kind: "handle", id: hit.id, part: hit.part, moved: false };
      else this.drag = { kind: "shift", id: hit.id, start: p, original: a, moved: false };
      return;
    }
    const base = mods.shift ? this.selection.entities : [];
    this.selection = { entities: base, annotation: null };
    this.drag = { kind: "box", start: p, end: p, base };
  }

  pointerMove(p: Vec, mods: Modifiers = {}): void {
    const d = this.drag;
    if (this.polygon) this.polygon.cursor = this.place(p, mods);
    if (!d) {
      if (this.polygon) this.emit();
      return;
    }
    switch (d.kind) {
      case "move": {
        if (!d.moved && Math.hypot(p.x - d.start.x, p.y - d.start.y) < DRAG_THRESHOLD) return;
        if (!d.moved) this.history.begin();
        d.moved = true;
        // The grabbed entity snaps; the others keep their distance from it.
        const grab = d.origin.get(d.grab)!;
        const target = this.place({ x: grab.x + p.x - d.start.x, y: grab.y + p.y - d.start.y }, mods);
        const dx = target.x - grab.x;
        const dy = target.y - grab.y;
        const moves: Record<string, Pos> = {};
        for (const [id, o] of d.origin) {
          const prev = this.doc.phases[this.phase]!.positions[id] ?? positionAt(this.doc, id, this.phase);
          const q = clampToPitch(this.doc.pitch, {
            x: Math.round((o.x + dx) * 100) / 100,
            y: Math.round((o.y + dy) * 100) / 100,
          });
          moves[id] = prev?.r !== undefined ? { ...q, r: prev.r } : q;
        }
        this.history.update((doc) => moveEntities(doc, this.phase, moves));
        break;
      }
      case "box":
        d.end = p;
        this.box = { a: d.start, b: p };
        this.selection = {
          entities: [...new Set([...d.base, ...entitiesInBox(this.editScene(), d.start, p)])],
          annotation: null,
        };
        break;
      case "arrow":
      case "line":
        d.to = this.anchorAt(p, mods).point;
        break;
      case "pass":
        d.to = p;
        break;
      case "zone":
        d.end = this.place(p, mods);
        break;
      case "handle": {
        const { anchor } = this.anchorAt(p, mods);
        if (!d.moved) this.history.begin();
        d.moved = true;
        this.history.update((doc) => this.withEndpoint(doc, d.id, d.part, anchor));
        break;
      }
      case "via": {
        if (!d.moved) this.history.begin();
        d.moved = true;
        const at = clampToPitch(this.doc.pitch, this.place(p, mods));
        const motion = { ...this.doc.phases[this.phase]!.motion?.[d.id], via: { x: at.x, y: at.y } };
        this.history.update((doc) => setMotion(doc, this.phase, d.id, motion));
        break;
      }
      case "shift": {
        const dx = p.x - d.start.x;
        const dy = p.y - d.start.y;
        if (!d.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
        if (!d.moved) this.history.begin();
        d.moved = true;
        const step = (v: number) => (this.snap !== Boolean(mods.alt) ? snapValue(v) : Math.round(v * 100) / 100);
        this.history.update((doc) => this.withShift(doc, d.original, step(dx), step(dy)));
        break;
      }
    }
    this.emit();
  }

  pointerUp(p: Vec, mods: Modifiers = {}): void {
    const d = this.drag;
    this.drag = null;
    this.box = null;
    if (!d) return;
    switch (d.kind) {
      case "move":
        if (d.moved) this.history.end(it.actions.move);
        break;
      case "handle":
      case "shift":
        if (d.moved) this.history.end(it.actions.edit);
        break;
      case "via":
        if (d.moved) this.history.end(it.actions.curve);
        break;
      case "box":
        break;
      case "arrow": {
        const end = this.anchorAt(p, mods, "entity" in d.from ? new Set([d.from.entity]) : undefined);
        if (Math.hypot(end.point.x - d.fromPt.x, end.point.y - d.fromPt.y) >= MIN_SIZE) {
          this.addAnnotationNow(it.actions.arrow, { type: "arrow", style: d.style, from: d.from, to: end.anchor });
        }
        break;
      }
      case "line": {
        const end = this.anchorAt(p, mods);
        if (Math.hypot(end.point.x - d.fromPt.x, end.point.y - d.fromPt.y) >= MIN_SIZE) {
          this.addAnnotationNow(it.actions.line, { type: "line", points: [d.from, end.anchor], style: "solid" });
        }
        break;
      }
      case "zone": {
        const end = this.place(p, mods);
        if (Math.abs(end.x - d.start.x) >= MIN_SIZE && Math.abs(end.y - d.start.y) >= MIN_SIZE) {
          this.addAnnotationNow(it.actions.zone, {
            type: "zone",
            shape: d.shape,
            points: [d.start, end],
            fill: pitchObjects.zone,
            opacity: 0.25,
          });
        }
        break;
      }
      case "pass": {
        const scene = this.editScene();
        const e = hitEntity(scene, p, metrics(scene.pitch, scene.settings.playerSize).pr, new Set([d.from]));
        if (e && (e.kind === "player" || e.kind === "goalkeeper")) this.passTo(d.from, e.id);
        break;
      }
    }
    this.emit();
  }

  /** Abandons the gesture in progress (Esc, pointer cancelled, second finger). */
  cancelGesture(): void {
    if (this.drag && (this.drag.kind === "move" || this.drag.kind === "handle" || this.drag.kind === "shift"))
      this.history.cancel();
    this.drag = null;
    this.box = null;
    this.polygon = null;
  }

  get gestureActive(): boolean {
    return this.drag !== null || this.polygon !== null;
  }

  private withEndpoint(doc: BoardDoc, id: string, part: "from" | "to", anchor: Anchor): BoardDoc {
    const a = this.selectedAnnotationIn(doc, id);
    if (a?.type === "arrow") return updateAnnotation(doc, this.phase, id, { [part]: anchor });
    if (a?.type === "line" && a.points.length === 2) {
      const points = part === "from" ? [anchor, a.points[1]!] : [a.points[0]!, anchor];
      return updateAnnotation(doc, this.phase, id, { points });
    }
    return doc;
  }

  private selectedAnnotationIn(doc: BoardDoc, id: string): Annotation | undefined {
    return doc.phases[this.phase]!.annotations.find((a) => a.id === id);
  }

  /** Moves the fixed points of an annotation; points anchored to entities stay on them. */
  private withShift(doc: BoardDoc, a: Annotation, dx: number, dy: number): BoardDoc {
    const move = (p: Anchor): Anchor => ("entity" in p ? p : { x: p.x + dx, y: p.y + dy });
    switch (a.type) {
      case "arrow":
        return updateAnnotation(doc, this.phase, a.id, {
          from: move(a.from),
          to: move(a.to),
          ...(a.via ? { via: { x: a.via.x + dx, y: a.via.y + dy } } : {}),
        });
      case "zone":
      case "line":
        return updateAnnotation(doc, this.phase, a.id, { points: a.points.map(move) });
      case "text":
        return updateAnnotation(doc, this.phase, a.id, { at: move(a.at) });
      case "spotlight":
      case "connect":
        // Both follow their players: nothing of their own to move.
        return doc;
    }
  }

  private polygonClick(p: Vec, mods: Modifiers): void {
    const { anchor, point } = this.anchorAt(p, mods);
    if (!this.polygon) {
      this.polygon = { anchors: [anchor], points: [point], cursor: null };
      return;
    }
    const first = this.polygon.points[0]!;
    if (this.polygon.points.length >= 3 && Math.hypot(point.x - first.x, point.y - first.y) < MIN_SIZE) {
      this.closePolygon();
      return;
    }
    this.polygon.anchors.push(anchor);
    this.polygon.points.push(point);
  }

  /** Closes the polygon being drawn (Enter, or a click on its first point). */
  closePolygon(): void {
    const poly = this.polygon;
    this.polygon = null;
    if (poly && poly.anchors.length >= 3) {
      this.addAnnotationNow(it.actions.zone, {
        type: "zone",
        shape: "polygon",
        points: poly.anchors,
        fill: pitchObjects.zone,
        opacity: 0.25,
      });
    }
    this.emit();
  }

  // ── creating things ──────────────────────────────────────────────────────

  private nextLabel(team: string | undefined): string {
    const used = new Set(this.doc.entities.filter((e) => e.team === team).map((e) => e.label));
    let n = 1;
    while (used.has(String(n))) n++;
    return String(n);
  }

  addEntityAt(template: NewEntity, p: Vec, mods: Modifiers = {}): string {
    let entity: NewEntity = { ...template };
    if (entity.kind === "goalkeeper") {
      const has = (team: string) => this.doc.entities.some((e) => e.kind === "goalkeeper" && e.team === team);
      entity.team = has("A") && !has("B") ? "B" : "A";
      entity.label = "1";
    } else if (entity.kind === "player") {
      entity = { ...entity, label: this.nextLabel(entity.team) };
    }
    let id = "";
    const at = this.place(p, mods);
    this.act(`${it.actions.add}: ${it.kinds[entity.kind]}`, (doc) => {
      const d = entity.team === "N" ? ensureTeam(doc, "N") : doc;
      const r = addEntity(d, entity, this.phase, at);
      id = r.id;
      return r.doc;
    });
    this.selection = { entities: [id], annotation: null };
    this.emit();
    return id;
  }

  private addAnnotationNow(label: string, a: NewAnnotation): string {
    let id = "";
    this.act(label, (doc) => {
      const r = addAnnotation(doc, this.phase, a);
      id = r.id;
      return r.doc;
    });
    this.selection = { entities: [], annotation: id };
    return id;
  }

  /**
   * «Passaggio» (§7.2): a pass from one player to another happens in the next phase (created if
   * needed), with its arrow; the editor moves to that phase.
   */
  passTo(from: string, to: string): void {
    const target = this.phase + 1;
    this.act(it.actions.pass, (doc) => {
      let d = target >= doc.phases.length ? addPhase(doc, this.phase).doc : doc;
      d = setBall(d, target, { type: "pass", from, to });
      return addAnnotation(d, target, { type: "arrow", style: "pass", from: { entity: from }, to: { entity: to } }).doc;
    });
    this.phase = target;
    this.selection = { entities: [to], annotation: null };
    this.emit();
  }

  /**
   * «Muovi il giocatore lungo la freccia» (§7.2): the player of an arrow starting on them moves
   * to its end in the next phase (created if needed); a dribble also gives them the ball. The
   * arrow moves to that phase too, fixed where it was drawn.
   */
  moveAlongArrow(annotationId: string): void {
    const a = this.doc.phases[this.phase]!.annotations.find((x) => x.id === annotationId);
    if (a?.type !== "arrow" || !("entity" in a.from)) return;
    const who = a.from.entity;
    const fromPos = positionAt(this.doc, who, this.phase);
    const end = "entity" in a.to ? positionAt(this.doc, a.to.entity, this.phase) : a.to;
    if (!fromPos || !end) return;
    const target = this.phase + 1;
    const hasBall = this.doc.entities.some((e) => e.kind === "ball");
    this.act(it.actions.moveAlongArrow, (doc) => {
      let d = target >= doc.phases.length ? addPhase(doc, this.phase).doc : doc;
      const prev = positionAt(d, who, target);
      d = moveEntities(d, target, { [who]: { x: end.x, y: end.y, ...(prev?.r !== undefined ? { r: prev.r } : {}) } });
      if (a.via) d = setMotion(d, target, who, { ...d.phases[target]!.motion?.[who], via: a.via });
      if (a.style === "dribble" && hasBall) d = setBall(d, target, { type: "carry", owner: who });
      d = removeAnnotations(d, this.phase, [a.id]);
      const { id: _id, ...rest } = a;
      return addAnnotation(d, target, { ...rest, from: { x: fromPos.x, y: fromPos.y }, to: { x: end.x, y: end.y } })
        .doc;
    });
    this.phase = target;
    this.selection = { entities: [who], annotation: null };
    this.emit();
  }

  // ── commands (strip, inspector, shortcuts) ───────────────────────────────

  addPhase(): void {
    let index = this.phase;
    this.act(it.actions.addPhase, (doc) => {
      const r = addPhase(doc, this.phase);
      index = r.index;
      return r.doc;
    });
    this.phase = index;
    this.emit();
  }

  duplicatePhase(): void {
    let index = this.phase;
    this.act(it.actions.duplicatePhase, (doc) => {
      const r = duplicatePhase(doc, this.phase);
      index = r.index;
      return r.doc;
    });
    this.phase = index;
    this.emit();
  }

  deletePhase(i = this.phase): void {
    if (this.doc.phases.length <= 1) return;
    this.act(it.actions.deletePhase, (doc) => removePhase(doc, i));
    this.phase = Math.max(0, Math.min(i, this.doc.phases.length - 1) - (i > 0 ? 1 : 0));
    this.emit();
  }

  movePhase(from: number, to: number): void {
    if (to < 0 || to >= this.doc.phases.length || from === to) return;
    this.act(it.actions.movePhase, (doc) => movePhase(doc, from, to));
    if (this.phase === from) this.phase = to;
    this.emit();
  }

  setPhaseProps(patch: PhasePatch): void {
    this.act(patch.caption !== undefined ? it.actions.caption : it.actions.phaseTiming, (doc) =>
      setPhase(doc, this.phase, patch),
    );
  }

  /** The camera of the current phase (board/3); `undefined` keeps the previous phase's. */
  setPhaseCamera(camera: PhaseCamera | undefined): void {
    this.act(it.actions.camera, (doc) => setPhaseCamera(doc, this.phase, camera));
  }

  setBallRule(ball: BallMotion | undefined): void {
    this.act(it.actions.pass, (doc) => setBall(doc, this.phase, ball));
  }

  deleteSelection(): void {
    const { entities, annotation } = this.selection;
    if (entities.length) this.act(it.actions.delete, (doc) => removeEntities(doc, entities));
    else if (annotation) this.act(it.actions.delete, (doc) => removeAnnotations(doc, this.phase, [annotation]));
    this.selection = { entities: [], annotation: null };
    this.emit();
  }

  duplicateSelection(): void {
    const ids = this.selection.entities;
    if (!ids.length) return;
    let created: string[] = [];
    this.act(it.actions.duplicate, (doc) => {
      const r = duplicateEntities(doc, ids, this.phase);
      created = r.ids;
      return r.doc;
    });
    this.selection = { entities: created, annotation: null };
    this.emit();
  }

  updateEntity(id: string, patch: Patch<Omit<Entity, "id">>): void {
    this.act(it.actions.edit, (doc) => updateEntity(doc, id, patch));
  }

  setMotion(id: string, motion: Motion | undefined): void {
    this.act(it.actions.edit, (doc) => setMotion(doc, this.phase, id, motion));
  }

  /** Curved path on/off: a control point offset sideways from the middle of the movement. */
  toggleCurve(id: string, on: boolean): void {
    const to = positionAt(this.doc, id, this.phase);
    const from = this.phase > 0 ? positionAt(this.doc, id, this.phase - 1) : undefined;
    const motion = { ...this.doc.phases[this.phase]!.motion?.[id] };
    if (!on) delete motion.via;
    else if (to && from) {
      const mx = (from.x + to.x) / 2;
      const my = (from.y + to.y) / 2;
      const len = Math.hypot(to.x - from.x, to.y - from.y) || 1;
      const bend = Math.min(8, len * 0.3);
      motion.via = {
        x: Math.round((mx - ((to.y - from.y) / len) * bend) * 10) / 10,
        y: Math.round((my + ((to.x - from.x) / len) * bend) * 10) / 10,
      };
    } else return;
    this.setMotion(id, Object.keys(motion).length ? motion : undefined);
  }

  setPresence(id: string, list: "enter" | "exit", on: boolean): void {
    this.act(it.actions.edit, (doc) => setPresence(doc, this.phase, id, list, on));
  }

  setCarry(id: string, on: boolean): void {
    const current = this.doc.phases[this.phase]!.ball;
    if (on) this.setBallRule({ type: "carry", owner: id });
    else if (current?.type === "carry" && current.owner === id) this.setBallRule(undefined);
  }

  clearPosition(id: string): void {
    this.act(it.actions.edit, (doc) => clearPosition(doc, this.phase, id));
  }

  updateAnnotation(id: string, patch: Parameters<typeof updateAnnotation>[3]): void {
    this.act(it.actions.edit, (doc) => updateAnnotation(doc, this.phase, id, patch));
  }

  /** «Applica a tutte le fasi» for an annotation's style (§2, §4.3). */
  updateAnnotationAll(id: string, patch: Parameters<typeof updateAnnotation>[3]): void {
    this.act(it.actions.edit, (doc) => updateAnnotationEverywhere(doc, id, patch));
  }

  /**
   * «Collega» (§16.1): links the selected players with an open line or a closed zone, or removes
   * their links (`none`). With `allPhases` the same link (same id) goes into every phase.
   */
  connect(mode: "open" | "closed" | "none", allPhases = false, style: { color?: string; width?: number } = {}): void {
    const ids = this.selection.entities;
    if (mode !== "none" && ids.length < 2) return;
    let made: string | null = null;
    this.act(it.actions.connect, (doc) => {
      let out = doc;
      const phases = allPhases ? doc.phases.map((_, i) => i) : [this.phase];
      for (const i of phases) {
        const r = connectEntities(out, i, ids, mode, made ? { ...style, id: made } : style);
        out = r.doc;
        if (i === this.phase || !made) made = r.id ?? made;
      }
      return out;
    });
  }

  /** The Focus / Faro effect on a player in the current phase (§16.1 «Effetti»), or none. */
  effectOf(id: string): "focus" | "lightShaft" | null {
    const s = this.doc.phases[this.phase]!.annotations.find((a) => a.type === "spotlight" && a.target === id);
    return s && s.type === "spotlight" ? (s.style ?? "focus") : null;
  }

  setEffect(id: string, style: "focus" | "lightShaft" | null): void {
    const existing = this.doc.phases[this.phase]!.annotations.find((a) => a.type === "spotlight" && a.target === id);
    this.act(it.actions.spotlight, (doc) => {
      if (!style) return existing ? removeAnnotations(doc, this.phase, [existing.id]) : doc;
      if (existing) return updateAnnotation(doc, this.phase, existing.id, { style });
      return addAnnotation(doc, this.phase, { type: "spotlight", target: id, style }).doc;
    });
  }

  /** Puts a template of space on the board (§7.3): one undo step, back to the first phase. */
  applySpace(key: SpaceKey): void {
    this.cancelGesture();
    this.selection = { entities: [], annotation: null };
    this.phase = 0;
    this.act(`${it.actions.space} ${spaceLabel(key).name}`, (doc) => applySpace(doc, key));
  }

  applyFormation(team: "A" | "B", key: FormationKey): void {
    this.act(`${it.actions.formation} ${key}`, (doc) => applyFormation(doc, team, key, this.phase));
  }

  setTitle(title: string): void {
    this.act(it.actions.settings, (doc) => setTitle(doc, title));
  }

  setSettings(patch: Partial<BoardSettings>): void {
    this.act(it.actions.settings, (doc) => setSettings(doc, patch));
  }

  setPitch(patch: Partial<Pitch>): void {
    this.act(it.actions.settings, (doc) => setPitch(doc, patch));
  }

  /** Text for the ball rule of the current phase, for the inspector. */
  ballSummary(): string {
    const b = this.doc.phases[this.phase]!.ball;
    if (!b) return it.inspector.ballNone;
    if (b.type === "free") return it.inspector.ballFree;
    if (b.type === "carry") return it.inspector.ballCarry(this.label(b.owner));
    return it.inspector.ballPass(this.label(b.from), this.label(b.to));
  }

  // ── keyboard (§7.2) ──────────────────────────────────────────────────────

  /** Handles a key; returns true when it was used. Typing in fields must not reach here. */
  key(key: string, mods: Modifiers = {}): boolean {
    const cmd = mods.meta || mods.ctrl;
    if (cmd && (key === "z" || key === "Z")) {
      if (mods.shift) this.redo();
      else this.undo();
      return true;
    }
    if (cmd && (key === "y" || key === "Y")) {
      this.redo();
      return true;
    }
    if (cmd && (key === "d" || key === "D")) {
      this.duplicateSelection();
      return true;
    }
    if (cmd) return false;
    switch (key) {
      case "Escape":
        if (this.gestureActive) this.cancelGesture();
        else if (this.tool.kind !== "select") this.setTool("select");
        else this.clearSelection();
        this.emit();
        return true;
      case "Enter":
        if (this.polygon) {
          this.closePolygon();
          return true;
        }
        return false;
      case "Delete":
      case "Backspace":
        this.deleteSelection();
        return true;
      case "n":
      case "N":
        this.addPhase();
        return true;
      case "ArrowLeft":
        this.setPhase(this.phase - 1);
        return true;
      case "ArrowRight":
        this.setPhase(this.phase + 1);
        return true;
    }
    const def = toolByKey(key);
    if (def) {
      this.setTool(def.id);
      return true;
    }
    return false;
  }
}
