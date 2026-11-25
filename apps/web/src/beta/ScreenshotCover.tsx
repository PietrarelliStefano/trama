/**
 * The screenshot of a report (docs/BETA_ADMIN.md §8, decision 2): the tester picks the picture taken as usual,
 * covers names and players' data by dragging boxes over it, and only what the preview shows is sent (a JPEG drawn
 * from the canvas, at most 1600 px wide, without the original file's metadata).
 */
import { ui } from "@trama/tokens";
import { Button } from "@trama/ui";
import { useEffect, useRef, useState } from "react";
import { FilePick } from "../FilePick";
import { it } from "../it";

const t = it.beta;
const MAX_W = 1600;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The boxes always cover in the darkest colour of the suite. */
const COVER = ui.dark.bg;

function draw(canvas: HTMLCanvasElement, img: CanvasImageSource, boxes: readonly Box[]): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  ctx.fillStyle = COVER;
  for (const b of boxes) ctx.fillRect(Math.min(b.x, b.x + b.w), Math.min(b.y, b.y + b.h), Math.abs(b.w), Math.abs(b.h));
}

export function ScreenshotCover({ onChange }: { onChange: (jpeg: Blob | null) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [error, setError] = useState("");
  const drag = useRef<Box | null>(null);

  // Draw and hand out the covered picture whenever it changes.
  useEffect(() => {
    const c = canvas.current;
    if (!c || !img) return;
    draw(c, img, drag.current ? [...boxes, drag.current] : boxes);
    if (drag.current) return;
    c.toBlob((b) => onChange(b), "image/jpeg", 0.85);
  }, [img, boxes, onChange]);

  const pick = (file: File) => {
    setError("");
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const c = canvas.current;
      const scale = Math.min(1, MAX_W / image.naturalWidth);
      if (c) {
        c.width = Math.round(image.naturalWidth * scale);
        c.height = Math.round(image.naturalHeight * scale);
      }
      setBoxes([]);
      setImg(image);
      URL.revokeObjectURL(url);
    };
    image.onerror = () => {
      setError(t.screenshotUnreadable);
      URL.revokeObjectURL(url);
    };
    image.src = url;
  };

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = e.currentTarget;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height };
  };

  return (
    <div className="stack">
      <FilePick label={t.screenshot} accept="image/*" onFile={pick} />
      {img && (
        <Button
          size="sm"
          onClick={() => {
            setImg(null);
            setBoxes([]);
            onChange(null);
          }}
        >
          {t.screenshotRemove}
        </Button>
      )}
      {!img && <p className="muted">{t.screenshotHint}</p>}
      {error && <p role="alert">{error}</p>}
      <canvas
        ref={canvas}
        hidden={!img}
        role="img"
        aria-label={t.screenshotLabel}
        style={{ width: "100%", height: "auto", touchAction: "none", cursor: "crosshair" }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const p = point(e);
          drag.current = { x: p.x, y: p.y, w: 0, h: 0 };
        }}
        onPointerMove={(e) => {
          if (!drag.current || !img || !canvas.current) return;
          const p = point(e);
          drag.current = { ...drag.current, w: p.x - drag.current.x, h: p.y - drag.current.y };
          draw(canvas.current, img, [...boxes, drag.current]);
        }}
        onPointerUp={() => {
          const b = drag.current;
          drag.current = null;
          if (b && Math.abs(b.w) > 4 && Math.abs(b.h) > 4) setBoxes((list) => [...list, b]);
          else if (img && canvas.current) draw(canvas.current, img, boxes);
        }}
      />
      {img && (
        <>
          <p className="muted">{t.screenshotCover}</p>
          <Button size="sm" disabled={!boxes.length} onClick={() => setBoxes((list) => list.slice(0, -1))}>
            {t.screenshotUndo}
          </Button>
        </>
      )}
    </div>
  );
}
