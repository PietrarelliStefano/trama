/**
 * Styles of <trama-board-editor> (docs/BOARDMIND_PROGETTAZIONE.md §16.1): the pitch fills the
 * whole editor and the interface floats above it in dark, semi-transparent panels, in the visual
 * language «Regia» (docs/BRAND.md §10): bars cut on the right, panel headings as bars with an amber
 * rule, the phase strip as a broadcast timeline.
 * Hosts can theme it through the --mbe-* custom properties (and `theme="light"` for light panels).
 * Internal variables are prefixed `--_` (see docs/STATO.md: never reuse a host's names).
 */
import { cut, field, font, radius, shadow, ui } from "@trama/tokens";

const d = ui.dark;
const l = ui.light;

/** Right edge slanted by `px` (BRAND §10). */
const cutRight = (px: number) => `polygon(0 0, 100% 0, calc(100% - ${px}px) 100%, 0 100%)`;
/** Left edge slanted by `px`: the timeline, which starts after the play button. */
const cutLeft = (px: number) => `polygon(${px}px 0, 100% 0, 100% 100%, 0 100%)`;
/** Bottom-right corner cut by `px`: the vertical tool bar. */

export const STYLES = `
:host {
  --_glass: var(--mbe-panel, ${d.panelGlass});
  --_glass-solid: var(--mbe-panel-solid, ${d.panel});
  --_ink: var(--mbe-ink, ${d.text});
  --_muted: var(--mbe-muted, ${d.textMuted});
  --_line: var(--mbe-line, ${d.line});
  --_field-bg: var(--mbe-field-bg, ${d.hover});
  --_accent: var(--mbe-accent, ${d.accent});
  --_accent-ink: var(--mbe-accent-ink, ${d.accentInk});
  --_select: var(--mbe-select, ${d.select});
  --_danger: var(--mbe-danger, ${d.danger});
  --_focus: var(--mbe-focus, ${d.focus});
  --_field: var(--mbe-field, ${field.grassDark});
  --_radius: 0px;
  --_radius-sheet: ${radius.lg}px;
  --_shadow: ${shadow.panel};
  display: block;
  position: relative;
  height: 100%;
  min-height: 480px;
  color: var(--_ink);
  background: var(--_field);
  font: 14px/1.35 ${font.text};
  outline: none;
  overflow: hidden;
  color-scheme: dark;
  -webkit-tap-highlight-color: transparent;
}
:host([theme="light"]) {
  --_glass: var(--mbe-panel, ${l.panelGlass});
  --_glass-solid: var(--mbe-panel-solid, ${l.panel});
  --_ink: var(--mbe-ink, ${l.text});
  --_muted: var(--mbe-muted, ${l.textMuted});
  --_line: var(--mbe-line, ${l.line});
  --_field-bg: var(--mbe-field-bg, ${l.hover});
  --_accent: var(--mbe-accent, ${l.accent});
  --_select: var(--mbe-select, ${l.select});
  --_danger: var(--mbe-danger, ${l.danger});
  --_focus: var(--mbe-focus, ${l.focus});
  --_field: var(--mbe-field, ${l.bg});
  color-scheme: light;
}
* { box-sizing: border-box; }
[hidden] { display: none !important; }
.editor { position: absolute; inset: 0; }

/* The pitch: the whole editor. */
.stage { position: absolute; inset: 0; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; cursor: crosshair; }
canvas[data-tool="select"] { cursor: default; }

/* Floating panels. */
.glass {
  background: var(--_glass);
  border: 1px solid var(--_line);
  border-radius: var(--_radius);
  box-shadow: var(--_shadow);
}
@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .glass { backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
}

button {
  font: inherit;
  color: var(--_ink);
  background: transparent;
  border: 1px solid transparent;
  border-radius: 10px;
  min-height: 36px;
  padding: 4px 10px;
  cursor: pointer;
  touch-action: manipulation;
}
button:hover:not(:disabled) { background: var(--_field-bg); }
button:disabled { opacity: 0.35; cursor: default; }
button:focus-visible, input:focus-visible, select:focus-visible { outline: 2px solid var(--_focus); outline-offset: 2px; }
.tool, .icon, .launcher { width: 40px; height: 40px; padding: 0; display: grid; place-items: center; border-radius: 0; }
/* Pressed tools and toggles in chalk: amber stays for the main action, Riproduci (BRAND §2, §11) */
.tool[aria-pressed="true"], .icon[aria-pressed="true"], .launcher[aria-pressed="true"], .seg[aria-pressed="true"] {
  background: var(--_ink);
  border-color: var(--_ink);
  color: var(--_glass-solid);
}
.tool[aria-pressed="true"]:hover:not(:disabled), .icon[aria-pressed="true"]:hover:not(:disabled),
.launcher[aria-pressed="true"]:hover:not(:disabled), .seg[aria-pressed="true"]:hover:not(:disabled) { background: var(--_ink); }
.launcher { position: relative; }
.launcher::after {
  content: ""; position: absolute; right: 4px; bottom: 4px; width: 0; height: 0;
  border-left: 4px solid transparent; border-bottom: 4px solid currentColor; opacity: 0.6;
}

/* Top: speed and history on the left, title in the middle, play on the right. */
.topbar {
  position: absolute; top: 10px; left: 10px; right: 10px; z-index: 3;
  display: grid; grid-template-columns: 1fr auto 1fr; align-items: start; gap: 8px; pointer-events: none;
}
.topbar > * { pointer-events: auto; }
.top-left, .top-right { display: flex; align-items: center; gap: 4px; padding: 4px; }
.top-left { justify-self: start; }
.top-right { justify-self: end; }
.speed {
  font-variant-numeric: tabular-nums; font-weight: 700; min-width: 56px;
  background: var(--_field-bg); color: var(--_ink); border-color: var(--_line);
}
.title {
  justify-self: center; display: flex; align-items: center; gap: 6px; padding: 4px ${cut.md + 8}px 4px 20px;
  border-radius: 0; clip-path: ${cutRight(cut.md)}; box-shadow: inset 6px 0 0 var(--_accent), var(--_shadow);
}
.title input {
  font: 680 16px/1 ${font.title}; font-stretch: 100%;
  color: var(--_ink); background: transparent; border: 0; min-width: 120px; width: 22ch; max-width: 40vw;
  padding: 6px 0; text-overflow: ellipsis;
}
:host([hide-title]) .title { visibility: hidden; }
.title input:focus { outline: none; }
/* The generic text-field rule below would give the title its own box inside the bar. */
.title input[type="text"] { background: transparent; border: 0; border-radius: 0; min-height: 0; padding: 6px 0; width: 22ch; }
.title input[type="text"]:focus-visible { outline: 2px solid var(--_focus); outline-offset: 4px; }
.time { color: var(--_muted); font-variant-numeric: tabular-nums; padding: 0 6px; }
.play {
  display: inline-flex; align-items: center; gap: 6px; background: var(--_accent); color: var(--_accent-ink); border-color: var(--_accent);
  font-weight: 600; border-radius: 0; padding-right: ${cut.sm + 12}px; clip-path: ${cutRight(cut.sm)};
}
.play:hover:not(:disabled) { background: var(--_accent); filter: brightness(1.08); }
.sep { width: 1px; height: 24px; background: var(--_line); margin: 0 2px; }

/* Left: thin tool bar as a capsule (one icon per group, the group opens in a flyout; plan 2.0, T10). */
.toolbar {
  position: absolute; left: 10px; top: 66px; z-index: 3; display: flex; flex-direction: column; gap: 4px; padding: 6px 5px;
  max-height: calc(100% - 180px); overflow-y: auto; border-radius: 999px;
}
.toolbar .tool, .toolbar .launcher { border-radius: 50%; }
.toolbar .sep { width: 24px; height: 1px; margin: 2px auto; }
.flyout {
  position: absolute; z-index: 4; display: flex; flex-wrap: wrap; gap: 4px; padding: 6px; max-width: 232px;
}
.flyout h4 { width: 100%; margin: 2px 4px 4px; }
.formations { max-width: 300px; overflow-y: auto; align-content: flex-start; }
.formations > * { flex-shrink: 0; }
.formation-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; width: 100%; }
.formation-grid button { min-height: 0; padding: 4px; display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: 0.75rem; }
.formation-grid svg { width: 54px; height: 36px; display: block; }
.space-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; width: 100%; }
.space-grid button { min-height: 0; padding: 4px; display: flex; flex-direction: column; align-items: stretch; gap: 2px; font-size: 0.72rem; text-align: left; line-height: 1.2; }
.space-grid .img { display: flex; align-items: center; justify-content: center; height: 54px; line-height: 0; }
.space-grid .img svg { max-width: 100%; max-height: 54px; width: auto; height: auto; }
.space-grid .detail { color: var(--_muted); }

/* Contextual panel next to the tool bar. */
.inspector {
  position: absolute; left: 70px; top: 66px; z-index: 2; width: 284px; max-height: calc(100% - 180px);
  overflow-y: auto; padding: 12px 14px; display: flex; flex-direction: column; gap: 10px;
}
.inspector > * { flex-shrink: 0; }
/* Panel heading as a broadcast bar: amber rule on the left, in lower case (plan 2.0, T10). */
.inspector h3 {
  margin: -12px -14px 0; padding: 12px 14px 12px 20px; background: var(--_glass-solid); box-shadow: inset 6px 0 0 var(--_accent);
  font: 680 15px/1.2 ${font.title}; font-stretch: 100%;
}
.inspector h3:not(:first-child) { margin-top: 6px; }
.inspector h4, .flyout h4 { margin: 4px 0 0; font-size: 0.8rem; color: var(--_muted); font-weight: 600; }
.section { display: flex; flex-direction: column; gap: 8px; padding-top: 10px; border-top: 1px solid var(--_line); }
.field { display: flex; flex-direction: column; gap: 3px; font-size: 0.8rem; color: var(--_muted); min-width: 0; }
.row > .field { flex: 1; }
.field .value { color: var(--_ink); font-size: 0.9rem; }
.check { display: flex; align-items: center; gap: 8px; }
.row { display: flex; gap: 8px; align-items: flex-end; }
.row.actions { flex-wrap: wrap; }
.segmented { display: flex; gap: 2px; padding: 2px; border-radius: 10px; background: var(--_field-bg); }
.segmented .seg { flex: 1; min-height: 32px; padding: 2px 6px; font-size: 0.85rem; }
.swatches { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.swatch { width: 24px; height: 24px; min-height: 0; padding: 0; border-radius: 50%; border: 2px solid var(--_line); }
.swatch[aria-pressed="true"] { outline: 2px solid var(--_ink); outline-offset: 2px; }
input[type="text"], input[type="number"], select {
  font: inherit; color: var(--_ink); background: var(--_field-bg); border: 1px solid var(--_line); border-radius: 8px;
  padding: 6px 8px; min-height: 36px; width: 100%; min-width: 0;
}
select option { background: var(--_glass-solid); color: var(--_ink); }
input[type="range"] { width: 100%; accent-color: var(--_select); }
input[type="color"] { width: 28px; height: 28px; border: 0; border-radius: 50%; padding: 0; background: none; cursor: pointer; }
input[type="checkbox"] { accent-color: var(--_select); width: 16px; height: 16px; }
.link { border: 0; background: none; color: var(--_accent); padding: 0; text-align: left; min-height: 0; }
.link:hover:not(:disabled) { background: none; text-decoration: underline; }
.primary { background: var(--_accent); color: var(--_accent-ink); border-color: var(--_accent); }
.muted, .hint { color: var(--_muted); margin: 0; }
.hint { font-size: 0.8rem; }
.hint.error { color: var(--_danger); }
.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.danger { color: var(--_danger); }

/* Bottom: caption pill and phase strip. */
/* Phase caption as a broadcast caption bar (BRAND §10). */
.caption {
  position: absolute; left: 50%; bottom: 112px; transform: translateX(-50%); z-index: 2; max-width: min(640px, 80%);
  padding: 9px ${cut.md + 14}px 8px 20px; border-radius: 0; clip-path: ${cutRight(cut.md)}; box-shadow: inset 6px 0 0 var(--_accent);
  font: 600 15px/1.3 ${font.text}; text-align: left;
}
.caption:empty { display: none; }
/* Phase strip as a broadcast timeline: one bar, the left edge slanted after the play button. */
.strip {
  position: absolute; left: 50%; bottom: 10px; transform: translateX(-50%); z-index: 3;
  width: min(920px, calc(100% - 20px)); display: flex; gap: 8px; align-items: center; padding: 6px 8px 6px ${cut.md + 10}px;
  clip-path: ${cutLeft(cut.md)};
}
.thumbs { display: flex; gap: 6px; overflow-x: auto; flex: 1; min-width: 0; padding: 2px; }
.thumb { flex: none; width: 104px; max-width: 240px; padding: 3px; display: flex; flex-direction: column; gap: 2px; border: 1px solid var(--_line); background: var(--_field-bg); }
.thumb .img { display: block; line-height: 0; border-radius: 6px; overflow: hidden; }
.thumb .img svg { width: 100%; height: auto; }
.thumb .meta { font-size: 0.72rem; color: var(--_muted); text-align: left; }
.thumb { border-radius: 0; }
.thumb .img { border-radius: 0; }
.thumb.on { border-color: var(--_ink); box-shadow: inset 0 -4px 0 var(--_accent); }
.thumb.on .meta { color: var(--_ink); font-weight: 700; }
.thumb.playing { border-color: var(--_select); }
.thumb { touch-action: pan-x; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
.thumb.dragging { opacity: 0.45; }
.thumb.drop-before { box-shadow: -3px 0 0 var(--_select); }
.thumb.drop-after { box-shadow: 3px 0 0 var(--_select); }
.strip-actions { display: flex; gap: 2px; flex: none; }

.menu {
  position: absolute; z-index: 5; min-width: 170px; display: flex; flex-direction: column; gap: 2px; padding: 4px;
}
.menu button { border: 0; text-align: left; }

/* iPad portrait and phones: the panel becomes a sheet above the strip (§16.1). */
@media (max-width: 900px) {
  .inspector {
    left: 66px; right: 10px; top: auto; bottom: 108px; width: auto; max-height: 38%;
    border-radius: var(--_radius-sheet) var(--_radius-sheet) 0 0;
  }
  .toolbar { max-height: calc(100% - 190px); }
  .title input, .title input[type="text"] { width: 14ch; }
  .time { display: none; }
  .tool, .icon, .launcher { width: 44px; height: 44px; }
}
:host([data-sheet]) .caption { display: none; }
@media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
`;
