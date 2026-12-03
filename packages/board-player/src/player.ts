/**
 * `<trama-board-player>` (docs/BOARDMIND_PROGETTAZIONE.md §3.1): plays a board read-only. Light
 * on purpose (no editor code), for the app, the shared-link page and embeds on club sites.
 *
 *   <trama-board-player autoplay loop></trama-board-player>
 *   player.doc = board;
 *
 * Attributes: `autoplay`, `loop`, `arrows-before` («frecce prima del movimento», §5.4),
 * `controls="none"` to hide the controls, `theme="light"`, `fill` to use all the host's height.
 *
 * Arrows → and ← (or `step(1)` / `step(-1)`) move one phase at a time, like slides: forward plays the
 * movement and stops when the phase is reached, back jumps to the previous phase.
 */
import { locate, moveDuration, phaseStart, sceneAt, totalDuration, type BoardDoc } from "@trama/board-core";
import { hasLightEffects, renderCanvas, type PhotoLookup } from "@trama/board-render";
import { card, cut, field, font, ui, type UiPalette } from "@trama/tokens";
import { it } from "./it";

const SPEEDS = [0.5, 1, 1.5, 2];

/** The user asked for less motion: light effects stand still when the board does. */
const reducedMotion = (): boolean =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** When phase `i` is reached: its movement is over (start of its hold). */
export const phaseReached = (doc: BoardDoc, i: number): number => phaseStart(doc, i) + moveDuration(doc, i);

/**
 * One step of the presentation from time `t`: forward to the end of the current movement or to the next
 * phase (`animate`: play up to `to`), back to the previous phase (a jump). Null when there is nowhere to go.
 */
export function presentationStep(doc: BoardDoc, t: number, dir: 1 | -1): { to: number; animate: boolean } | null {
  const n = doc.phases.length;
  const eps = 1e-6;
  // The phase whose movement has started (the last start at or before t).
  let i = 0;
  while (i + 1 < n && phaseStart(doc, i + 1) <= t + eps) i++;
  if (dir === 1) {
    if (t < phaseReached(doc, i) - eps) return { to: phaseReached(doc, i), animate: true };
    return i + 1 < n ? { to: phaseReached(doc, i + 1), animate: true } : null;
  }
  const back = t > phaseReached(doc, i) + eps ? i : i - 1;
  return back >= 0 ? { to: phaseReached(doc, back), animate: false } : null;
}

const d = ui.dark;
const l = ui.light;

/** Fallbacks from @trama/tokens; hosts can override them with --mbp-*. Dark by default (BRAND §5). */
const vars = (
  t: UiPalette,
) => `--_bg: var(--mbp-bg, ${t.bg}); --_panel: var(--mbp-panel, ${t.panel}); --_ink: var(--mbp-ink, ${t.text});
  --_muted: var(--mbp-muted, ${t.textMuted}); --_line: var(--mbp-line, ${t.line}); --_accent: var(--mbp-accent, ${t.accent});
  --_accent-ink: var(--mbp-accent-ink, ${t.accentInk}); --_focus: var(--mbp-focus, ${t.focus});`;

