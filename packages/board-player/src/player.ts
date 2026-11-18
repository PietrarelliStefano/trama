/**
 * `<mind-board-player>` (docs/BOARDMIND_PROGETTAZIONE.md §3.1): plays a board read-only. Light
 * on purpose (no editor code), for the app, the shared-link page and embeds on club sites.
 *
 *   <mind-board-player autoplay loop></mind-board-player>
 *   player.doc = board;
 *
 * Attributes: `autoplay`, `loop`, `arrows-before` («frecce prima del movimento», §5.4),
 * `controls="none"` to hide the controls, `theme="light|dark"`.
 */
import { locate, phaseStart, sceneAt, totalDuration, type BoardDoc } from "@mind/board-core";
import { renderCanvas } from "@mind/board-render";
import { it } from "./it";

const SPEEDS = [0.5, 1, 1.5, 2];

const STYLES = `
:host {
  --_bg: var(--mbp-bg, #f4f5f2); --_panel: var(--mbp-panel, #ffffff); --_ink: var(--mbp-ink, #1b1f1c);
  --_muted: var(--mbp-muted, #5d665f); --_line: var(--mbp-line, #d9ddd6); --_accent: var(--mbp-accent, #2f6fdb);
  --_accent-ink: var(--mbp-accent-ink, #ffffff); --_field: var(--mbp-field, #3d8a4b);
  display: block; color: var(--_ink); font: 14px/1.35 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
}
@media (prefers-color-scheme: dark) {
  :host(:not([theme="light"])) {
    --_bg: var(--mbp-bg, #121513); --_panel: var(--mbp-panel, #1b201d); --_ink: var(--mbp-ink, #e8ebe7);
    --_muted: var(--mbp-muted, #9aa49c); --_line: var(--mbp-line, #2d342f); --_accent: var(--mbp-accent, #5b8ff0);
    --_accent-ink: var(--mbp-accent-ink, #0b1220); color-scheme: dark;
  }
}
:host([theme="dark"]) {
  --_bg: var(--mbp-bg, #121513); --_panel: var(--mbp-panel, #1b201d); --_ink: var(--mbp-ink, #e8ebe7);
  --_muted: var(--mbp-muted, #9aa49c); --_line: var(--mbp-line, #2d342f); --_accent: var(--mbp-accent, #5b8ff0);
  --_accent-ink: var(--mbp-accent-ink, #0b1220); color-scheme: dark;
}
* { box-sizing: border-box; }
.wrap { display: flex; flex-direction: column; gap: 8px; height: 100%; }
.stage { position: relative; flex: 1; min-height: 200px; aspect-ratio: 116 / 79; max-width: 100%; background: var(--_field); border-radius: 8px; overflow: hidden; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.caption { min-height: 1.4em; margin: 0; font-weight: 600; font-size: 1.05em; }
.controls { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; }
.controls[hidden] { display: none; }
button, select {
  font: inherit; color: var(--_ink); background: var(--_panel); border: 1px solid var(--_line); border-radius: 8px;
  min-height: 36px; padding: 4px 12px; cursor: pointer; touch-action: manipulation;
}
button:focus-visible, select:focus-visible, input:focus-visible { outline: 2px solid var(--_accent); outline-offset: 2px; }
.play, .phases button[aria-current="step"] { background: var(--_accent); border-color: var(--_accent); color: var(--_accent-ink); }
input[type="range"] { flex: 1 1 160px; accent-color: var(--_accent); }
.time { color: var(--_muted); font-variant-numeric: tabular-nums; min-width: 10ch; }
.phases { display: flex; flex-wrap: wrap; gap: 6px; }
`;

