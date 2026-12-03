/**
 * `<trama-board-editor>` (docs/BOARDMIND_PROGETTAZIONE.md §3.1, §7): the board editor as a Web
 * Component without framework, so TrainMind (plain JS) and MatchMind (React, with a thin
 * wrapper) can both host it.
 *
 *   const el = document.createElement("trama-board-editor");
 *   el.doc = board;                                   // BoardDoc
 *   el.addEventListener("change", (e) => save(e.detail.doc));
 *
 * Layout (§16.1): the pitch fills the editor; above it float the title and speed (top), a thin
 * tool bar whose groups open in flyouts (left), the contextual panel next to it, and the phase
 * strip with the caption (bottom). Works with mouse, pen and touch (§7.2).
 */
import {
  createBoard,
  formationPositions,
  FORMATION_KEYS,
  locate,
  phaseStart,
  positionAt,
  sceneAt,
  SPACE_KEYS,
  spaceBoard,
  spaceLabel,
  stillScene,
  totalDuration,
  type Annotation,
  type BoardDoc,
  type Entity,
  type FormationKey,
  type Vec,
  type PhaseCamera,
} from "@trama/board-core";
import {
  buildDrawList,
  drawListToCanvas,
  hasLightEffects,
  metrics,
  renderSvg,
  toMetres,
  type Camera,
  type PhotoLookup,
  type PhotoSource,
  type Primitive,
  type Viewport,
} from "@trama/board-render";
import { pitchObjects, swatches, ui } from "@trama/tokens";
import { EditorController } from "./controller";
import { ICONS } from "./icons";
import { it } from "./it";
import { dropSlot, edgeScroll, slotToIndex, TILE_DRAG_PX, TILE_HOLD_MS } from "./reorder";
import { STYLES } from "./styles";
import { TOOLS } from "./tools";

export interface BoardChangeDetail {
  doc: BoardDoc;
}

/**
 * Where the player photos come from (§4.1, §16.1 «Foto»): given by the host (board-store). Without it the
 * editor has no «Foto» section and shows the number in every disc.
 */
export interface EditorPhotos {
  /** Stores a picture chosen by the user (already reduced by the host if needed); returns the asset id. */
  add(file: Blob): Promise<string>;
  /** The decoded photo, or null when it cannot be read (deleted, another account's). */
  load(asset: string): Promise<PhotoSource | null>;
}

const LONG_PRESS_MS = 550;
/** Playback speeds of the speed pill (§16.1), cycled on click. */
export const SPEEDS = [0.5, 0.75, 1, 1.5, 2] as const;
/** The 8 colours of the panel (§16.1), plus a free colour. */
export const SWATCHES = swatches;
type Group = keyof typeof it.groups;
type ToolDefList = Array<(typeof TOOLS)[number]>;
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

/** Width of a phase in the strip: the start a fixed tile, the others 16 px per second, from 96 to 240 px. */
export function phaseWidth(seconds: number | null): number {
  if (seconds === null) return 96;
  return Math.round(Math.min(240, Math.max(96, 64 + 16 * seconds)));
}

/** Drawings of the space templates, made once on first use. */
const SPACE_THUMBS: Partial<Record<(typeof SPACE_KEYS)[number], string>> = {};

