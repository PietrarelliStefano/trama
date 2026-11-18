/** Styles of <mind-board-editor>. Hosts can theme it through the --mbe-* custom properties. */
export const STYLES = `
:host {
  --_bg: var(--mbe-bg, #f4f5f2);
  --_panel: var(--mbe-panel, #ffffff);
  --_ink: var(--mbe-ink, #1b1f1c);
  --_muted: var(--mbe-muted, #5d665f);
  --_line: var(--mbe-line, #d9ddd6);
  --_accent: var(--mbe-accent, #2f6fdb);
  --_accent-ink: var(--mbe-accent-ink, #ffffff);
  --_danger: var(--mbe-danger, #c62828);
  --_field: var(--mbe-field, #2f6b3d);
  display: block;
  height: 100%;
  min-height: 480px;
  color: var(--_ink);
  background: var(--_bg);
  font: 14px/1.35 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  outline: none;
  -webkit-tap-highlight-color: transparent;
}
@media (prefers-color-scheme: dark) {
  :host(:not([theme="light"])) {
    --_bg: var(--mbe-bg, #121513);
    --_panel: var(--mbe-panel, #1b201d);
    --_ink: var(--mbe-ink, #e8ebe7);
    --_muted: var(--mbe-muted, #9aa49c);
    --_line: var(--mbe-line, #2d342f);
    --_accent: var(--mbe-accent, #5b8ff0);
    --_accent-ink: var(--mbe-accent-ink, #0b1220);
    --_danger: var(--mbe-danger, #ef6b6b);
    color-scheme: dark;
  }
}
:host([theme="dark"]) {
  --_bg: var(--mbe-bg, #121513);
  --_panel: var(--mbe-panel, #1b201d);
  --_ink: var(--mbe-ink, #e8ebe7);
  --_muted: var(--mbe-muted, #9aa49c);
  --_line: var(--mbe-line, #2d342f);
  --_accent: var(--mbe-accent, #5b8ff0);
  --_accent-ink: var(--mbe-accent-ink, #0b1220);
  --_danger: var(--mbe-danger, #ef6b6b);
  color-scheme: dark;
}
* { box-sizing: border-box; }
.editor {
  height: 100%;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) 280px;
  grid-template-rows: minmax(0, 1fr) auto;
  grid-template-areas: "tools main inspector" "strip strip strip";
}
.toolbar {
  grid-area: tools;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 8px 6px;
  border-right: 1px solid var(--_line);
  background: var(--_panel);
  overflow-y: auto;
}
.group { display: grid; grid-template-columns: repeat(3, 38px); gap: 4px; }
.group + .group { padding-top: 10px; border-top: 1px solid var(--_line); }
button {
  font: inherit;
  color: var(--_ink);
  background: var(--_panel);
  border: 1px solid var(--_line);
  border-radius: 8px;
  min-height: 36px;
  padding: 4px 10px;
  cursor: pointer;
  touch-action: manipulation;
}
button:disabled { opacity: 0.4; cursor: default; }
button:focus-visible, input:focus-visible, select:focus-visible { outline: 2px solid var(--_accent); outline-offset: 2px; }
.tool, .icon { width: 38px; height: 38px; padding: 0; display: grid; place-items: center; }
.tool[aria-pressed="true"], .icon[aria-pressed="true"] { background: var(--_accent); border-color: var(--_accent); color: var(--_accent-ink); }
.main { grid-area: main; display: flex; flex-direction: column; min-width: 0; min-height: 0; }
.topbar { display: flex; align-items: center; gap: 6px; padding: 6px 8px; border-bottom: 1px solid var(--_line); flex-wrap: wrap; }
.topbar .sep { width: 1px; height: 24px; background: var(--_line); margin: 0 4px; }
.topbar .spacer { flex: 1; }
.time { color: var(--_muted); font-variant-numeric: tabular-nums; }
.play { display: inline-flex; align-items: center; gap: 6px; background: var(--_accent); color: var(--_accent-ink); border-color: var(--_accent); }
.stage { position: relative; flex: 1; min-height: 240px; background: var(--_field); }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; cursor: crosshair; }
canvas[data-tool="select"] { cursor: default; }
.caption { min-height: 1.6em; padding: 4px 10px; font-weight: 600; }
.menu {
  position: absolute; z-index: 2; min-width: 170px; display: flex; flex-direction: column; gap: 2px; padding: 4px;
  background: var(--_panel); border: 1px solid var(--_line); border-radius: 10px; box-shadow: 0 6px 24px rgba(0,0,0,.25);
}
.menu[hidden] { display: none; }
.menu button { border: 0; text-align: left; }
.danger { color: var(--_danger); }
.inspector {
  grid-area: inspector; overflow-y: auto; padding: 10px 12px; border-left: 1px solid var(--_line); background: var(--_panel);
  display: flex; flex-direction: column; gap: 10px;
}
.inspector > * { flex-shrink: 0; }
.inspector h3 { margin: 0; font-size: 1rem; }
.inspector h4 { margin: 6px 0 0; font-size: 0.85rem; color: var(--_muted); font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; }
.field { display: flex; flex-direction: column; gap: 3px; font-size: 0.8rem; color: var(--_muted); min-width: 0; }
.row > .field { flex: 1; }
.field .value { color: var(--_ink); font-size: 0.9rem; }
.check { display: flex; align-items: center; gap: 8px; }
.row { display: flex; gap: 8px; align-items: flex-end; }
.row.actions { flex-wrap: wrap; }
input[type="text"], input[type="number"], select {
  font: inherit; color: var(--_ink); background: var(--_bg); border: 1px solid var(--_line); border-radius: 8px;
  padding: 6px 8px; min-height: 36px; width: 100%; min-width: 0;
}
input[type="range"] { width: 100%; accent-color: var(--_accent); }
input[type="color"] { width: 48px; height: 32px; border: 1px solid var(--_line); border-radius: 6px; padding: 0; background: none; }
.link { border: 0; background: none; color: var(--_accent); padding: 0; text-align: left; min-height: 0; }
.primary { background: var(--_accent); color: var(--_accent-ink); border-color: var(--_accent); }
.muted, .hint { color: var(--_muted); margin: 0; }
.hint { font-size: 0.8rem; }
.strip { grid-area: strip; display: flex; gap: 8px; align-items: center; padding: 8px; border-top: 1px solid var(--_line); background: var(--_panel); min-width: 0; }
.thumbs { display: flex; gap: 8px; overflow-x: auto; flex: 1; min-width: 0; padding-bottom: 2px; }
.thumb { flex: none; width: 116px; padding: 4px; display: flex; flex-direction: column; gap: 3px; }
.thumb .img { display: block; line-height: 0; border-radius: 4px; overflow: hidden; }
.thumb .img svg { width: 100%; height: auto; }
.thumb .meta { font-size: 0.75rem; color: var(--_muted); text-align: left; }
.thumb.on { border-color: var(--_accent); box-shadow: 0 0 0 2px var(--_accent); }
.thumb.playing { border-color: var(--_accent); }
.strip-actions { display: flex; gap: 4px; flex: none; }
@media (max-width: 860px) {
  .editor {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(320px, 1fr) auto auto;
    grid-template-areas: "tools" "main" "strip" "inspector";
  }
  .toolbar { flex-direction: row; overflow-x: auto; border-right: 0; border-bottom: 1px solid var(--_line); }
  .group { grid-template-columns: none; grid-auto-flow: column; }
  .group + .group { padding-top: 0; border-top: 0; padding-left: 10px; border-left: 1px solid var(--_line); }
  .inspector { border-left: 0; border-top: 1px solid var(--_line); }
  .strip { flex-wrap: wrap; }
}
@media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
`;