export class BoardPlayerElement extends HTMLElement {
  static observedAttributes = ["controls", "arrows-before"];
  private board: BoardDoc | null = null;
  private canvas: HTMLCanvasElement;
  private caption: HTMLElement;
  private controls: HTMLElement;
  private playButton: HTMLButtonElement;
  private slider: HTMLInputElement;
  private time: HTMLElement;
  private phases: HTMLElement;
  private speed = 1;
  private t = 0;
  private playing = false;
  private last = 0;
  private frame = 0;
  private resize: ResizeObserver | null = null;

  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${STYLES}</style>
      <div class="wrap">
        <div class="stage"><canvas role="img"></canvas></div>
        <p class="caption" aria-live="polite"></p>
        <div class="controls">
          <button class="play" type="button"></button>
          <button class="restart" type="button">${it.restart}</button>
          <input type="range" min="0" step="0.01" value="0" aria-label="${it.timeline}">
          <span class="time"></span>
          <select aria-label="${it.speed}">${SPEEDS.map((s) => `<option value="${s}"${s === 1 ? " selected" : ""}>${String(s).replace(".", ",")}×</option>`).join("")}</select>
          <div class="phases"></div>
        </div>
      </div>`;
    this.canvas = root.querySelector("canvas")!;
    this.caption = root.querySelector(".caption")!;
    this.controls = root.querySelector(".controls")!;
    this.playButton = root.querySelector(".play")!;
    this.slider = root.querySelector("input")!;
    this.time = root.querySelector(".time")!;
    this.phases = root.querySelector(".phases")!;
    this.playButton.addEventListener("click", () => (this.playing ? this.pause() : this.play()));
    root.querySelector(".restart")!.addEventListener("click", () => this.seek(0));
    this.slider.addEventListener("input", () => {
      this.pause();
      this.seek(Number(this.slider.value));
    });
    root
      .querySelector("select")!
      .addEventListener("change", (e) => (this.speed = Number((e.target as HTMLSelectElement).value)));
    this.phases.addEventListener("click", (e) => {
      const i = (e.target as HTMLElement).closest<HTMLElement>("[data-i]")?.dataset.i;
      if (i === undefined || !this.board) return;
      this.pause();
      this.seek(phaseStart(this.board, Number(i)));
    });
    this.addEventListener("keydown", (e) => {
      if (e.key === " " && (e.target === this || e.composedPath()[0] === this.canvas)) {
        e.preventDefault();
        if (this.playing) this.pause();
        else this.play();
      }
    });
  }

  get doc(): BoardDoc | null {
    return this.board;
  }

  set doc(doc: BoardDoc | null) {
    this.board = doc;
    this.t = 0;
    this.buildPhases();
    this.update();
    if (doc && this.hasAttribute("autoplay")) this.play();
    else this.pause();
  }

  /** Current time in seconds. */
  get currentTime(): number {
    return this.t;
  }

  play(): void {
    if (!this.board || this.playing) return;
    if (this.t >= totalDuration(this.board)) this.t = 0;
    this.playing = true;
    this.last = performance.now();
    this.update();
    this.schedule();
  }

  pause(): void {
    this.playing = false;
    this.update();
  }

  seek(t: number): void {
    if (!this.board) return;
    this.t = Math.min(Math.max(t, 0), totalDuration(this.board));
    this.update();
    this.schedule();
  }

  connectedCallback(): void {
    if (!this.hasAttribute("tabindex")) this.tabIndex = 0;
    this.resize = new ResizeObserver(() => this.schedule());
    this.resize.observe(this.canvas);
    this.schedule();
  }

  disconnectedCallback(): void {
    this.resize?.disconnect();
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.playing = false;
  }

  attributeChangedCallback(): void {
    this.controls.hidden = this.getAttribute("controls") === "none";
    this.schedule();
  }

  private buildPhases(): void {
    const doc = this.board;
    this.phases.replaceChildren(
      ...(doc && doc.phases.length > 1
        ? doc.phases.map((_, i) => {
            const b = document.createElement("button");
            b.type = "button";
            b.dataset.i = String(i);
            b.textContent = it.phase(i);
            return b;
          })
        : []),
    );
  }

  private update(): void {
    const doc = this.board;
    const total = doc ? totalDuration(doc) : 0;
    this.playButton.textContent = this.playing ? it.pause : it.play;
    this.playButton.disabled = !doc || total === 0;
    this.slider.max = String(total);
    this.slider.value = String(this.t);
    this.time.textContent = it.time(this.t, total);
    this.canvas.setAttribute("aria-label", doc ? `${it.label}: ${doc.title}` : it.label);
    const current = doc ? locate(doc, this.t).index : -1;
    for (const b of this.phases.querySelectorAll<HTMLElement>("button")) {
      b.setAttribute("aria-current", Number(b.dataset.i) === current ? "step" : "false");
    }
  }

  private schedule(): void {
    if (!this.frame && this.isConnected) this.frame = requestAnimationFrame((now) => this.draw(now));
  }

  private draw(now: number): void {
    this.frame = 0;
    const doc = this.board;
    if (!doc) return;
    if (this.playing) {
      const total = totalDuration(doc);
      this.t += ((now - this.last) / 1000) * this.speed;
      this.last = now;
      if (this.t >= total) {
        if (this.hasAttribute("loop")) this.t = 0;
        else {
          this.t = total;
          this.playing = false;
        }
      }
      this.update();
    }
    const scene = sceneAt(doc, this.t, { arrowsBeforeMove: this.hasAttribute("arrows-before") });
    this.caption.textContent = scene.caption ?? "";
    const rect = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    const ctx = this.canvas.getContext("2d");
    if (ctx) renderCanvas(ctx, scene, { width, height });
    if (this.playing) this.schedule();
  }
}

/** Registers `<mind-board-player>` (once). */
export function defineBoardPlayer(tag = "mind-board-player"): void {
  if (!customElements.get(tag)) customElements.define(tag, class extends BoardPlayerElement {});
}

declare global {
  interface HTMLElementTagNameMap {
    "mind-board-player": BoardPlayerElement;
  }
}
