import {
  fromTrainMind,
  phaseStart,
  sceneAt,
  stillScene,
  totalDuration,
  type BoardDoc,
  type BoardSettings,
  type Pitch,
  type TrainMindSchema,
} from "@mind/board-core";
import library from "@mind/board-core/fixtures/trainmind-base-drills.json";
import { renderCanvas, renderSvg } from "@mind/board-render";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { demoBoard } from "./demoBoard";
import { Editor } from "./Editor";
import { it } from "./it";

const drills = library.drills as Array<{ id: string; nome: string; schema: TrainMindSchema }>;
const SPEEDS = [0.5, 1, 2] as const;

function loadBoard(key: string): BoardDoc {
  if (key === "demo") return demoBoard();
  const d = drills.find((x) => x.id === key)!;
  return fromTrainMind(d.schema, { id: d.id, title: d.nome });
}

export function App() {
  const [key, setKey] = useState("demo");
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [arrowsBefore, setArrowsBefore] = useState(false);
  const [trails, setTrails] = useState(true);
  const [labels, setLabels] = useState(true);
  const [size, setSize] = useState<BoardSettings["playerSize"]>("m");
  const [surface, setSurface] = useState<Pitch["surface"] | null>(null);

  const [mode, setMode] = useState<"play" | "edit">("play");
  const loaded = useMemo(() => loadBoard(key), [key]);
  const [edited, setEdited] = useState<BoardDoc | null>(null);
  useEffect(() => setEdited(null), [key]);
  const base = edited ?? loaded;
  const onEdit = useCallback((doc: BoardDoc) => setEdited(doc), []);
  const doc = useMemo<BoardDoc>(
    () => ({
      ...base,
      pitch: { ...base.pitch, surface: surface ?? base.pitch.surface },
      settings: { ...base.settings, showTrails: trails, showLabels: labels, playerSize: size },
    }),
    [base, surface, trails, labels, size],
  );
  const total = totalDuration(doc);
  const animated = doc.phases.length > 1;
  const scene = useMemo(
    () => (animated ? sceneAt(doc, t, { arrowsBeforeMove: arrowsBefore }) : stillScene(doc, 0)),
    [doc, t, arrowsBefore, animated],
  );

  // Playback clock.
  useEffect(() => {
    if (!playing || !animated || mode !== "play") return;
    let last = performance.now();
    let raf = requestAnimationFrame(function tick(now) {
      const dt = ((now - last) / 1000) * speed;
      last = now;
      setT((prev) => (prev + dt >= total ? 0 : prev + dt));
      raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, [playing, animated, speed, total, mode]);

  useEffect(() => setT(0), [key]);

  // Canvas drawing, sized to its box in device pixels.
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = canvasRef.current!;
    const ro = new ResizeObserver(([entry]) => {
      const r = entry!.contentRect;
      setBox({ w: r.width, h: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const el = canvasRef.current;
    if (!el || !box.w) return;
    const dpr = window.devicePixelRatio || 1;
    const width = Math.round(box.w * dpr);
    const height = Math.round(box.h * dpr);
    if (el.width !== width) el.width = width;
    if (el.height !== height) el.height = height;
    renderCanvas(el.getContext("2d")!, scene, { width, height });
  }, [scene, box]);

  const downloadSvg = () => {
    const svg = renderSvg(stillScene(doc, scene.phaseIndex), { label: doc.title });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    a.download = `${doc.id}-fase-${scene.phaseIndex + 1}.svg`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="app">
      <header>
        <h1>
          {it.title} <span>{it.subtitle}</span>
        </h1>
        <div className="modes" role="tablist" aria-label={it.mode}>
          <button
            role="tab"
            aria-selected={mode === "play"}
            className={mode === "play" ? "on" : ""}
            onClick={() => setMode("play")}
          >
            {it.modePlay}
          </button>
          <button
            role="tab"
            aria-selected={mode === "edit"}
            className={mode === "edit" ? "on" : ""}
            onClick={() => setMode("edit")}
          >
            {it.modeEdit}
          </button>
        </div>
        <label className="field">
          <span>{it.board}</span>
          <select value={key} onChange={(e) => setKey(e.target.value)}>
            <option value="demo">{it.demoBoard}</option>
            <optgroup label={it.library}>
              {drills.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nome}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
      </header>

      {mode === "edit" && (
        <div className="editor-wrap">
          <Editor doc={base} onChange={onEdit} />
        </div>
      )}

      <div className="stage" hidden={mode === "edit"}>
        <canvas ref={canvasRef} role="img" aria-label={`${it.canvasLabel}: ${doc.title}`} />
      </div>
      {mode === "play" && (
        <>
          <p className="caption" aria-live="polite">
            {animated ? (scene.caption ?? "") : it.staticNote}
          </p>

          {animated && (
            <section className="transport" aria-label={it.timeline}>
              <button className="primary" onClick={() => setPlaying((p) => !p)}>
                {playing ? it.pause : it.play}
              </button>
              <button onClick={() => setT(0)}>{it.restart}</button>
              <input
                type="range"
                min={0}
                max={total}
                step={0.01}
                value={t}
                aria-label={it.timeline}
                onChange={(e) => {
                  setPlaying(false);
                  setT(Number(e.target.value));
                }}
              />
              <span className="time">{it.time(scene.t, total)}</span>
            </section>
          )}

          {animated && (
            <nav className="phases">
              {doc.phases.map((ph, i) => (
                <button
                  key={ph.id}
                  className={i === scene.phaseIndex ? "on" : ""}
                  onClick={() => {
                    setPlaying(false);
                    setT(phaseStart(doc, i));
                  }}
                >
                  {it.phase(i)}
                </button>
              ))}
            </nav>
          )}

          <section className="options">
            {animated && (
              <label className="field">
                <span>{it.speed}</span>
                <select value={speed} onChange={(e) => setSpeed(Number(e.target.value) as (typeof SPEEDS)[number])}>
                  {SPEEDS.map((s) => (
                    <option key={s} value={s}>
                      {String(s).replace(".", ",")}×
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="field">
              <span>{it.playerSize}</span>
              <select value={size} onChange={(e) => setSize(e.target.value as BoardSettings["playerSize"])}>
                {(["s", "m", "l"] as const).map((s) => (
                  <option key={s} value={s}>
                    {it.sizes[s]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{it.surface}</span>
              <select
                value={surface ?? base.pitch.surface}
                onChange={(e) => setSurface(e.target.value as Pitch["surface"])}
              >
                {(["grass", "stripes", "plain", "print"] as const).map((s) => (
                  <option key={s} value={s}>
                    {it.surfaces[s]}
                  </option>
                ))}
              </select>
            </label>
            {animated && (
              <label className="check">
                <input type="checkbox" checked={arrowsBefore} onChange={(e) => setArrowsBefore(e.target.checked)} />
                {it.arrowsBefore}
              </label>
            )}
            {animated && (
              <label className="check">
                <input type="checkbox" checked={trails} onChange={(e) => setTrails(e.target.checked)} />
                {it.trails}
              </label>
            )}
            <label className="check">
              <input type="checkbox" checked={labels} onChange={(e) => setLabels(e.target.checked)} />
              {it.labels}
            </label>
            {/* Hidden where downloads are blocked (the published preview page). */}
            {!import.meta.env.VITE_NO_DOWNLOAD && <button onClick={downloadSvg}>{it.downloadSvg}</button>}
          </section>
        </>
      )}
    </div>
  );
}