const STYLES = `
:host {
  ${vars(d)} --_field: var(--mbp-field, ${field.grass});
  display: block; color: var(--_ink); font: 14px/1.35 ${font.text};
  color-scheme: dark;
}
:host([theme="light"]) { ${vars(l)} color-scheme: light; }
* { box-sizing: border-box; }
.wrap { display: flex; flex-direction: column; gap: 8px; height: 100%; }
.stage { position: relative; flex: 1; min-height: 200px; aspect-ratio: 116 / 79; max-width: 100%; background: var(--_field); border-radius: 8px; overflow: hidden; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
/* \`fill\`: the stage takes all the height the host gives (presentation, full screen). */
:host([fill]) .wrap { height: 100%; }
:host([fill]) .stage { aspect-ratio: auto; min-height: 0; }
/* «Regia» (BRAND §10): phase box = number on the light block + caption bar; cut bars; one timeline. */
.caption { min-height: 1.9em; margin: 0; display: flex; align-items: stretch; font-weight: 600; font-size: 1.05em; }
.caption .num {
  background: ${card.phaseBlock}; color: ${card.phaseInk}; font: 800 1.1em/1 ${font.display};
  display: grid; place-items: center; min-width: 2.4em; padding: 0 6px; font-variant-numeric: tabular-nums;
}
.caption .text {
  background: var(--_panel); padding: 4px ${cut.md + 10}px 4px 10px; display: flex; align-items: center;
  clip-path: polygon(0 0, 100% 0, calc(100% - ${cut.md}px) 100%, 0 100%);
}
.caption .text:empty { display: none; }
.controls { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; }
.controls[hidden] { display: none; }
button, select {
  font: inherit; color: var(--_ink); background: var(--_panel); border: 1px solid var(--_line); border-radius: 8px;
  min-height: 36px; padding: 4px 12px; cursor: pointer; touch-action: manipulation;
}
button:focus-visible, select:focus-visible, input:focus-visible { outline: 2px solid var(--_focus); outline-offset: 2px; }
.play {
  background: var(--_accent); border-color: var(--_accent); color: var(--_accent-ink); border-radius: 0; font-weight: 700;
  padding-right: ${cut.md + 12}px; clip-path: polygon(0 0, 100% 0, calc(100% - ${cut.md}px) 100%, 0 100%);
}
input[type="range"] { flex: 1 1 160px; accent-color: var(--_accent); }
.time { color: var(--_muted); font: 600 1.05em ${font.display}; font-variant-numeric: tabular-nums; min-width: 10ch; }
.phases {
  display: flex; flex: 1 1 100%; gap: 2px; background: var(--_line);
  clip-path: polygon(0 0, 100% 0, calc(100% - ${cut.md}px) 100%, 0 100%);
}
.phases button {
  border: 0; border-radius: 0; min-width: 0; flex: 1 1 0; padding: 4px 6px; white-space: nowrap; overflow: hidden;
  text-overflow: ellipsis; border-bottom: 3px solid transparent; font: 700 0.95em ${font.display}; text-transform: uppercase;
}
.phases button:last-child { padding-right: ${cut.md + 6}px; }
.phases button[aria-current="step"] { background: ${card.phaseBlock}; color: ${card.phaseInk}; border-bottom-color: var(--_accent); }
.more { display: none; position: relative; }
.more summary {
  list-style: none; display: grid; place-items: center; min-width: 36px; min-height: 36px; cursor: pointer;
  border: 1px solid var(--_line); border-radius: 8px; background: var(--_panel); font-weight: 700;
}
.more summary::-webkit-details-marker { display: none; }
.more[open] label {
  position: absolute; right: 0; bottom: calc(100% + 4px); z-index: 1; display: grid; gap: 4px; padding: 8px;
  background: var(--_panel); border: 1px solid var(--_line); border-radius: 8px; white-space: nowrap;
}
/* \`size="large"\` (field mode, Train F6): bigger type, «Pausa» and «Da capo» sharing a full line, targets of
   56 px, the speed in the «…» menu. */
:host([size="large"]) { font-size: 16px; }
:host([size="large"]) button, :host([size="large"]) select, :host([size="large"]) .more summary { min-height: 56px; min-width: 56px; }
:host([size="large"]) .play, :host([size="large"]) .restart { flex: 1 1 calc(50% - 5px); }
:host([size="large"]) .controls > select.speed { display: none; }
:host([size="large"]) .more { display: block; }
`;

