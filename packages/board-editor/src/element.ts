/**
 * `<mind-board-editor>` (docs/BOARDMIND_PROGETTAZIONE.md §3.1, §7): the board editor as a Web
 * Component without framework, so TrainMind (plain JS) and MatchMind (React, with a thin
 * wrapper) can both host it.
 *
 *   const el = document.createElement("mind-board-editor");
 *   el.doc = board;                                   // BoardDoc
 *   el.addEventListener("change", (e) => save(e.detail.doc));
 *
 * Layout (§7.1): tools on the left, pitch in the middle (previous phase faded, trails), inspector
 * on the right, phase strip with play underneath. Works with mouse, pen and touch (§7.2).
 */
import {
  createBoard,
  FORMATION_KEYS,
  locate,
  phaseStart,
  positionAt,
  sceneAt,
  stillScene,
  totalDuration,
  type Annotation,
  type BoardDoc,
  type Entity,
  type FormationKey,
  type Vec,
} from "@mind/board-core";
import {
  buildDrawList,
  drawListToCanvas,
  metrics,
  renderSvg,
  toMetres,
  type Camera,
  type Primitive,
  type Viewport,
} from "@mind/board-render";
import { EditorController } from "./controller";
import { ICONS } from "./icons";
import { it } from "./it";
import { STYLES } from "./styles";
import { TOOLS } from "./tools";

export interface BoardChangeDetail {
  doc: BoardDoc;
}

const LONG_PRESS_MS = 550;
const MAX_ZOOM = 6;

/** Minimal DOM builder: `h("button", { class: "x", onclick }, child, …)`. */
function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> = {},
  ...children: Array<Node | string | null | undefined | false>
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v as EventListener);
    else if (k === "html") el.innerHTML = String(v);
    else if (k in el && k !== "list" && k !== "form") (el as unknown as Record<string, unknown>)[k] = v;
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
}

const pct = (v: number | undefined, fallback: number) => Math.round((v ?? fallback) * 100);

export class BoardEditorElement extends HTMLElement {
  private ctrl = new EditorController(createBoard());
  private root: ShadowRoot;
  private canvas!: HTMLCanvasElement;
  private inspector!: HTMLElement;
  private strip!: HTMLElement;
  private toolbar!: HTMLElement;
  private topbar!: HTMLElement;
  private caption!: HTMLElement;
  private menu!: HTMLElement;
  private viewport: Viewport | null = null;
  private camera: Camera = { zoom: 1, cx: 0, cy: 0 };
  private frame = 0;
  private playing = false;
  private t = 0;
  private lastTick = 0;
  private emitted: BoardDoc | null = null;
  private stripDoc: BoardDoc | null = null;
  private inspectorKey = "";
  private pointers = new Map<number, { x: number; y: number }>();
  private pinch: { dist: number; zoom: number; center: Vec; camera: Camera } | null = null;
  private longPress: { timer: number; x: number; y: number } | null = null;
  private resize: ResizeObserver | null = null;

  constructor() {
    super();
    this.root = this.attachShadow({ mode: "open" });
    this.build();
    this.ctrl.subscribe(() => this.onChange());
  }

  // ── public API ───────────────────────────────────────────────────────────

  get doc(): BoardDoc {
    return this.ctrl.doc;
  }

  set doc(doc: BoardDoc) {
    this.pause();
    this.ctrl.load(doc);
    this.emitted = doc;
    this.camera = { zoom: 1, cx: 0, cy: 0 };
  }

  /** The editor logic, for hosts that need finer control (and for tests). */
  get controller(): EditorController {
    return this.ctrl;
  }

  undo(): void {
    this.ctrl.undo();
  }

  redo(): void {
    this.ctrl.redo();
  }

  play(): void {
    if (this.playing) return;
    this.ctrl.cancelGesture();
    this.playing = true;
    // From the selected phase: the end of the previous pause, so its movement is seen whole.
    const i = this.ctrl.phase;
    this.t = i === 0 ? 0 : Math.max(0, phaseStart(this.doc, i) - Math.min(0.4, this.doc.phases[i - 1]!.hold));
    this.lastTick = performance.now();
    this.renderTopbar();
    this.schedule();
  }

  pause(): void {
    if (!this.playing) return;
    this.playing = false;
    // Back to editing on the phase where playback stopped.
    this.ctrl.setPhase(locate(this.doc, this.t).index);
    this.renderTopbar();
    this.schedule();
  }

  connectedCallback(): void {
    if (!this.hasAttribute("tabindex")) this.tabIndex = 0;
    this.resize = new ResizeObserver(() => this.schedule());
    this.resize.observe(this.canvas);
    this.onChange();
  }