/** The user asked for less motion: light effects stand still when the board does. */
export function reducedMotion(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Live views time the lights with the wall clock (smooth across pause and play), exports with the scene. */
function liveEffects(now: number): { effectsTime?: number } {
  return reducedMotion() ? {} : { effectsTime: now / 1000 };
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
  private flyout!: HTMLElement;
  private flyoutGroup: Group | "formations" | null = null;
  /** Last tool used in each group: the group's button shows it (§16.1). */
  private groupTool = new Map<Group, string>();
  private inspectorOpen = true;
  /** On narrow screens the panel is a sheet shown with a selection, or when opened by hand. */
  private sheetPinned = false;
  /** «Applica a tutte le fasi» (§16.1): style changes of annotations and links go to every phase. */
  private applyAll = false;
  private speed = 1;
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
  /** A press on a phase tile, until it is released: becomes a drag that reorders phases (§16.1). */
  private tileDrag: {
    pointer: number;
    from: number;
    x: number;
    y: number;
    touch: boolean;
    active: boolean;
    slot: number;
    hold: number;
  } | null = null;
  private photoHost: EditorPhotos | null = null;
  /** Photos already decoded, by asset; assets being loaded or that failed are remembered so they load once. */
  private photoCache = new Map<string, PhotoSource>();
  private photoTried = new Set<string>();
  private photoError = "";
  private photoBusy = false;
  /** The click that follows a tile drag must not also select the phase. */
  private swallowTileClick = false;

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
    this.resize = new ResizeObserver(() => {
      this.updatePanelVisibility();
      this.schedule();
    });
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
    this.toolbar.classList.add("glass");
    this.topbar = h("div", { class: "topbar" });
    this.canvas = h("canvas", { "aria-label": it.canvasLabel, role: "img" });
    this.menu = h("div", { class: "menu glass", role: "menu", "aria-label": it.contextMenu, hidden: true });
    this.flyout = h("div", { class: "flyout glass", role: "menu", hidden: true });
    this.caption = h("div", { class: "caption glass", "aria-live": "polite" });
    this.inspector = h("aside", { class: "inspector glass", "aria-label": it.panel });
    this.strip = h("div", { class: "strip glass" });
    // While a tile is being dragged with a finger the strip must not scroll under it.
    this.strip.addEventListener(
      "touchmove",
      (e) => {
        if (this.tileDrag?.active) e.preventDefault();
      },
      { passive: false },
    );
    const stage = h("div", { class: "stage" }, this.canvas);
    this.root.append(
      h(
        "div",
        { class: "editor" },
        stage,
        this.topbar,
        this.toolbar,
        this.flyout,
        this.inspector,
        this.caption,
        this.strip,
        this.menu,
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
    this.canvas.addEventListener("pointerdown", () => this.closeFlyout());
    this.addEventListener("keydown", (e) => this.onKey(e));
  }

  private buildToolbar(): void {
    const groups = new Map<Group, ToolDefList>();
    for (const def of TOOLS) groups.set(def.group, [...(groups.get(def.group) ?? []), def]);
    const button = (def: (typeof TOOLS)[number]) => {
      const title = def.key ? `${def.label} (${def.key})` : def.label;
      return h("button", {
        class: "tool",
        "data-tool": def.id,
        title,
        "aria-label": title,
        "aria-pressed": "false",
        html: ICONS[def.id] ?? "",
        onclick: () => {
          this.pause();
          this.groupTool.set(def.group, def.id);
          this.ctrl.setTool(def.id);
          this.closeFlyout();
        },
      });
    };
    const action = (icon: string, label: string, onclick: () => void, act: string) =>
      h("button", {
        class: "icon",
        title: label,
        "aria-label": label,
        html: ICONS[icon] ?? "",
        "data-act": act,
        onclick,
      });

    this.toolbar.append(
      action("undo", it.undo, () => this.ctrl.undo(), "undo"),
      action("redo", it.redo, () => this.ctrl.redo(), "redo"),
      h("span", { class: "sep" }),
    );
    // Hidden panels hold every tool button, one per group (the flyout shows one at a time).
    this.toolPanels = new Map();
    for (const [group, defs] of groups) {
      const panel = h("div", { "data-group": group, hidden: true }, ...defs.map(button));
      this.toolPanels.set(group, panel);
      if (defs.length === 1) {
        this.toolbar.append(panel);
        panel.hidden = false;
        continue;
      }
      this.groupTool.set(group, defs[0]!.id);
      this.toolbar.append(
        h("button", {
          class: "launcher",
          "data-group": group,
          title: it.groups[group],
          "aria-label": it.groups[group],
          "aria-haspopup": "menu",
          "aria-pressed": "false",
          html: ICONS[defs[0]!.id] ?? "",
          onclick: (e: Event) => this.toggleFlyout(group, e.currentTarget as HTMLElement),
        }),
        panel,
      );
    }
    this.toolbar.append(
      h("span", { class: "sep" }),
      h("button", {
        class: "launcher",
        "data-group": "formations",
        title: it.formationsTitle,
        "aria-label": it.formationsTitle,
        "aria-haspopup": "menu",
        "aria-pressed": "false",
        html: ICONS.formations ?? ICONS.grid ?? "",
        onclick: (e: Event) => this.toggleFlyout("formations", e.currentTarget as HTMLElement),
      }),
      action("panel", it.togglePanel, () => this.togglePanel(), "panel"),
    );
  }

  private toolPanels = new Map<Group, HTMLElement>();

  private toggleFlyout(group: Group | "formations", anchor: HTMLElement): void {
    if (this.flyoutGroup === group) {
      this.closeFlyout();
      return;
    }
    this.closeFlyout();
    this.flyoutGroup = group;
    if (group === "formations") {
      this.flyout.className = "flyout glass formations";
      this.flyout.replaceChildren(...this.formationPicker());
    } else {
      this.flyout.className = "flyout glass";
      const panel = this.toolPanels.get(group)!;
      panel.hidden = false;
      this.flyout.replaceChildren(h("h4", { textContent: it.groups[group] }), ...panel.children);
    }
    const host = this.getBoundingClientRect();
    const r = anchor.getBoundingClientRect();
    this.flyout.style.left = `${r.right - host.left + 8}px`;
    this.flyout.style.maxHeight = "";
    this.flyout.hidden = false;
    // A tall flyout (formations and spaces) moves up to fit, then scrolls inside the editor.
    const gap = 8;
    const room = host.height - 2 * gap;
    const tall = room > 0 ? Math.min(this.flyout.scrollHeight, room) : 0;
    const top = Math.max(gap, Math.min(r.top - host.top - 6, host.height - gap - tall));
    this.flyout.style.top = `${top}px`;
    if (room > 0) this.flyout.style.maxHeight = `${room}px`;
    anchor.setAttribute("aria-expanded", "true");
  }

  private closeFlyout(): void {
    if (this.flyoutGroup && this.flyoutGroup !== "formations") {
      // Give the tool buttons back to their hidden panel.
      const panel = this.toolPanels.get(this.flyoutGroup)!;
      panel.append(...[...this.flyout.querySelectorAll(".tool")]);
      panel.hidden = true;
    }
    this.flyoutGroup = null;
    this.flyout.hidden = true;
    this.flyout.replaceChildren();
    for (const b of this.toolbar.querySelectorAll("[aria-expanded]")) b.removeAttribute("aria-expanded");
  }

  /** Formations in a grid, Home and Away (§16.1), each with a little drawing of the shape. */
  private formationPicker(): Node[] {
    const pitch = { w: 105, h: 68 };
    const mini = (key: FormationKey) => {
      const dots = formationPositions(key, "A", pitch)
        .map((p) => `<circle cx="${(p.x / 105) * 54}" cy="${(p.y / 68) * 36}" r="2.4" fill="currentColor"/>`)
        .join("");
      return `<svg viewBox="0 0 54 36" aria-hidden="true"><rect x="0.5" y="0.5" width="53" height="35" rx="3" fill="none" stroke="currentColor" stroke-opacity=".3"/>${dots}</svg>`;
    };
    const grid = (team: "A" | "B") =>
      h(
        "div",
        { class: "formation-grid" },
        ...FORMATION_KEYS.map((k) =>
          h(
            "button",
            {
              title: `${team === "A" ? it.home : it.away} ${k}`,
              "aria-label": `${team === "A" ? it.home : it.away} ${k}`,
              onclick: () => {
                this.ctrl.applyFormation(team, k);
                this.closeFlyout();
              },
            },
            h("span", { html: mini(k) }),
            k,
          ),
        ),
      );
    return [
      h("h4", { textContent: it.home }),
      grid("A"),
      h("h4", { textContent: it.away }),
      grid("B"),
      h("h4", { textContent: it.spaces }),
      this.spacePicker(),
    ];
  }

  /** Templates of spaces for exercises (§7.3), each with a drawing of the space. */
  private spacePicker(): HTMLElement {
    return h(
      "div",
      { class: "space-grid" },
      ...SPACE_KEYS.map((k) => {
        const { name, detail } = spaceLabel(k);
        return h(
          "button",
          {
            title: `${name} · ${detail}`,
            "aria-label": `${name}, ${detail}`,
            "data-space": k,
            onclick: () => {
              this.pause();
              this.ctrl.applySpace(k);
              this.closeFlyout();
            },
          },
          h("span", { class: "img", html: (SPACE_THUMBS[k] ??= renderSvg(stillScene(spaceBoard(k), 0))) }),
          h("span", { class: "name", textContent: name }),
          h("span", { class: "detail", textContent: detail }),
        );
      }),
    );
  }

  private get narrow(): boolean {
    return this.clientWidth > 0 && this.clientWidth <= 900;
  }

  private togglePanel(): void {
    if (this.narrow) this.sheetPinned = !this.inspector.hidden ? false : true;
    else this.inspectorOpen = !this.inspectorOpen;
    this.updatePanelVisibility();
  }

  /** Side panel on wide screens; on narrow ones a sheet that follows the selection (§16.1). */
  private updatePanelVisibility(): void {
    const sel = this.ctrl.selection;
    const visible = this.narrow
      ? this.sheetPinned || sel.entities.length > 0 || sel.annotation !== null
      : this.inspectorOpen;
    if (this.inspector.hidden === visible) {
      this.inspector.hidden = !visible;
      this.schedule();
    }
    this.toggleAttribute("data-sheet", this.narrow && visible);
    this.toolbar.querySelector('[data-act="panel"]')?.setAttribute("aria-pressed", String(visible));
  }

  // ── reacting to changes ──────────────────────────────────────────────────

  // ── player photos ────────────────────────────────────────────────────────

  /** The host's photo store; null (default) turns photos off. */
  get photos(): EditorPhotos | null {
    return this.photoHost;
  }

  set photos(host: EditorPhotos | null) {
    this.photoHost = host;
    this.photoTried.clear();
    this.loadPhotos();
    this.inspectorKey = "";
    this.onChange();
  }

  /** Decoded photos of the board, for the host's exports (video, PNG) and player. */
  get photoLookup(): PhotoLookup {
    return this.photoCache;
  }

  /** Loads the photos of the board not loaded yet; each one redraws the pitch and the strip when ready. */
  private loadPhotos(): void {
    const host = this.photoHost;
    if (!host) return;
    for (const e of this.ctrl.doc.entities) {
      const asset = e.photo?.asset;
      if (!asset || this.photoCache.has(asset) || this.photoTried.has(asset)) continue;
      this.photoTried.add(asset);
      host
        .load(asset)
        .then((src) => {
          if (!src || this.photoHost !== host) return;
          this.photoCache.set(asset, src);
          this.stripDoc = null;
          this.renderStrip();
          this.schedule();
        })
        .catch(() => {});
    }
  }

  private async addPhoto(id: string, file: Blob): Promise<void> {
    const host = this.photoHost;
    if (!host) return;
    this.photoBusy = true;
    this.photoError = "";
    this.refreshInspector();
    try {
      const asset = await host.add(file);
      this.photoTried.delete(asset);
      this.ctrl.updateEntity(id, { photo: { asset, crop: { x: 0.5, y: 0.5, scale: 1 } } });
    } catch (err) {
      this.photoError = (err as Error).message || it.inspector.photoFailed;
    } finally {
      this.photoBusy = false;
      this.refreshInspector();
    }
  }

  /** «Foto» (§16.1): change, adjust the crop, remove. Only when the host gives a photo store. */
  private photoSection(e: Entity): HTMLElement[] | null {
    if (!this.photoHost) return null;
    const c = this.ctrl;
    const input = h("input", {
      type: "file",
      accept: "image/jpeg,image/png,image/webp",
      class: "visually-hidden",
      tabIndex: -1,
      "aria-hidden": "true",
      onchange: (ev: Event) => {
        const file = (ev.target as HTMLInputElement).files?.[0];
        if (file) void this.addPhoto(e.id, file);
      },
    });
    const photo = e.photo;
    const crop = photo?.crop ?? { x: 0.5, y: 0.5, scale: 1 };
    const setCrop = (patch: Partial<typeof crop>) =>
      photo && c.updateEntity(e.id, { photo: { ...photo, crop: { ...crop, ...patch } } });
    const section = this.section(
      it.inspector.photo,
      input,
      h(
        "div",
        { class: "row" },
        h("button", {
          type: "button",
          class: "seg",
          disabled: this.photoBusy,
          textContent: this.photoBusy
            ? it.inspector.photoBusy
            : photo
              ? it.inspector.photoChange
              : it.inspector.photoAdd,
          onclick: () => input.click(),
        }),
        photo
          ? h("button", {
              type: "button",
              class: "seg",
              textContent: it.inspector.photoRemove,
              onclick: () => c.updateEntity(e.id, { photo: undefined }),
            })
          : null,
      ),
      photo
        ? h(
            "div",
            { class: "row" },
            this.field(
              it.inspector.photoZoom,
              this.number(crop.scale, 1, 4, 0.1, (v) => setCrop({ scale: v })),
            ),
            this.field(
              it.inspector.photoX,
              this.range(Math.round(crop.x * 100), (v) => setCrop({ x: v })),
            ),
            this.field(
              it.inspector.photoY,
              this.range(Math.round(crop.y * 100), (v) => setCrop({ y: v })),
            ),
          )
        : null,
      photo && !this.photoCache.has(photo.asset)
        ? h("p", { class: "hint", textContent: it.inspector.photoMissing })
        : null,
      this.photoError ? h("p", { class: "hint error", role: "alert", textContent: this.photoError }) : null,
    );
    return [section];
  }

  private refreshInspector(): void {
    this.inspectorKey = "";
    this.renderInspector();
  }

  private onChange(): void {
    this.loadPhotos();
    const doc = this.ctrl.doc;
    if (doc !== this.emitted && !this.ctrl.gestureActive) {
      this.emitted = doc;
      this.dispatchEvent(
        new CustomEvent<BoardChangeDetail>("change", { detail: { doc }, bubbles: true, composed: true }),
      );
    }
    const current = this.ctrl.toolId;
    for (const b of this.root.querySelectorAll<HTMLButtonElement>(".tool")) {
      b.setAttribute("aria-pressed", String(b.dataset.tool === current));
    }
    // A group's button shows its last tool and lights up while one of its tools is in use.
    const def = TOOLS.find((t) => t.id === current);
    if (def) this.groupTool.set(def.group, def.id);
    for (const b of this.toolbar.querySelectorAll<HTMLButtonElement>(".launcher[data-group]")) {
      const group = b.dataset.group as Group | "formations";
      if (group === "formations") continue;
      const shown = this.groupTool.get(group);
      if (shown) b.innerHTML = ICONS[shown] ?? "";
      b.setAttribute("aria-pressed", String(def?.group === group));
    }
    const undo = this.toolbar.querySelector<HTMLButtonElement>('[data-act="undo"]');
    const redo = this.toolbar.querySelector<HTMLButtonElement>('[data-act="redo"]');
    const hist = this.ctrl.history;
    if (undo) {
      undo.disabled = !hist.canUndo;
      undo.title = hist.undoLabel ? it.undoNamed(hist.undoLabel) : it.undo;
    }
    if (redo) {
      redo.disabled = !hist.canRedo;
      redo.title = hist.redoLabel ? it.redoNamed(hist.redoLabel) : it.redo;
    }
    this.canvas.dataset.tool = this.ctrl.tool.kind;
    this.renderTopbar();
    this.renderStrip();
    this.renderInspector();
    this.updatePanelVisibility();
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
      this.t += ((now - this.lastTick) / 1000) * this.speed;
      this.lastTick = now;
      if (this.t >= total) {
        this.t = total;
        this.pause();
        return;
      }
      const scene = sceneAt(doc, this.t);
      this.caption.textContent = scene.caption ?? "";
      this.viewport = this.paint(
        ctx,
        buildDrawList(scene, { ...liveEffects(now), photos: this.photoCache }),
        width,
        height,
        dpr,
      );
      this.updateTime(scene.phaseIndex);
      if (this.playing) this.schedule();
      return;
    }

    const base = this.ctrl.editScene();
    const preview = this.ctrl.preview();
    const scene = preview ? { ...base, annotations: [...base.annotations, preview] } : base;
    this.caption.textContent = doc.phases[this.ctrl.phase]!.caption ?? "";
    // Editing: always the whole pitch (the phase camera is seen in «Riproduci» and in the exports).
    const list = buildDrawList(scene, {
      photos: this.photoCache,
      selected: this.ctrl.selection.entities,
      ghost: this.ctrl.ghosts(),
      followCamera: false,
      ...liveEffects(now),
    });
    list.primitives.push(...this.overlays(scene));
    this.viewport = this.paint(ctx, list, width, height, dpr);
    // A Focus or a Faro keeps moving on a still board (§16.2): draw again on the next frame.
    if (hasLightEffects(scene) && !reducedMotion()) this.schedule();
  }

  /**
   * Free area of the canvas, between the floating panels (§16.1): the pitch is fitted there, so
   * the panels never cover it at zoom 1. In device pixels.
   */
  private freeArea(width: number, height: number, dpr: number): { x: number; y: number; w: number; h: number } {
    const host = this.getBoundingClientRect();
    if (host.width < 1 || host.height < 1) return { x: 0, y: 0, w: width, h: height };
    const gap = 8;
    const box = (el: HTMLElement) => (el.hidden || !el.isConnected ? null : el.getBoundingClientRect());
    let left = 0;
    let top = 0;
    let bottom = host.bottom;
    const tools = box(this.toolbar);
    if (tools) left = Math.max(left, tools.right - host.left + gap);
    const panel = box(this.inspector);
    const sheet = panel !== null && panel.width > host.width * 0.6; // bottom sheet on narrow screens
    if (panel && !sheet && panel.height > 0) left = Math.max(left, panel.right - host.left + gap);
    const bar = this.topbar.getBoundingClientRect();
    if (bar.height > 0) top = bar.bottom - host.top + gap;
    const strip = box(this.strip);
    if (strip && strip.height > 0) bottom = Math.min(bottom, strip.top - gap);
    if (panel && sheet) bottom = Math.min(bottom, panel.top - gap);
    // Keep at least half the width and 40% of the height for the pitch, whatever the panels.
    const x = Math.min(Math.round(left * dpr), Math.round(width * 0.5));
    const y = Math.min(Math.round(top * dpr), Math.round(height * 0.3));
    const w = Math.max(1, width - x - Math.round(gap * dpr));
    const h = Math.max(Math.round(height * 0.4), Math.round((bottom - host.top) * dpr) - y);
    return { x, y, w, h: Math.min(h, height - y) };
  }

  private paint(
    ctx: CanvasRenderingContext2D,
    list: ReturnType<typeof buildDrawList>,
    width: number,
    height: number,
    dpr: number,
  ): Viewport {
    // Zoomed in, the whole canvas is used (the camera centres on what is being looked at).
    const area = this.camera.zoom === 1 ? this.freeArea(width, height, dpr) : { x: 0, y: 0, w: width, h: height };
    // The whole canvas in the background colour, then the board in the free area.
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = list.background;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
    return drawListToCanvas(ctx, list, area.w, area.h, this.cameraFor(this.doc), { x: area.x, y: area.y });
  }

  private cameraFor(_doc: BoardDoc): Camera | undefined {
    return this.camera.zoom === 1 ? undefined : this.camera;
  }

  /** Selection handles and the box selection, drawn above the scene. */
  private overlays(scene: ReturnType<EditorController["editScene"]>): Primitive[] {
    const out: Primitive[] = [];
    const { pr, lw } = metrics(scene.pitch, scene.settings.playerSize);
    const hl = ui.dark.accent;
    const box = this.ctrl.box;
    if (box) {
      out.push({
        t: "rect",
        x: Math.min(box.a.x, box.b.x),
        y: Math.min(box.a.y, box.b.y),
        w: Math.abs(box.a.x - box.b.x),
        h: Math.abs(box.a.y - box.b.y),
        fill: ui.dark.accentVeil,
        stroke: hl,
        lw,
        dash: [pr * 0.4, pr * 0.3],
      });
    }
    const id = this.ctrl.selection.annotation;
    const a = id ? scene.annotations.find((x) => x.id === id) : undefined;
    if (a) {
      const handle = (p: Vec) =>
        out.push({ t: "circle", cx: p.x, cy: p.y, r: pr * 0.5, fill: hl, stroke: pitchObjects.ink, lw: lw * 0.6 });
      if (a.type === "arrow") {
        handle(a.from);
        handle(a.to);
      } else if (a.type === "line" || a.type === "zone") a.points.forEach(handle);
      else if (a.type === "connect") a.points.forEach(handle);
      else if (a.type === "text") handle(a.at);
      else if (a.type === "spotlight") handle(a);
    }
    // Curved path of the selected player: guides from the two ends and a square handle on the control point.
    const via = this.ctrl.viaHandle();
    if (via) {
      out.push({
        t: "path",
        d: [
          { c: "M", x: via.from.x, y: via.from.y },
          { c: "L", x: via.via.x, y: via.via.y },
          { c: "L", x: via.to.x, y: via.to.y },
        ],
        fill: "none",
        stroke: hl,
        lw: lw * 0.5,
        dash: [pr * 0.3, pr * 0.3],
      });
      const s = pr * 0.8;
      out.push({
        t: "rect",
        x: via.via.x - s / 2,
        y: via.via.y - s / 2,
        w: s,
        h: s,
        fill: hl,
        stroke: pitchObjects.ink,
        lw: lw * 0.6,
      });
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
    if (e.key === "Escape" && this.tileDrag?.active) {
      e.preventDefault();
      this.endTileDrag(null, false);
      return;
    }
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
    // Don't rebuild the title under the cursor while it is being typed in.
    const typing = this.root.activeElement?.closest?.(".title");
    const total = totalDuration(this.doc);
    const left = h(
      "div",
      { class: "top-left glass" },
      h("button", {
        class: "speed",
        title: it.speedTitle,
        "aria-label": it.speedLabel(this.speed),
        textContent: it.speed(this.speed),
        onclick: () => {
          const k = SPEEDS.indexOf(this.speed as (typeof SPEEDS)[number]);
          this.speed = SPEEDS[(k + 1) % SPEEDS.length]!;
          this.renderTopbar();
        },
      }),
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
    );
    const title = typing
      ? this.topbar.querySelector(".title")!
      : h(
          "label",
          { class: "title glass", title: it.inspector.title },
          h("input", {
            type: "text",
            value: this.doc.title,
            "aria-label": it.inspector.title,
            onchange: (e: Event) => c.setTitle((e.target as HTMLInputElement).value.trim() || it.untitled),
            onkeydown: (e: KeyboardEvent) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            },
          }),
          h("span", { html: ICONS.edit ?? "", "aria-hidden": "true" }),
        );
    const right = h(
      "div",
      { class: "top-right glass" },
      h("span", { class: "time", textContent: it.seconds(total) }),
      h("button", {
        class: "play",
        "aria-label": this.playing ? it.pause : it.play,
        title: `${this.playing ? it.pause : it.playFromPhase} (Spazio)`,
        html: `${ICONS[this.playing ? "pause" : "play"]}<span>${this.playing ? it.pause : it.play}</span>`,
        disabled: this.doc.phases.length < 2,
        onclick: () => (this.playing ? this.pause() : this.play()),
      }),
    );
    this.topbar.replaceChildren(left, title, right);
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
      const thumbs = doc.phases.map((ph, i) => {
        const b = h(
          "button",
          {
            class: "thumb",
            "data-i": String(i),
            "aria-label": it.phase(i),
            title: doc.phases.length > 1 ? it.dragPhase : undefined,
            onclick: () => {
              if (this.swallowTileClick) return;
              this.pause();
              c.setPhase(i);
            },
            onpointerdown: (e: PointerEvent) => this.onTileDown(e, i),
            onpointermove: (e: PointerEvent) => this.onTileMove(e),
            onpointerup: (e: PointerEvent) => this.onTileUp(e),
            onpointercancel: (e: PointerEvent) => this.endTileDrag(e, false),
            onlostpointercapture: (e: PointerEvent) => this.endTileDrag(e, false),
          },
          h("span", {
            class: "img",
            html: renderSvg(stillScene(doc, i), { label: it.phase(i), photos: this.photoCache }),
          }),
          h("span", {
            class: "meta",
            textContent: i === 0 ? it.phase(0) : `${it.phase(i)} · ${it.seconds(ph.duration)}`,
          }),
        );
        // The strip as a timeline: each phase as wide as it lasts (plan 2.0, T10).
        b.style.width = `${phaseWidth(i === 0 ? null : ph.duration)}px`;
        return b;
      });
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

  // ── reordering phases by dragging their tiles ────────────────────────────

  private tiles(): HTMLElement[] {
    return [...this.strip.querySelectorAll<HTMLElement>(".thumb")];
  }

  private onTileDown(e: PointerEvent, i: number): void {
    if (this.tileDrag || this.doc.phases.length < 2) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const touch = e.pointerType === "touch";
    this.tileDrag = {
      pointer: e.pointerId,
      from: i,
      x: e.clientX,
      y: e.clientY,
      touch,
      active: false,
      slot: i,
      hold: 0,
    };
    // Mouse and pen: capture now so the drag goes on outside the tile. Touch: only once the drag
    // starts, so a swipe still scrolls the strip.
    if (!touch) (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    else {
      const tile = e.currentTarget as HTMLElement;
      this.tileDrag.hold = window.setTimeout(() => {
        const d = this.tileDrag;
        if (!d || d.active) return;
        tile.setPointerCapture?.(d.pointer);
        this.startTileDrag(d.x);
      }, TILE_HOLD_MS);
    }
  }

  private startTileDrag(x: number): void {
    const d = this.tileDrag;
    if (!d) return;
    d.active = true;
    this.pause();
    this.tiles()[d.from]?.classList.add("dragging");
    this.markDropSlot(x);
  }

  private onTileMove(e: PointerEvent): void {
    const d = this.tileDrag;
    if (!d || e.pointerId !== d.pointer) return;
    if (!d.active) {
      const far = Math.hypot(e.clientX - d.x, e.clientY - d.y) >= TILE_DRAG_PX;
      if (!far) return;
      if (d.touch) {
        // Moving before the hold: it is a swipe of the strip, not a drag.
        window.clearTimeout(d.hold);
        this.tileDrag = null;
        return;
      }
      this.startTileDrag(e.clientX);
    }
    d.x = e.clientX;
    const thumbs = this.strip.querySelector<HTMLElement>(".thumbs");
    if (thumbs) {
      const r = thumbs.getBoundingClientRect();
      const by = edgeScroll(r.left, r.right, e.clientX);
      if (by) thumbs.scrollLeft += by;
    }
    this.markDropSlot(e.clientX);
  }

  /** Shows where the dragged phase would land: a bar on the side of the tile next to the gap. */
  private markDropSlot(x: number): void {
    const d = this.tileDrag;
    if (!d) return;
    const tiles = this.tiles();
    d.slot = dropSlot(
      tiles.map((t) => {
        const r = t.getBoundingClientRect();
        return { left: r.left, width: r.width };
      }),
      x,
    );
    const to = slotToIndex(d.from, d.slot);
    tiles.forEach((t, k) => {
      t.classList.toggle("drop-before", to !== d.from && k === d.slot && k !== d.from);
      t.classList.toggle("drop-after", to !== d.from && k === d.slot - 1 && k === tiles.length - 1);
    });
  }

  private onTileUp(e: PointerEvent): void {
    const d = this.tileDrag;
    if (!d || e.pointerId !== d.pointer) return;
    this.endTileDrag(e, d.active);
  }

  /** Ends a press on a tile; with `commit` the phase moves to the marked gap. */
  private endTileDrag(e: PointerEvent | null, commit: boolean): void {
    const d = this.tileDrag;
    if (!d || (e && e.pointerId !== d.pointer)) return;
    this.tileDrag = null;
    window.clearTimeout(d.hold);
    for (const t of this.tiles()) t.classList.remove("dragging", "drop-before", "drop-after");
    if (!d.active) return;
    // The click that follows pointerup lands on the tile: it must not select the old index.
    this.swallowTileClick = true;
    window.setTimeout(() => (this.swallowTileClick = false), 0);
    const to = slotToIndex(d.from, d.slot);
    if (commit && to !== d.from) this.ctrl.movePhase(d.from, to);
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

  private section(title: string, ...children: Array<Node | null | false | undefined>): HTMLElement {
    return h("div", { class: "section" }, h("h4", { textContent: title }), ...children);
  }

  /** Buttons where exactly one is pressed. */
  private segmented<T extends string>(
    value: T | null,
    options: Record<T, string>,
    onpick: (v: T) => void,
  ): HTMLElement {
    return h(
      "div",
      { class: "segmented", role: "group" },
      ...(Object.entries(options) as Array<[T, string]>).map(([v, label]) =>
        h("button", {
          class: "seg",
          textContent: label,
          "aria-pressed": String(v === value),
          onclick: () => onpick(v),
        }),
      ),
    );
  }

  /** The 8 colours of §16.1, a free colour, and optionally «as the team». */
  private swatches(value: string | undefined, onpick: (c: string | undefined) => void, reset?: string): HTMLElement {
    const lower = value?.toLowerCase();
    return h(
      "div",
      { class: "swatches", role: "group" },
      reset
        ? h("button", {
            class: "seg",
            textContent: reset,
            "aria-pressed": String(value === undefined),
            onclick: () => onpick(undefined),
          })
        : null,
      ...SWATCHES.map((c) =>
        h("button", {
          class: "swatch",
          style: `background:${c}`,
          title: c,
          "aria-label": it.inspector.colorNamed(c),
          "aria-pressed": String(lower === c.toLowerCase()),
          onclick: () => onpick(c),
        }),
      ),
      h("input", {
        type: "color",
        value: value && value.length === 7 ? value : pitchObjects.white,
        title: it.inspector.customColor,
        "aria-label": it.inspector.customColor,
        onchange: (e: Event) => onpick((e.target as HTMLInputElement).value),
      }),
    );
  }

  private applyAllCheck(): HTMLElement {
    return this.check(it.inspector.applyAll, this.applyAll, (on) => {
      this.applyAll = on;
    });
  }

  /** Style change of the selected annotation: this phase, or every phase with «Applica a tutte le fasi». */
  private styleAnnotation(id: string, patch: Parameters<EditorController["updateAnnotation"]>[1]): void {
    if (this.applyAll) this.ctrl.updateAnnotationAll(id, patch);
    else this.ctrl.updateAnnotation(id, patch);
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
    // The phase camera (board/3): seen in «Riproduci» and in the videos; editing always shows the whole pitch.
    const presets = cameraPresets(c.doc.pitch.w, c.doc.pitch.h);
    const current = cameraKey(ph.camera, presets);
    const options = { ...it.inspector.cameras } as Record<CameraKey, string>;
    if (current !== "custom") delete (options as Partial<Record<CameraKey, string>>).custom;
    out.push(
      this.field(
        it.inspector.camera,
        this.select<CameraKey>(current, options, (v) => {
          if (v === "custom") return;
          c.setPhaseCamera(v === "inherit" ? undefined : presets[v]);
        }),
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
      h("p", { class: "hint", textContent: it.inspector.formationsHint }),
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
    if (e.kind === "player" || e.kind === "goalkeeper") {
      const effect = c.effectOf(e.id);
      out.push(
        this.section(
          it.inspector.labels,
          this.field(
            it.inspector.labelTop,
            this.text(
              e.labelTop ?? "",
              (v) => c.updateEntity(e.id, { labelTop: v.trim().slice(0, 18) || undefined }),
              it.inspector.labelTopHint,
            ),
          ),
          this.field(
            it.inspector.labelBottom,
            this.text(
              e.labelBottom ?? "",
              (v) => c.updateEntity(e.id, { labelBottom: v.trim().slice(0, 18) || undefined }),
              it.inspector.labelBottomHint,
            ),
          ),
        ),
        ...(this.photoSection(e) ?? []),
        this.section(
          it.inspector.appearance,
          this.field(
            it.inspector.size,
            h("input", {
              type: "range",
              min: "60",
              max: "160",
              step: "10",
              value: String(Math.round((e.size ?? 1) * 100)),
              onchange: (ev: Event) => {
                const v = Number((ev.target as HTMLInputElement).value) / 100;
                c.updateEntity(e.id, { size: Math.abs(v - 1) < 0.01 ? undefined : v });
              },
            }),
          ),
          this.swatches(e.color, (col) => c.updateEntity(e.id, { color: col }), it.inspector.teamColor),
        ),
        this.section(
          it.inspector.effects,
          this.segmented<"none" | "focus" | "lightShaft">(effect ?? "none", it.inspector.effectKinds, (v) =>
            c.setEffect(e.id, v === "none" ? null : v),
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
    const c = this.ctrl;
    const players = c.selection.entities.filter((id) => {
      const kind = c.doc.entities.find((e) => e.id === id)?.kind;
      return kind === "player" || kind === "goalkeeper";
    });
    const out: Node[] = [h("h3", { textContent: it.inspector.selected(n) })];
    if (players.length >= 2) {
      const ph = c.doc.phases[c.phase]!;
      const link = ph.annotations.find(
        (a) =>
          a.type === "connect" && a.members.length === players.length && a.members.every((m) => players.includes(m)),
      );
      const mode = link && link.type === "connect" ? link.mode : "none";
      out.push(
        this.section(
          it.inspector.connect,
          this.applyAllCheck(),
          this.segmented<"none" | "closed" | "open">(mode, it.inspector.connectModes, (v) =>
            c.connect(v, this.applyAll),
          ),
          link && link.type === "connect"
            ? this.swatches(link.color, (col) => col && this.styleAnnotation(link.id, { color: col }))
            : null,
          link && link.type === "connect"
            ? this.field(
                it.inspector.lineWidth,
                h("input", {
                  type: "range",
                  min: "10",
                  max: "100",
                  step: "5",
                  value: String(Math.round(link.width * 100)),
                  onchange: (ev: Event) =>
                    this.styleAnnotation(link.id, { width: Number((ev.target as HTMLInputElement).value) / 100 }),
                }),
              )
            : null,
        ),
      );
    }
    out.push(this.actionsRow());
    return out;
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
    const out: Array<Node | null> = [h("h3", { textContent: it.inspector.annotation })];
    out.push(this.applyAllCheck());
    const width = (value: number, set: (v: number) => void) =>
      this.field(
        it.inspector.lineWidth,
        h("input", {
          type: "range",
          min: "10",
          max: "100",
          step: "5",
          value: String(Math.round(value * 100)),
          onchange: (ev: Event) => set(Number((ev.target as HTMLInputElement).value) / 100),
        }),
      );
    if (a.type === "arrow") {
      out.push(
        this.field(
          it.inspector.arrowStyle,
          this.select(a.style, it.inspector.arrowStyles, (v) => c.updateAnnotation(a.id, { style: v })),
        ),
        this.field(
          it.inspector.color,
          this.swatches(a.color, (col) => this.styleAnnotation(a.id, { color: col }), it.inspector.defaultColor),
        ),
        width(a.width ?? 0.25, (v) => this.styleAnnotation(a.id, { width: v })),
        this.check(it.inspector.shadow, Boolean(a.shadow), (on) =>
          this.styleAnnotation(a.id, { shadow: on || undefined }),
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
          this.swatches(a.fill, (col) => col && this.styleAnnotation(a.id, { fill: col })),
        ),
        this.field(
          it.inspector.pattern,
          this.segmented(a.pattern ?? "solid", it.inspector.patterns, (v) =>
            this.styleAnnotation(a.id, { pattern: v === "solid" ? undefined : v }),
          ),
        ),
        a.pattern === "stripes"
          ? this.field(
              it.inspector.stripeGap,
              this.number(a.stripeGap ?? 1.5, 0.4, 10, 0.1, (v) => this.styleAnnotation(a.id, { stripeGap: v })),
            )
          : this.field(
              it.inspector.opacity,
              this.range(pct(a.opacity, 0.25), (v) => this.styleAnnotation(a.id, { opacity: Math.max(0.05, v) })),
            ),
      );
    } else if (a.type === "line") {
      out.push(
        this.field(
          it.inspector.lineStyle,
          this.segmented(a.style, it.inspector.lineStyles, (v) => this.styleAnnotation(a.id, { style: v })),
        ),
        this.field(
          it.inspector.color,
          this.swatches(a.color, (col) => this.styleAnnotation(a.id, { color: col }), it.inspector.defaultColor),
        ),
        width(a.width ?? 0.2, (v) => this.styleAnnotation(a.id, { width: v })),
        a.style === "dashed"
          ? this.field(
              it.inspector.dashGap,
              this.number(a.dashGap ?? 0.6, 0.2, 10, 0.1, (v) => this.styleAnnotation(a.id, { dashGap: v })),
            )
          : null,
      );
    } else if (a.type === "connect") {
      out.push(
        this.field(
          it.inspector.connect,
          this.segmented(
            a.mode,
            { closed: it.inspector.connectModes.closed, open: it.inspector.connectModes.open },
            (v) => this.styleAnnotation(a.id, { mode: v }),
          ),
        ),
        this.field(
          it.inspector.color,
          this.swatches(a.color, (col) => col && this.styleAnnotation(a.id, { color: col })),
        ),
        width(a.width, (v) => this.styleAnnotation(a.id, { width: v })),
        a.mode === "closed"
          ? this.check(it.inspector.fillZone, Boolean(a.fill), (on) =>
              this.styleAnnotation(a.id, { fill: on ? a.color : undefined }),
            )
          : null,
      );
    } else if (a.type === "spotlight") {
      out.push(
        this.field(
          it.inspector.effects,
          this.segmented(
            a.style ?? "focus",
            { focus: it.inspector.effectKinds.focus, lightShaft: it.inspector.effectKinds.lightShaft },
            (v) => c.updateAnnotation(a.id, { style: v }),
          ),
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
            c.updateAnnotation(a.id, { reveal: { ...(a.reveal ?? { fade: 0.25 }), at: v } }),
          ),
        ),
      );
      if (a.type === "arrow" || a.type === "line" || a.type === "connect") {
        out.push(
          this.check(it.inspector.drawIn, a.reveal?.mode === "draw", (on) => {
            const base = { at: a.reveal?.at ?? 0, fade: on ? Math.max(0.6, a.reveal?.fade ?? 0) : 0.25 };
            c.updateAnnotation(a.id, { reveal: on ? { ...base, mode: "draw" } : base });
          }),
        );
      }
    }
    out.push(this.actionsRow());
    return out.filter((n): n is Node => n !== null);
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

/** Registers `<trama-board-editor>` (once). */
export function defineBoardEditor(tag = "trama-board-editor"): void {
  if (!customElements.get(tag)) customElements.define(tag, class extends BoardEditorElement {});
}

declare global {
  interface HTMLElementTagNameMap {
    "trama-board-editor": BoardEditorElement;
  }
}

type CameraKey = keyof typeof it.inspector.cameras;

/** The cameras the inspector offers, on a pitch of `w × h` metres (frames as the usual zones of the game). */
function cameraPresets(w: number, h: number): Record<Exclude<CameraKey, "inherit" | "custom">, PhaseCamera> {
  const box = { w: Math.min(36, w / 2), h: Math.min(44, h) };
  return {
    fit: { mode: "fit" },
    ball15: { mode: "ball", zoom: 1.5 },
    ball2: { mode: "ball", zoom: 2 },
    left: { mode: "frame", x: 0, y: 0, w: w / 2, h },
    right: { mode: "frame", x: w / 2, y: 0, w: w / 2, h },
    middle: { mode: "frame", x: w / 4, y: 0, w: w / 2, h },
    boxLeft: { mode: "frame", x: 0, y: (h - box.h) / 2, w: box.w, h: box.h },
    boxRight: { mode: "frame", x: w - box.w, y: (h - box.h) / 2, w: box.w, h: box.h },
  };
}

/** Which preset a phase camera is («custom» for a frame drawn elsewhere, «inherit» when there is none). */
function cameraKey(cam: PhaseCamera | undefined, presets: ReturnType<typeof cameraPresets>): CameraKey {
  if (!cam) return "inherit";
  const same = (a: PhaseCamera, b: PhaseCamera) => JSON.stringify(a) === JSON.stringify(b);
  const found = (Object.keys(presets) as (keyof typeof presets)[]).find((k) => same(presets[k], cam));
  return found ?? "custom";
}
