/**
 * Club theme of the exports (§4.4 `BoardSettings.brand`): crest, colour, crest in the corner.
 * Choosing a crest also takes its strongest colour. The crest is stored inside the board as a small PNG (≤ 256 px), so the document stays light.
 */
import type { BoardDoc, BoardSettings } from "@trama/board-core";
import { dominantColor, lookFrom } from "@trama/board-export";
import { useState } from "react";
import { it } from "../../it";

type Brand = NonNullable<BoardSettings["brand"]>;

/** Longest side of the stored crest, in px. */
const LOGO_SIZE = 256;

/** The image as a PNG data URL of at most LOGO_SIZE px, with its strongest colour. */
export async function shrinkCrest(file: File): Promise<{ url: string; color: string | null }> {
  // An <img> also reads SVG, which createImageBitmap refuses in Chromium.
  const bitmap = new Image();
  const src = URL.createObjectURL(file);
  try {
    bitmap.src = src;
    await bitmap.decode();
  } finally {
    URL.revokeObjectURL(src);
  }
  if (!bitmap.naturalWidth || !bitmap.naturalHeight) throw new Error("empty image");
  const k = Math.min(1, LOGO_SIZE / Math.max(bitmap.naturalWidth, bitmap.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.naturalWidth * k));
  canvas.height = Math.max(1, Math.round(bitmap.naturalHeight * k));
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const color = dominantColor(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
  return { url: canvas.toDataURL("image/png"), color };
}

/** A change to the brand: `undefined` removes that field. */
type BrandPatch = { [K in keyof Brand]?: Brand[K] | undefined };

export function ClubTheme({ doc, onChange }: { doc: BoardDoc; onChange: (brand: Brand) => void }) {
  const brand = doc.settings.brand;
  const [error, setError] = useState("");
  const shown = lookFrom(brand?.color).accent;
  const set = (patch: BrandPatch) => {
    const merged: BrandPatch = { ...brand, ...patch };
    const next: Brand = { watermark: merged.watermark ?? false };
    if (merged.logo) next.logo = merged.logo;
    if (merged.color) next.color = merged.color;
    onChange(next);
  };

  return (
    <fieldset className="club">
      <legend>{it.clubTheme}</legend>
      <label className="row">
        {it.clubColor}
        <input
          type="color"
          aria-label={it.clubColor}
          value={shown.toLowerCase()}
          onChange={(e) => set({ color: e.target.value.toUpperCase() })}
        />
      </label>
      <div className="row">
        {brand?.logo && <img className="crest" src={brand.logo} alt={it.clubLogo} />}
        <label className="file">
          {it.clubLogoChoose}
          <input
            type="file"
            accept="image/png,image/jpeg,image/svg+xml,image/webp"
            aria-label={it.clubLogo}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              try {
                const { url, color } = await shrinkCrest(file);
                setError("");
                // A new crest brings its own colour (it can then be changed by hand).
                set(color ? { logo: url, color } : { logo: url });
              } catch {
                setError(it.clubLogoError);
              }
            }}
          />
        </label>
        {brand?.logo && (
          <button type="button" className="ghost" onClick={() => set({ logo: undefined, watermark: false })}>
            {it.clubLogoRemove}
          </button>
        )}
      </div>
      {brand?.logo && (
        <label className="row">
          <input type="checkbox" checked={brand.watermark} onChange={(e) => set({ watermark: e.target.checked })} />
          {it.clubLogoCorner}
        </label>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