  disconnectedCallback(): void {
    this.resize?.disconnect();
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  // ── structure ────────────────────────────────────────────────────────────

  private build(): void {
    this.root.append(h("style", { textContent: STYLES }));
    this.toolbar = h("div", {
      class: "toolbar",
      role: "toolbar",
      "aria-label": it.editorLabel,
      "aria-orientation": "vertical",
    });
    this.topbar = h("div", { class: "topbar" });
    this.canvas = h("canvas", { "aria-label": it.canvasLabel, role: "img" });
    this.menu = h("div", { class: "menu", role: "menu", "aria-label": it.contextMenu, hidden: true });
    this.caption = h("div", { class: "caption", "aria-live": "polite" });
    this.inspector = h("aside", { class: "inspector" });
    this.strip = h("div", { class: "strip" });
    const stage = h("div", { class: "stage" }, this.canvas, this.menu);
    this.root.append(
      h(
        "div",
        { class: "editor" },
        this.toolbar,
        h("div", { class: "main" }, this.topbar, stage, this.caption),
        this.inspector,
        this.strip,
      ),
    );

    this.buildToolbar();
    this.canvas.addEventListener("pointerdown", (e) => this.onPointerDown(e));
    this.canvas.addEventListener("pointermove", (e) => this.onPointerMove(e));
    this.canvas.addEventListener("pointerup", (e) => this.onPointerUp(e));
    this.canvas.addEventListener("pointercancel", (e) => this.onPointerCancel(e));
    this.canvas.addEventListener("dblclick", () => this.ctrl.closePolygon());
    this.canvas.addEventListener("wheel", (e) => this.onWheel(e), { passive: false });
    this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    this.addEventListener("keydown", (e) => this.onKey(e));
  }

  private buildToolbar(): void {
    const groups = new Map<string, HTMLElement>();
    for (const def of TOOLS) {
      let g = groups.get(def.group);
      if (!g) {
        g = h("div", { class: "group", role: "group", "aria-label": it.groups[def.group] });
        groups.set(def.group, g);
        this.toolbar.append(g);
      }
      const title = def.key ? `${def.label} (${def.key})` : def.label;
      g.append(
        h("button", {
          class: "tool",
          "data-tool": def.id,
          title,
          "aria-label": title,
          "aria-pressed": "false",
          html: ICONS[def.id] ?? "",
          onclick: () => {
            this.pause();
            this.ctrl.setTool(def.id);
          },
        }),
      );
    }
  }

  // ── reacting to changes ──────────────────────────────────────────────────

  private onChange(): void {
    const doc = this.ctrl.doc;
    if (doc !== this.emitted && !this.ctrl.gestureActive) {
      this.emitted = doc;
      this.dispatchEvent(
        new CustomEvent<BoardChangeDetail>("change", { detail: { doc }, bubbles: true, composed: true }),
      );
    }
    for (const b of this.toolbar.querySelectorAll<HTMLButtonElement>(".tool")) {
      b.setAttribute("aria-pressed", String(b.dataset.tool === this.ctrl.toolId));
    }
    this.canvas.dataset.tool = this.ctrl.tool.kind;
    this.renderTopbar();
    this.renderStrip();
    this.renderInspector();
    this.schedule();
  }

  private schedule(): void {
    if (!this.frame && this.isConnected) this.frame = requestAnimationFrame((now) => this.draw(now));
  }

  // ── drawing ──────────────────────────────────────────────────────────────

  private draw(now: number): void {
    this.frame = 0;
    const rect = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;

    const doc = this.doc;
    if (this.playing) {
      const total = totalDuration(doc);
      this.t += (now - this.lastTick) / 1000;
      this.lastTick = now;
      if (this.t >= total) {
        this.t = total;
        this.pause();
        return;
      }
      const scene = sceneAt(doc, this.t);
      this.caption.textContent = scene.caption ?? "";
      this.viewport = drawListToCanvas(ctx, buildDrawList(scene), width, height, this.cameraFor(doc));
      this.updateTime(scene.phaseIndex);
      if (this.playing) this.schedule();
      return;
    }

    const base = this.ctrl.editScene();
    const preview = this.ctrl.preview();
    const scene = preview ? { ...base, annotations: [...base.annotations, preview] } : base;
    this.caption.textContent = doc.phases[this.ctrl.phase]!.caption ?? "";
    const list = buildDrawList(scene, { selected: this.ctrl.selection.entities, ghost: this.ctrl.ghosts() });
    list.primitives.push(...this.overlays(scene));
    this.viewport = drawListToCanvas(ctx, list, width, height, this.cameraFor(doc));
  }

  private cameraFor(_doc: BoardDoc): Camera | undefined {
    return this.camera.zoom === 1 ? undefined : this.camera;
  }

  /** Selection handles and the box selection, drawn above the scene. */
  private overlays(scene: ReturnType<EditorController["editScene"]>): Primitive[] {
    const out: Primitive[] = [];
    const { pr, lw } = metrics(scene.pitch, scene.settings.playerSize);
    const hl = "#FFE15A";
    const box = this.ctrl.box;
    if (box) {
      out.push({
        t: "rect",
        x: Math.min(box.a.x, box.b.x),
        y: Math.min(box.a.y, box.b.y),
        w: Math.abs(box.a.x - box.b.x),
        h: Math.abs(box.a.y - box.b.y),
        fill: "rgba(255,225,90,.12)",
        stroke: hl,
        lw,
        dash: [pr * 0.4, pr * 0.3],
      });
    }
    const id = this.ctrl.selection.annotation;
    const a = id ? scene.annotations.find((x) => x.id === id) : undefined;
    if (a) {
      const handle = (p: Vec) =>
        out.push({ t: "circle", cx: p.x, cy: p.y, r: pr * 0.5, fill: hl, stroke: "#1e1e1e", lw: lw * 0.6 });
      if (a.type === "arrow") {
        handle(a.from);
        handle(a.to);
      } else if (a.type === "line" || a.type === "zone") a.points.forEach(handle);
      else if (a.type === "text") handle(a.at);
      else if (a.type === "spotlight") handle(a);
    }
    return out;
  }

  // ── pointer input ────────────────────────────────────────────────────────

  private metresOf(e: PointerEvent | WheelEvent): Vec | null {
    if (!this.viewport) return null;
    const rect = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    return toMetres(this.viewport, (e.clientX - rect.left) * dpr, (e.clientY - rect.top) * dpr);
  }

  private mods(e: PointerEvent | KeyboardEvent) {
    return { shift: e.shiftKey, alt: e.altKey, meta: e.metaKey, ctrl: e.ctrlKey };
  }

  private onPointerDown(e: PointerEvent): void {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    this.closeMenu();
    this.focus({ preventScroll: true });
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.playing) this.pause();
    if (this.pointers.size === 2) {
      // Second finger: pinch to zoom and pan, never an edit.
      this.ctrl.cancelGesture();
      this.cancelLongPress();
      const [p, q] = [...this.pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const center = this.metresOf({ clientX: (p.x + q.x) / 2, clientY: (p.y + q.y) / 2 } as PointerEvent);
      this.pinch = {
        dist: Math.hypot(p.x - q.x, p.y - q.y),
        zoom: this.camera.zoom,
        center: center ?? { x: 0, y: 0 },
        camera: { ...this.currentCamera() },
      };
      this.schedule();
      return;
    }
    if (this.pointers.size > 2) return;
    const m = this.metresOf(e);
    if (!m) return;
    if (e.pointerType !== "mouse") {
      this.longPress = {
        timer: window.setTimeout(() => this.openMenu(e.clientX, e.clientY), LONG_PRESS_MS),
        x: e.clientX,
        y: e.clientY,
      };
    }
    this.ctrl.pointerDown(m, this.mods(e));
  }

  private onPointerMove(e: PointerEvent): void {
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.longPress && Math.hypot(e.clientX - this.longPress.x, e.clientY - this.longPress.y) > 8)
      this.cancelLongPress();
    if (this.pinch && this.pointers.size >= 2) {
      const [p, q] = [...this.pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const zoom = Math.min(
        MAX_ZOOM,
        Math.max(1, (this.pinch.zoom * Math.hypot(p.x - q.x, p.y - q.y)) / this.pinch.dist),
      );
      // Keep the metres under the fingers' midpoint where they were.
      this.setZoom(zoom, this.pinch.center);
      return;
    }
    if (this.pointers.size > 1) return;
    const m = this.metresOf(e);
    if (m) this.ctrl.pointerMove(m, this.mods(e));
  }

  private onPointerUp(e: PointerEvent): void {
    this.cancelLongPress();
    this.pointers.delete(e.pointerId);
    if (this.pinch) {
      if (this.pointers.size === 0) this.pinch = null;
      return;
    }
    const m = this.metresOf(e);
    if (m) this.ctrl.pointerUp(m, this.mods(e));
  }

  private onPointerCancel(e: PointerEvent): void {
    this.cancelLongPress();
    this.pointers.delete(e.pointerId);
    if (this.pointers.size === 0) this.pinch = null;
    this.ctrl.cancelGesture();
    this.onChange();
  }

  private onWheel(e: WheelEvent): void {
    if (!(e.ctrlKey || e.metaKey) && this.camera.zoom === 1) return;
    e.preventDefault();
    const m = this.metresOf(e);
    if (!m) return;
    if (e.ctrlKey || e.metaKey) this.setZoom(this.camera.zoom * Math.exp(-e.deltaY * 0.01), m);
    else if (this.viewport) {
      const dpr = window.devicePixelRatio || 1;
      const cam = this.currentCamera();
      this.camera = {
        ...cam,
        cx: cam.cx + (e.deltaX * dpr) / this.viewport.scale,
        cy: cam.cy + (e.deltaY * dpr) / this.viewport.scale,
      };
      this.schedule();
    }
  }

  private currentCamera(): Camera {
    if (this.camera.zoom !== 1) return this.camera;
    return { zoom: 1, cx: this.doc.pitch.w / 2, cy: this.doc.pitch.h / 2 };
  }

  private viewCentre(): Vec {
    const cam = this.currentCamera();
    return { x: cam.cx, y: cam.cy };
  }

  /** Zooms keeping the point `anchor` (metres) under the same pixel. */
  private setZoom(zoom: number, anchor: Vec): void {
    const z = Math.min(MAX_ZOOM, Math.max(1, zoom));
    const was = this.camera.zoom;
    if (z === 1) this.camera = { zoom: 1, cx: 0, cy: 0 };
    else {
      const cam = this.currentCamera();
      const k = cam.zoom / z;
      this.camera = { zoom: z, cx: anchor.x + (cam.cx - anchor.x) * k, cy: anchor.y + (cam.cy - anchor.y) * k };
    }
    // The zoom buttons enable or disable at the edges.
    if ((was === 1) !== (z === 1) || z === MAX_ZOOM || was === MAX_ZOOM) this.renderTopbar();
    this.schedule();
  }

  private cancelLongPress(): void {
    if (this.longPress) window.clearTimeout(this.longPress.timer);
    this.longPress = null;
  }

  // ── long-press menu (§7.2, touch) ────────────────────────────────────────

  private openMenu(clientX: number, clientY: number): void {
    this.longPress = null;
    this.ctrl.cancelGesture();
    const { entities, annotation } = this.ctrl.selection;
    if (!entities.length && !annotation) return;
    const items: HTMLElement[] = [];
    if (entities.length)
      items.push(
        h("button", {
          role: "menuitem",
          textContent: it.actions.duplicate,
          onclick: () => (this.ctrl.duplicateSelection(), this.closeMenu()),
        }),
      );
    const a = this.ctrl.selectedAnnotation();
    if (a?.type === "arrow" && "entity" in a.from) {
      items.push(
        h("button", {
          role: "menuitem",
          textContent: it.actions.moveAlongArrow,
          onclick: () => (this.ctrl.moveAlongArrow(a.id), this.closeMenu()),
        }),
      );
    }
    items.push(
      h("button", {
        role: "menuitem",
        class: "danger",
        textContent: it.actions.delete,
        onclick: () => (this.ctrl.deleteSelection(), this.closeMenu()),
      }),
    );
    this.menu.replaceChildren(...items);
    const rect = this.canvas.getBoundingClientRect();
    this.menu.style.left = `${Math.min(clientX - rect.left, rect.width - 180)}px`;
    this.menu.style.top = `${Math.min(clientY - rect.top, rect.height - 140)}px`;
    this.menu.hidden = false;
    (items[0] as HTMLButtonElement | undefined)?.focus();
  }

  private closeMenu(): void {
    this.menu.hidden = true;
  }

  // ── keyboard (§7.2) ──────────────────────────────────────────────────────

  private onKey(e: KeyboardEvent): void {
    // Shortcuts are off while typing in a field of the inspector.
    const typing = e
      .composedPath()
      .some(
        (n) =>
          n instanceof HTMLElement &&
          (n.tagName === "INPUT" || n.tagName === "TEXTAREA" || n.tagName === "SELECT" || n.isContentEditable),
      );
    if (typing) return;
    if (e.key === " ") {
      e.preventDefault();
      if (this.playing) this.pause();
      else this.play();
      return;
    }
    if (this.ctrl.key(e.key, this.mods(e))) {
      e.preventDefault();
      if (this.playing) this.pause();
    }
  }

  // ── top bar ──────────────────────────────────────────────────────────────

  private renderTopbar(): void {
    const c = this.ctrl;
    const iconButton = (icon: string, label: string, onclick: () => void, disabled = false, pressed?: boolean) =>
      h("button", {
        class: "icon",
        title: label,
        "aria-label": label,
        html: ICONS[icon] ?? "",
        disabled,
        onclick,
        ...(pressed !== undefined ? { "aria-pressed": String(pressed) } : {}),
      });
    const total = totalDuration(this.doc);
    this.topbar.replaceChildren(
      iconButton(
        "undo",
        c.history.undoLabel ? it.undoNamed(c.history.undoLabel) : it.undo,
        () => c.undo(),
        !c.history.canUndo,
      ),
      iconButton(
        "redo",
        c.history.redoLabel ? it.redoNamed(c.history.redoLabel) : it.redo,
        () => c.redo(),
        !c.history.canRedo,
      ),
      h("span", { class: "sep" }),
      iconButton(
        "minus",
        it.zoomOut,
        () => this.setZoom(this.camera.zoom / 1.4, this.viewCentre()),
        this.camera.zoom <= 1,
      ),
      iconButton("plus", it.zoomIn, () => this.setZoom(this.currentCamera().zoom * 1.4, this.viewCentre())),
      iconButton("fit", it.zoomReset, () => this.setZoom(1, { x: 0, y: 0 }), this.camera.zoom === 1),
      iconButton(
        "grid",
        it.snap,
        () => {
          c.snap = !c.snap;
          this.renderTopbar();
        },
        false,
        c.snap,
      ),
      h("span", { class: "spacer" }),
      h("span", { class: "time", textContent: it.seconds(total) }),
      h("button", {
        class: "play",
        "aria-label": this.playing ? it.pause : it.play,
        title: `${this.playing ? it.pause : it.play} (Spazio)`,
        html: `${ICONS[this.playing ? "pause" : "play"]}<span>${this.playing ? it.pause : it.play}</span>`,
        disabled: this.doc.phases.length < 2,
        onclick: () => (this.playing ? this.pause() : this.play()),
      }),
    );
  }

  private updateTime(phaseIndex: number): void {
    const time = this.topbar.querySelector(".time");
    if (time) time.textContent = `${it.seconds(this.t)} / ${it.seconds(totalDuration(this.doc))}`;
    for (const b of this.strip.querySelectorAll<HTMLElement>(".thumb"))
      b.classList.toggle("playing", Number(b.dataset.i) === phaseIndex);
  }

  // ── phase strip ──────────────────────────────────────────────────────────

  private renderStrip(): void {
    const doc = this.doc;
    const c = this.ctrl;
    if (doc !== this.stripDoc) {
      this.stripDoc = doc;
      const thumbs = doc.phases.map((ph, i) =>
        h(
          "button",
          {
            class: "thumb",
            "data-i": String(i),
            "aria-label": it.phase(i),
            onclick: () => {
              this.pause();
              c.setPhase(i);
            },
          },
          h("span", { class: "img", html: renderSvg(stillScene(doc, i), { label: it.phase(i) }) }),
          h("span", {
            class: "meta",
            textContent: i === 0 ? it.phase(0) : `${it.phase(i)} · ${it.seconds(ph.duration)}`,
          }),
        ),
      );
      const actions = h(
        "div",
        { class: "strip-actions" },
        h("button", {
          class: "icon",
          title: `${it.actions.addPhase} (N)`,
          "aria-label": it.actions.addPhase,
          html: ICONS.plus,
          onclick: () => c.addPhase(),
        }),
        h("button", {
          class: "icon",
          title: it.actions.duplicatePhase,
          "aria-label": it.actions.duplicatePhase,
          html: ICONS.copy,
          onclick: () => c.duplicatePhase(),
        }),
        h("button", {
          class: "icon",
          title: it.phaseLeft,
          "aria-label": it.phaseLeft,
          html: ICONS.left,
          "data-act": "left",
          onclick: () => c.movePhase(c.phase, c.phase - 1),
        }),
        h("button", {
          class: "icon",
          title: it.phaseRight,
          "aria-label": it.phaseRight,
          html: ICONS.right,
          "data-act": "right",
          onclick: () => c.movePhase(c.phase, c.phase + 1),
        }),
        h("button", {
          class: "icon danger",
          title: it.actions.deletePhase,
          "aria-label": it.actions.deletePhase,
          html: ICONS.trash,
          "data-act": "delete",
          onclick: () => c.deletePhase(),
        }),
      );
      this.strip.replaceChildren(h("div", { class: "thumbs" }, ...thumbs), actions);
    }
    for (const b of this.strip.querySelectorAll<HTMLElement>(".thumb")) {
      const on = Number(b.dataset.i) === c.phase;
      b.classList.toggle("on", on);
      b.setAttribute("aria-current", on ? "step" : "false");
    }
    const set = (act: string, disabled: boolean) => {
      const b = this.strip.querySelector<HTMLButtonElement>(`[data-act="${act}"]`);
      if (b) b.disabled = disabled;
    };
    set("left", c.phase === 0);
    set("right", c.phase >= doc.phases.length - 1);
    set("delete", doc.phases.length <= 1);
  }

  // ── inspector ────────────────────────────────────────────────────────────

  private renderInspector(): void {
    const c = this.ctrl;
    const key = `${c.phase}|${c.selection.entities.join(",")}|${c.selection.annotation}|${c.doc === this.emitted ? "" : "x"}`;
    // While a field is being typed in, don't rebuild it under the cursor.
    const active = this.root.activeElement;
    if (active && this.inspector.contains(active) && key === this.inspectorKey) return;
    this.inspectorKey = key;
    const body: Node[] = [];
    const a = c.selectedAnnotation();
    const ents = c.selection.entities.map((id) => c.doc.entities.find((e) => e.id === id)).filter(Boolean) as Entity[];
    if (ents.length === 1) body.push(...this.entityPanel(ents[0]!));
    else if (ents.length > 1) body.push(...this.multiPanel(ents.length));
    else if (a) body.push(...this.annotationPanel(a));
    else body.push(...this.phasePanel(), ...this.boardPanel());
    this.inspector.replaceChildren(...body);
  }

  private field(label: string, control: HTMLElement): HTMLElement {
    return h("label", { class: "field" }, h("span", { textContent: label }), control);
  }

  private check(label: string, checked: boolean, onchange: (on: boolean) => void): HTMLElement {
    return h(
      "label",
      { class: "check" },
      h("input", {
        type: "checkbox",
        checked,
        onchange: (e: Event) => onchange((e.target as HTMLInputElement).checked),
      }),
      label,
    );
  }

  private select<T extends string>(value: T, options: Record<T, string>, onchange: (v: T) => void): HTMLSelectElement {
    return h(
      "select",
      { onchange: (e: Event) => onchange((e.target as HTMLSelectElement).value as T) },
      ...(Object.entries(options) as Array<[T, string]>).map(([v, l]) =>
        h("option", { value: v, textContent: l, selected: v === value }),
      ),
    );
  }

  private number(
    value: number,
    min: number,
    max: number,
    step: number,
    onchange: (v: number) => void,
  ): HTMLInputElement {
    return h("input", {
      type: "number",
      value: String(value),
      min: String(min),
      max: String(max),
      step: String(step),
      inputMode: "decimal",
      onchange: (e: Event) => {
        const v = Number((e.target as HTMLInputElement).value.replace(",", "."));
        if (Number.isFinite(v)) onchange(Math.min(max, Math.max(min, v)));
      },
    });
  }

  private text(value: string, onchange: (v: string) => void, placeholder = ""): HTMLInputElement {
    return h("input", {
      type: "text",
      value,
      placeholder,
      onchange: (e: Event) => onchange((e.target as HTMLInputElement).value),
    });
  }

  private range(value: number, onchange: (v: number) => void): HTMLInputElement {
    return h("input", {
      type: "range",
      min: "0",
      max: "100",
      step: "5",
      value: String(value),
      onchange: (e: Event) => onchange(Number((e.target as HTMLInputElement).value) / 100),
    });
  }

  private phasePanel(): Node[] {
    const c = this.ctrl;
    const ph = c.doc.phases[c.phase]!;
    const out: Node[] = [h("h3", { textContent: it.inspector.phase(c.phase) })];
    if (c.phase === 0) {
      out.push(h("p", { class: "muted", textContent: it.inspector.startPhase }));
      out.push(
        this.field(
          it.inspector.hold,
          this.number(ph.hold, 0, 30, 0.1, (v) => c.setPhaseProps({ hold: v })),
        ),
      );
    } else {
      out.push(
        h(
          "div",
          { class: "row" },
          this.field(
            it.inspector.duration,
            this.number(ph.duration, 0, 60, 0.1, (v) => c.setPhaseProps({ duration: v })),
          ),
          this.field(
            it.inspector.hold,
            this.number(ph.hold, 0, 30, 0.1, (v) => c.setPhaseProps({ hold: v })),
          ),
        ),
      );
    }
    out.push(
      this.field(
        it.inspector.caption,
        this.text(ph.caption ?? "", (v) => c.setPhaseProps({ caption: v })),
      ),
    );
    out.push(
      h(
        "div",
        { class: "field" },
        h("span", { textContent: it.inspector.ball }),
        h("span", { class: "value", textContent: c.ballSummary() }),
      ),
    );
    if (ph.ball)
      out.push(
        h("button", { class: "link", textContent: it.inspector.ballClear, onclick: () => c.setBallRule(undefined) }),
      );
    out.push(h("p", { class: "hint", textContent: it.inspector.hint }));
    return out;
  }

  private boardPanel(): Node[] {
    const c = this.ctrl;
    const doc = c.doc;
    const formation = (team: "A" | "B") => {
      const sel = this.select<FormationKey>(
        "4-4-2",
        Object.fromEntries(FORMATION_KEYS.map((k) => [k, k])) as Record<FormationKey, string>,
        () => undefined,
      );
      return h(
        "div",
        { class: "row formation" },
        this.field(team === "A" ? it.inspector.teamA : it.inspector.teamB, sel),
        h("button", {
          textContent: it.inspector.apply,
          onclick: () => c.applyFormation(team, sel.value as FormationKey),
        }),
      );
    };
    return [
      h("h3", { textContent: it.inspector.board }),
      this.field(
        it.inspector.title,
        this.text(doc.title, (v) => c.setTitle(v)),
      ),
      h(
        "div",
        { class: "row" },
        this.field(
          it.inspector.pitch,
          this.select(doc.pitch.kind, it.inspector.pitchKinds, (v) =>
            c.setPitch({ kind: v, ...pitchSize(v, doc.pitch) }),
          ),
        ),
        this.field(
          it.inspector.surface,
          this.select(doc.pitch.surface, it.inspector.surfaces, (v) => c.setPitch({ surface: v })),
        ),
      ),
      this.field(
        it.inspector.playerSize,
        this.select(doc.settings.playerSize, it.inspector.sizes, (v) => c.setSettings({ playerSize: v })),
      ),
      this.check(it.inspector.showLabels, doc.settings.showLabels, (on) => c.setSettings({ showLabels: on })),
      this.check(it.inspector.showTrails, doc.settings.showTrails, (on) => c.setSettings({ showTrails: on })),
      h("h4", { textContent: it.inspector.formations }),
      formation("A"),
      formation("B"),
    ];
  }

  private entityPanel(e: Entity): Node[] {
    const c = this.ctrl;
    const ph = c.doc.phases[c.phase]!;
    const motion = ph.motion?.[e.id];
    const out: Node[] = [h("h3", { textContent: `${it.kinds[e.kind]}${e.label ? ` ${e.label}` : ""}` })];
    if (e.kind === "player" || e.kind === "goalkeeper") {
      out.push(
        h(
          "div",
          { class: "row" },
          this.field(
            it.inspector.label,
            this.text(e.label ?? "", (v) => c.updateEntity(e.id, { label: v.trim() || undefined })),
          ),
          this.field(
            it.inspector.team,
            this.select(
              e.team ?? "A",
              Object.fromEntries(c.doc.teams.map((t) => [t.id, t.name])) as Record<"A" | "B" | "N", string>,
              (v) => c.updateEntity(e.id, { team: v }),
            ),
          ),
        ),
      );
    }
    if (e.kind !== "ball" && e.kind !== "cone" && e.kind !== "marker" && e.kind !== "pole") {
      out.push(
        this.field(
          it.inspector.rotation,
          this.number(e.rotation ?? 0, -360, 360, 15, (v) => c.updateEntity(e.id, { rotation: v || undefined })),
        ),
      );
    }
    const ownPos = ph.positions[e.id] !== undefined;
    const moves =
      c.phase > 0 &&
      ownPos &&
      JSON.stringify(positionAt(c.doc, e.id, c.phase - 1)) !== JSON.stringify(ph.positions[e.id]);
    if (moves) {
      out.push(
        h(
          "div",
          { class: "row" },
          this.field(
            it.inspector.delay,
            this.range(pct(motion?.start, 0), (v) =>
              c.setMotion(e.id, { ...motion, start: Math.min(v, (motion?.end ?? 1) - 0.05) }),
            ),
          ),
          this.field(
            it.inspector.arrival,
            this.range(pct(motion?.end, 1), (v) =>
              c.setMotion(e.id, { ...motion, end: Math.max(v, (motion?.start ?? 0) + 0.05) }),
            ),
          ),
        ),
        this.field(
          it.inspector.easing,
          this.select(motion?.easing ?? "inOut", it.inspector.easings, (v) =>
            c.setMotion(e.id, { ...motion, easing: v }),
          ),
        ),
        this.check(it.inspector.curve, Boolean(motion?.via), (on) => c.toggleCurve(e.id, on)),
      );
    }
    if (c.phase > 0) {
      out.push(
        this.check(it.inspector.enters, Boolean(ph.enter?.includes(e.id)), (on) => c.setPresence(e.id, "enter", on)),
        this.check(it.inspector.exits, Boolean(ph.exit?.includes(e.id)), (on) => c.setPresence(e.id, "exit", on)),
      );
      if (ownPos)
        out.push(
          h("button", { class: "link", textContent: it.inspector.clearPosition, onclick: () => c.clearPosition(e.id) }),
        );
    }
    if ((e.kind === "player" || e.kind === "goalkeeper") && c.doc.entities.some((x) => x.kind === "ball")) {
      const carrying = ph.ball?.type === "carry" && ph.ball.owner === e.id;
      out.push(this.check(it.inspector.carries, carrying, (on) => c.setCarry(e.id, on)));
    }
    out.push(this.actionsRow());
    return out;
  }

  private multiPanel(n: number): Node[] {
    return [h("h3", { textContent: it.inspector.selected(n) }), this.actionsRow()];
  }

  private actionsRow(): HTMLElement {
    const c = this.ctrl;
    return h(
      "div",
      { class: "row actions" },
      c.selection.entities.length
        ? h("button", { textContent: `${it.actions.duplicate} (⌘D)`, onclick: () => c.duplicateSelection() })
        : null,
      h("button", { class: "danger", textContent: `${it.actions.delete} (Canc)`, onclick: () => c.deleteSelection() }),
    );
  }

  private annotationPanel(a: Annotation): Node[] {
    const c = this.ctrl;
    const out: Node[] = [h("h3", { textContent: it.inspector.annotation })];
    if (a.type === "arrow") {
      out.push(
        this.field(
          it.inspector.arrowStyle,
          this.select(a.style, it.inspector.arrowStyles, (v) => c.updateAnnotation(a.id, { style: v })),
        ),
        this.field(
          it.inspector.color,
          h("input", {
            type: "color",
            value: a.color ?? (a.style === "press" ? "#ff5a5a" : "#ffffff"),
            onchange: (e: Event) => c.updateAnnotation(a.id, { color: (e.target as HTMLInputElement).value }),
          }),
        ),
      );
      if ("entity" in a.from)
        out.push(
          h("button", {
            class: "primary",
            textContent: it.inspector.moveAlongArrow,
            onclick: () => c.moveAlongArrow(a.id),
          }),
        );
    } else if (a.type === "zone") {
      out.push(
        this.field(
          it.inspector.color,
          h("input", {
            type: "color",
            value: a.fill.length === 7 ? a.fill : "#ffe15a",
            onchange: (e: Event) => c.updateAnnotation(a.id, { fill: (e.target as HTMLInputElement).value }),
          }),
        ),
        this.field(
          it.inspector.opacity,
          this.range(pct(a.opacity, 0.25), (v) => c.updateAnnotation(a.id, { opacity: Math.max(0.05, v) })),
        ),
      );
    } else if (a.type === "line") {
      out.push(
        this.field(
          it.inspector.lineStyle,
          this.select(a.style, it.inspector.lineStyles, (v) => c.updateAnnotation(a.id, { style: v })),
        ),
      );
    } else if (a.type === "text") {
      out.push(
        this.field(
          it.inspector.text,
          this.text(a.text, (v) => c.updateAnnotation(a.id, { text: v || it.defaultText })),
        ),
        this.field(
          it.inspector.textSize,
          this.select(a.size, it.inspector.textSizes, (v) => c.updateAnnotation(a.id, { size: v })),
        ),
      );
    }
    if (c.phase > 0) {
      out.push(
        this.field(
          it.inspector.reveal,
          this.range(pct(a.reveal?.at, 0), (v) =>
            c.updateAnnotation(a.id, { reveal: { at: v, fade: a.reveal?.fade ?? 0.25 } }),
          ),
        ),
      );
    }
    out.push(this.actionsRow());
    return out;
  }
}

/** Standard sizes when the pitch kind changes (§4.1); a delimited space keeps its own. */
function pitchSize(
  kind: BoardDoc["pitch"]["kind"],
  current: BoardDoc["pitch"],
): { w: number; h: number; marks: "standard" | "none" } {
  switch (kind) {
    case "full":
      return { w: 105, h: 68, marks: "standard" };
    case "half":
      return { w: 52.5, h: 68, marks: "standard" };
    case "box":
      return { w: 36, h: 44, marks: "standard" };
    case "rect":
      return {
        w: current.kind === "rect" ? current.w : 40,
        h: current.kind === "rect" ? current.h : 30,
        marks: "none",
      };
  }
}

/** Registers `<mind-board-editor>` (once). */
export function defineBoardEditor(tag = "mind-board-editor"): void {
  if (!customElements.get(tag)) customElements.define(tag, class extends BoardEditorElement {});
}

declare global {
  interface HTMLElementTagNameMap {
    "mind-board-editor": BoardEditorElement;
  }
}
