import type { BoardDoc } from "@trama/board-core";
import type { BoardEditorElement } from "@trama/board-editor";
import { exportJson, exportPng, exportStrings, exportSvg, fileName, teamName } from "@trama/board-export";
import { Button, SaveIndicator, Segmented } from "@trama/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { goHome } from "../../App";
import { ClubTheme } from "./ClubTheme";
import { editorPhotos } from "./photos";
import { EditorHost, PlayerHost } from "./hosts";
import { Presentation } from "./Presentation";
import { download } from "./download";
import { ShareBoard } from "./ShareBoard";
import { PublishLibrary } from "./PublishLibrary";
import { useBeta } from "../../beta/beta";
import { supabase } from "../../store";
import { it } from "../../it";
import { useSession } from "../../session";
import { useEntitlement } from "../../rights";
import { useBoardFeatures } from "../../billing/useBoardFeatures";
import { track } from "../../telemetry/telemetry";

type SaveState =
  { kind: "saved"; at: Date } | { kind: "pending" } | { kind: "saving" } | { kind: "error"; message: string };

const SAVE_DELAY_MS = 700;

export function BoardPage({ id }: { id: string }) {
  const { store, loading, user } = useSession();
  const { admin } = useBeta();
  const [doc, setDoc] = useState<BoardDoc | null | undefined>(undefined);
  const [mode, setMode] = useState<"edit" | "play">("edit");
  const [save, setSave] = useState<SaveState>({ kind: "saved", at: new Date() });
  const [progress, setProgress] = useState<number | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [paper, setPaper] = useState(false);
  const boardRight = useEntitlement("board");
  // What the plan allows (docs/PIANO_VENDITA.md V4): with selling off, everything as before.
  const features = useBoardFeatures();
  const [hd4k, setHd4k] = useState(false);
  const [message, setMessage] = useState("");
  const [presenting, setPresenting] = useState(false);
  // What the video adds to the board (STATO block B): cards before it, numbered banner per phase.
  const [cards, setCards] = useState({ intro: false, lineupA: false, lineupB: false, banner: false });
  const editor = useRef<BoardEditorElement | null>(null);
  const pending = useRef<BoardDoc | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const abort = useRef<AbortController | null>(null);
  const storeRef = useRef(store);
  storeRef.current = store;

  useEffect(() => {
    if (!loading) store.getBoard(id).then(setDoc, () => setDoc(null));
  }, [id, store, loading]);

  // Player photos: off until Stefano decides (VITE_BOARD_PHOTOS, docs/STATO.md); then the editor shows «Foto».
  const hasEditor = doc != null;
  useEffect(() => {
    if (editor.current) editor.current.photos = editorPhotos(user != null);
  }, [user, hasEditor, mode]);

  /** Writes the latest edit, if any (debounced autosave, and on leaving). */
  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    setSave({ kind: "saving" });
    try {
      await storeRef.current.saveBoard(next);
      setSave(pending.current ? { kind: "pending" } : { kind: "saved", at: new Date() });
    } catch (e) {
      pending.current ??= next;
      setSave({ kind: "error", message: (e as Error).message });
    }
  }, []);

  const onChange = useCallback(
    (next: BoardDoc) => {
      setDoc(next);
      pending.current = next;
      setSave({ kind: "pending" });
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, SAVE_DELAY_MS);
    },
    [flush],
  );

  useEffect(() => {
    const hide = () => document.visibilityState === "hidden" && void flush();
    document.addEventListener("visibilitychange", hide);
    addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      removeEventListener("pagehide", flush);
      void flush();
    };
  }, [flush]);

  const photoOptions = () => {
    const photos = editor.current?.photoLookup;
    return photos?.size ? { photos } : {};
  };

  if (doc === undefined) return <p className="muted pad">{it.loading}</p>;
  if (doc === null)
    return (
      <div className="pad stack">
        <p>{it.notFound}</p>
        <button onClick={goHome}>{it.back}</button>
      </div>
    );

  const phase = editor.current?.controller.phase ?? 0;

  const video = async () => {
    abort.current = new AbortController();
    setProgress(0);
    setMessage("");
    try {
      // Loaded on request (the muxers stay out of the app's first download and of the offline cache, C6); it runs in
      // a worker, so the page stays responsive, and on the page where the browser cannot.
      const { exportVideoInWorker } = await import("@trama/board-export/video-worker");
      const r = await exportVideoInWorker(doc, {
        signal: abort.current.signal,
        onProgress: setProgress,
        watermark: features.videoWatermark ? exportStrings.watermark : null,
        resolution: hd4k && features.maxHeight >= 2160 ? 2160 : 1080,
        ...photoOptions(),
        // The banner already carries the title.
        title: !cards.banner,
        intro: cards.intro,
        lineups: [...(cards.lineupA ? ["A" as const] : []), ...(cards.lineupB ? ["B" as const] : [])],
        banner: cards.banner,
      });
      download(r.blob, fileName(doc, r.extension));
      track("board.exported", { format: r.extension === "mp4" ? "mp4" : "webm" });
    } catch (e) {
      setMessage(
        e instanceof DOMException && e.name === "AbortError" ? exportStrings.errors.aborted : (e as Error).message,
      );
    } finally {
      setProgress(null);
    }
  };

  return (
    <div className="board-page">
      <header className="bar">
        <button
          className="ghost"
          onClick={async () => {
            await flush();
            goHome();
          }}
        >
          ← {it.back}
        </button>
        <input
          className="title"
          aria-label={it.title}
          value={doc.title}
          onChange={(e) => editor.current?.controller.setTitle(e.target.value)}
          disabled={mode !== "edit"}
        />
        <SaveIndicator state={save} />
        <Segmented
          label={it.boardMode}
          value={mode}
          onChange={setMode}
          options={[
            { value: "edit", label: it.edit },
            { value: "play", label: it.preview },
          ]}
        />
        {/* Neutral: the one amber action of the page is «Riproduci» on the pitch (decision of Stefano, 27/11). */}
        <Button
          onClick={() => (features.presentation ? setPresenting(true) : (location.hash = "#/piani"))}
          {...(features.presentation ? {} : { title: it.billing.proOnly(it.present) })}
        >
          {it.present}
        </Button>
        <ShareBoard store={store} boardId={doc.id} flush={flush} />
        {/* The site's public library: the admin only, on boards kept in the account (S7). */}
        {admin && supabase && store.kind === "cloud" && (
          <PublishLibrary db={supabase} boardId={doc.id} title={doc.title} flush={flush} />
        )}
        <details className="export" name="board-menu">
          <summary>{it.export}</summary>
          <div className="menu">
            <button onClick={video} disabled={progress !== null}>
              {it.exportVideo}
            </button>
            <button
              onClick={async () => {
                download(
                  await exportPng(doc, phase, { title: !cards.banner, banner: cards.banner, ...photoOptions() }),
                  fileName(doc, "png", phase),
                );
                track("board.exported", { format: "png" });
              }}
            >
              {it.exportPng}
            </button>
            {features.svg ? (
              <button
                onClick={() => {
                  download(exportSvg(doc, phase), fileName(doc, "svg", phase));
                  track("board.exported", { format: "svg" });
                }}
              >
                {it.exportSvg}
              </button>
            ) : (
              <a href="#/piani">{it.billing.proOnly(it.exportSvg)}</a>
            )}
            {(["page", "strip"] as const).map((layout) => (
              <button
                key={layout}
                disabled={pdfBusy}
                onClick={async () => {
                  setPdfBusy(true);
                  setMessage("");
                  try {
                    const { boardPdf } = await import("./boardPdf");
                    const blob = await boardPdf(doc, {
                      layout,
                      paper,
                      watermark: !boardRight.active || boardRight.tier === "free",
                    });
                    download(blob, fileName(doc, "pdf"));
                    track("board.exported", { format: "pdf" });
                  } catch (e) {
                    setMessage((e as Error).message);
                  } finally {
                    setPdfBusy(false);
                  }
                }}
              >
                {pdfBusy ? it.pdfPreparing : layout === "page" ? it.exportPdfPage : it.exportPdfStrip}
              </button>
            ))}
            <label className="row">
              <input type="checkbox" checked={paper} onChange={(e) => setPaper(e.target.checked)} />
              {it.pdfPaper}
            </label>
            <button onClick={() => download(exportJson(doc), fileName(doc, "json"))}>{it.exportJson}</button>
            {features.maxHeight >= 2160 ? (
              <label className="row">
                <input type="checkbox" checked={hd4k} onChange={(e) => setHd4k(e.target.checked)} />
                {it.billing.video4k}
              </label>
            ) : (
              features.upsell && <a href="#/piani">{it.billing.proOnly(it.billing.video4k)}</a>
            )}
            <fieldset className="cards">
              <legend>{it.videoCards}</legend>
              {(
                [
                  ["intro", it.introCard],
                  ["lineupA", it.lineupCard(teamName(doc, "A") || it.teamA)],
                  ["lineupB", it.lineupCard(teamName(doc, "B") || it.teamB)],
                  ["banner", it.bannerCard],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="row">
                  <input
                    type="checkbox"
                    checked={cards[key]}
                    onChange={(e) => setCards({ ...cards, [key]: e.target.checked })}
                  />
                  {label}
                </label>
              ))}
            </fieldset>
            <ClubTheme doc={doc} onChange={(brand) => editor.current?.controller.setSettings({ brand })} />
          </div>
        </details>
      </header>
      {progress !== null && (
        <div className="progress" role="status">
          <span>{it.exporting}</span>
          <progress value={progress} max={1} />
          <button onClick={() => abort.current?.abort()}>{it.cancel}</button>
        </div>
      )}
      {message && (
        <p className="error pad" role="alert">
          {message}
        </p>
      )}
      <div className="workspace" hidden={mode !== "edit"}>
        <EditorHost ref={editor} doc={doc} onChange={onChange} hideTitle />
      </div>
      {mode === "play" && (
        <div className="pad">
          <PlayerHost doc={doc} />
        </div>
      )}
      {presenting && <Presentation doc={doc} onClose={() => setPresenting(false)} />}
    </div>
  );
}
