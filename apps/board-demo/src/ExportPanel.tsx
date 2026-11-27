import type { BoardDoc, BoardSettings } from "@trama/board-core";
import { exportJson, exportPng, exportStrings, exportSvg, fileName } from "@trama/board-export";
import { exportVideo } from "@trama/board-export/video";
import { useRef, useState } from "react";
import { it } from "./it";

function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Export buttons (§8): video with progress and cancel, PNG and SVG of the phase, JSON. */
export function ExportPanel({ doc, phase }: { doc: BoardDoc; phase: number }) {
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const abort = useRef<AbortController | null>(null);
  const [aspect, setAspect] = useState<BoardSettings["aspect"]>(doc.settings.aspect);
  const [stadium, setStadium] = useState(false);

  const video = async () => {
    abort.current = new AbortController();
    setProgress(0);
    setMessage("");
    const started = performance.now();
    try {
      const r = await exportVideo(doc, {
        signal: abort.current.signal,
        onProgress: setProgress,
        watermark: exportStrings.watermark,
        aspect,
        stadium,
      });
      download(r.blob, fileName(doc, r.extension));
      setMessage(it.exportDone(r.extension.toUpperCase(), (performance.now() - started) / 1000));
    } catch (e) {
      setMessage(
        e instanceof DOMException && e.name === "AbortError" ? exportStrings.errors.aborted : (e as Error).message,
      );
    } finally {
      setProgress(null);
      abort.current = null;
    }
  };

  return (
    <div className="export">
      <label>
        {it.format}{" "}
        <select value={aspect} onChange={(e) => setAspect(e.target.value as BoardSettings["aspect"])}>
          {(Object.keys(it.formats) as BoardSettings["aspect"][]).map((a) => (
            <option key={a} value={a}>
              {it.formats[a]}
            </option>
          ))}
        </select>
      </label>
      <label>
        <input type="checkbox" checked={stadium} onChange={(e) => setStadium(e.target.checked)} /> {it.stadium}
      </label>
      {progress === null ? (
        <button className="primary" onClick={video}>
          {it.exportVideo}
        </button>
      ) : (
        <>
          <progress value={progress} max={1} aria-label={it.exportVideo} />
          <button onClick={() => abort.current?.abort()}>{it.cancel}</button>
        </>
      )}
      <button onClick={async () => download(await exportPng(doc, phase, { aspect }), fileName(doc, "png", phase))}>
        {it.exportPng}
      </button>
      <button onClick={() => download(exportSvg(doc, phase), fileName(doc, "svg", phase))}>{it.downloadSvg}</button>
      <button onClick={() => download(exportJson(doc), fileName(doc, "json"))}>{it.exportJson}</button>
      {message && (
        <span className="export-msg" role="status">
          {message}
        </span>
      )}
    </div>
  );
}