export class BoardPlayerElement extends HTMLElement {
  static observedAttributes = ["controls", "arrows-before"];
  private board: BoardDoc | null = null;
  private canvas: HTMLCanvasElement;
  private caption: HTMLElement;
  private captionNum: HTMLElement;
  private controls: HTMLElement;
  private playButton: HTMLButtonElement;
  private slider: HTMLInputElement;
  private time: HTMLElement;
  private phases: HTMLElement;
  private speed = 1;
  private t = 0;
  private playing = false;
  /** Where a presentation step stops playing. */
  private stopAt: number | null = null;
  private last = 0;
  private frame = 0;
  private resize: ResizeObserver | null = null;

  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    const speedOptions = SPEEDS.map(
      (s) => `<option value="${s}"${s === 1 ? " selected" : ""}>${String(s).replace(".", ",")}×</option>`,
    ).join("");
    root.innerHTML = `<style>${STYLES}</style>
      <div class="wrap">
        <div class="stage"><canvas role="img"></canvas></div>
        <p class="caption" aria-live="polite"><span class="num"></span><span class="text"></span></p>
        <div class="controls">
          <button class="play" type="button"></button>
          <button class="restart" type="button">${it.restart}</button>
          <input type="range" min="0" step="0.01" value="0" aria-label="${it.timeline}">
          <span class="time"></span>
          <select class="speed" aria-label="${it.speed}">${speedOptions}</select>
          <details class="more">
            <summary aria-label="${it.more}" title="${it.more}">…</summary>
            <label>${it.speed} <select class="speed">${speedOptions}</select></label>
          </details>
          <div class="phases"></div>
        </div>
      </div>`;
    this.canvas = root.querySelector("canvas")!;
    this.caption = root.querySelector(".caption .text")!;
    this.captionNum = root.querySelector(".caption .num")!;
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
    // Two copies of the speed: inline, and in the «…» menu of the large size (field mode); they stay in step.
    const speeds = [...root.querySelectorAll<HTMLSelectElement>("select.speed")];
    for (const sel of speeds)
      sel.addEventListener("change", () => {
        this.speed = Number(sel.value);
        for (const other of speeds) other.value = sel.value;
      });
    this.phases.addEventListener("click", (e) => {
      const i = (e.target as HTMLElement).closest<HTMLElement>("[data-i]")?.dataset.i;
      if (i === undefined || !this.board) return;
      this.pause();
      this.seek(phaseStart(this.board, Number(i)));
    });
    this.addEventListener("keydown", (e) => {
      const onStage = e.target === this || e.composedPath()[0] === this.canvas;
      if (e.key === " " && onStage) {
        e.preventDefault();
        if (this.playing) this.pause();
        else this.play();
      } else if (onStage && (e.key === "ArrowRight" || e.key === "PageDown")) {
        e.preventDefault();
        this.step(1);
      } else if (onStage && (e.key === "ArrowLeft" || e.key === "PageUp")) {
        e.preventDefault();
        this.step(-1);
      }
    });
  }

  private photoLookup: PhotoLookup | null = null;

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

  /**
   * Decoded player photos (the editor's `photoLookup`), shown in the discs. Never set on public links: there the
   * players show the number (03/12/2026).
   */
  get photos(): PhotoLookup | null {
    return this.photoLookup;
  }

  set photos(photos: PhotoLookup | null) {
    this.photoLookup = photos;
    this.schedule();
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
    this.stopAt = null;
    this.update();
  }

  /** One phase forward (played) or back (jumped), as in a presentation. */
  step(dir: 1 | -1): void {
    if (!this.board) return;
    const next = presentationStep(this.board, this.t, dir);
    if (!next) return;
    if (!next.animate) {
      this.pause();
      this.seek(next.to);
      return;
    }
    this.pause();
    this.stopAt = next.to;
    this.playing = true;
    this.last = performance.now();
    this.update();
    this.schedule();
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
            // Segments of one timeline, as long as the phases (at least a little for zero-length ones).
            b.style.flexGrow = String(Math.max(0.4, moveDuration(doc, i) + doc.phases[i]!.hold));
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
      if (this.stopAt !== null && this.t >= this.stopAt) {
        this.t = this.stopAt;
        this.stopAt = null;
        this.playing = false;
      } else if (this.t >= total) {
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
    this.captionNum.textContent = String(scene.phaseIndex).padStart(2, "0");
    const rect = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    const ctx = this.canvas.getContext("2d");
    // Lights (Focus, Faro) follow the wall clock, so they keep moving on a paused board (§16.2).
    const still = reducedMotion();
    if (ctx)
      renderCanvas(ctx, scene, {
        width,
        height,
        ...(still ? {} : { effectsTime: now / 1000 }),
        ...(this.photoLookup ? { photos: this.photoLookup } : {}),
      });
    if (this.playing || (hasLightEffects(scene) && !still)) this.schedule();
  }
}

/** Registers `<trama-board-player>` (once). */
export function defineBoardPlayer(tag = "trama-board-player"): void {
  if (!customElements.get(tag)) customElements.define(tag, class extends BoardPlayerElement {});
}

declare global {
  interface HTMLElementTagNameMap {
    "trama-board-player": BoardPlayerElement;
  }
}
