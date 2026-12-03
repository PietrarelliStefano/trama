import { boardWithFormations, createBoard, sceneAt, totalDuration } from "@trama/board-core";
import type { Ctx2D } from "@trama/board-render";
import { afterEach, describe, expect, it } from "vitest";
import { fitText, type Measure } from "./caption";
import { drawFrame, layoutFor, rotatesFor } from "./frame";
import { frameLayout, frameSize } from "./layout";
import { fileName, slug } from "./still";
import { chooseCodec, ExportUnsupportedError, videoPlan } from "./video";

/** About half an em per character. */
const measure: Measure = (text, size) => text.length * size * 0.5;

describe("frame sizes and layout", () => {
  it("gives 1080p frames for every aspect, and 4K on request", () => {
    expect(frameSize("16:9")).toEqual({ width: 1920, height: 1080 });
    expect(frameSize("9:16")).toEqual({ width: 1080, height: 1920 });
    expect(frameSize("1:1")).toEqual({ width: 1080, height: 1080 });
    expect(frameSize("4:5")).toEqual({ width: 1080, height: 1350 });
    expect(frameSize("16:9", 2160)).toEqual({ width: 3840, height: 2160 });
  });

  it("puts the title above and the caption below the board, inside the frame", () => {
    for (const aspect of ["16:9", "9:16", "1:1", "4:5"] as const) {
      const { width, height } = frameSize(aspect);
      const l = frameLayout(width, height, { caption: true, title: true });
      expect(l.title!.y + l.title!.h).toBeLessThanOrEqual(l.board.y);
      expect(l.board.y + l.board.h).toBeLessThanOrEqual(l.caption!.y + 1e-9);
      expect(l.caption!.y + l.caption!.h).toBeLessThanOrEqual(height);
      expect(l.board.w).toBe(width);
    }
  });

  it("in tall frames centres title, board and caption together", () => {
    const l = frameLayout(1080, 1920, { caption: true, title: true, boardAspect: 116.4 / 79.4 });
    expect(l.board.h).toBeCloseTo(1080 / (116.4 / 79.4));
    const top = l.title!.y;
    const bottom = 1920 - (l.caption!.y + l.caption!.h);
    expect(Math.abs(top - bottom)).toBeLessThanOrEqual(1);
  });

  it("gives the board the whole height when there is nothing else", () => {
    const l = frameLayout(1920, 1080);
    expect(l.caption).toBeNull();
    expect(l.title).toBeNull();
    expect(l.board.h).toBe(1080 - 2 * Math.round(10.8 * 2.5));
  });

  it("reserves the caption band only when some phase has a caption", () => {
    const plain = createBoard();
    expect(layoutFor(plain, 1920, 1080).caption).toBeNull();
    plain.phases[0]!.caption = "Uscita";
    expect(layoutFor(plain, 1920, 1080).caption).not.toBeNull();
    expect(layoutFor(plain, 1920, 1080, { title: true }).title).not.toBeNull();
  });
});

describe("caption fitting (§12: two lines, then smaller)", () => {
  it("keeps a short caption on one line at full size", () => {
    expect(fitText("Scarico sul mediano", 1000, 40, measure)).toEqual({ lines: ["Scarico sul mediano"], fontSize: 40 });
  });

  it("wraps to two lines before shrinking", () => {
    const r = fitText("Il centrale conduce e attira la pressione del dieci avversario", 700, 40, measure);
    expect(r.lines).toHaveLength(2);
    expect(r.fontSize).toBe(40);
  });

  it("shrinks when two lines are not enough, never below the minimum", () => {
    const text =
      "Cambio di gioco sull'esterno alle spalle della linea di centrocampo avversaria con inserimento del terzino";
    const r = fitText(text, 600, 40, measure);
    expect(r.lines.length).toBeLessThanOrEqual(2);
    expect(r.fontSize).toBeLessThan(40);
    expect(r.fontSize).toBeGreaterThanOrEqual(24 - 1e-9);
    for (const l of r.lines) expect(measure(l, r.fontSize)).toBeLessThanOrEqual(600);
  });

  it("shortens with an ellipsis as a last resort", () => {
    const r = fitText("parola ".repeat(80), 300, 40, measure);
    expect(r.lines).toHaveLength(2);
    expect(r.lines[1]!.endsWith("…")).toBe(true);
    expect(fitText("   ", 300, 40, measure).lines).toEqual([]);
  });
});

describe("video plan (criterion 5)", () => {
  it("has exact timestamps and lasts as long as the board, within one frame", () => {
    const doc = boardWithFormations("4-4-2", "4-4-2");
    doc.phases.push({ id: "f2", duration: 2.5, hold: 0.6, positions: {}, annotations: [] });
    const total = totalDuration(doc);
    for (const fps of [30, 60]) {
      const plan = videoPlan(doc, fps);
      expect(plan.duration).toBeGreaterThan(total);
      expect(plan.duration - total).toBeLessThanOrEqual(1 / fps + 1e-9);
      expect(plan.timestampOf(0)).toBe(0);
      expect(plan.timestampOf(fps)).toBe(1_000_000);
      expect(plan.timeOf(plan.frames - 1)).toBeCloseTo(total, 6);
    }
  });

  it("makes at least one frame for a board without time", () => {
    const doc = createBoard();
    doc.phases[0]!.hold = 0;
    expect(videoPlan(doc).frames).toBe(1);
  });
});

describe("file names", () => {
  it("turns titles into safe names", () => {
    expect(slug("Uscita dal basso: 4-3-3 contro 4-4-2!")).toBe("uscita-dal-basso-4-3-3-contro-4-4-2");
    expect(slug("Perché è così")).toBe("perche-e-cosi");
    expect(slug("   ")).toBe("lavagna");
    expect(fileName({ title: "Pressing alto" }, "mp4")).toBe("pressing-alto.mp4");
    expect(fileName({ title: "Pressing alto" }, "png", 2)).toBe("pressing-alto-fase-2.png");
  });
});

describe("codec choice", () => {
  const g = globalThis as { VideoEncoder?: unknown };
  afterEach(() => delete g.VideoEncoder);

  const fakeEncoder = (supported: (codec: string) => boolean) => ({
    isConfigSupported: async (c: { codec: string }) => {
      if (c.codec === "broken") throw new Error("x");
      return { supported: supported(c.codec) };
    },
  });

  it("prefers H.264 in MP4", async () => {
    g.VideoEncoder = fakeEncoder(() => true);
    expect(await chooseCodec(1920, 1080, 30)).toMatchObject({ codec: "avc", extension: "mp4", mimeType: "video/mp4" });
  });

  it("falls back to VP9 in WebM without H.264 (e.g. Chromium builds without proprietary codecs)", async () => {
    g.VideoEncoder = fakeEncoder((c) => c.startsWith("vp09"));
    expect(await chooseCodec(1920, 1080, 30)).toMatchObject({ codec: "vp9", extension: "webm" });
  });

  it("explains in Italian when nothing works", async () => {
    g.VideoEncoder = fakeEncoder(() => false);
    await expect(chooseCodec(1920, 1080, 30)).rejects.toThrow(ExportUnsupportedError);
    await expect(chooseCodec(1920, 1080, 30)).rejects.toThrow(/né H\.264 \(MP4\) né VP9 \(WebM\)/);
    delete g.VideoEncoder;
    await expect(chooseCodec(1920, 1080, 30)).rejects.toThrow(/manca WebCodecs/);
  });
});

describe("frame drawing", () => {
  function fakeCtx() {
    const calls: Array<[string, ...unknown[]]> = [];
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (_t, k: string) =>
        k === "measureText" ? (s: string) => ({ width: s.length * 10 }) : (...a: unknown[]) => calls.push([k, ...a]),
      set: () => true,
    });
    return { ctx: ctx as unknown as Ctx2D, calls };
  }

  it("draws the board in its box, the caption, the title and the watermark", () => {
    const doc = boardWithFormations("4-3-3", "4-4-2", { title: "Uscita dal basso" });
    doc.phases[0]!.caption = "Il portiere ha palla";
    const layout = layoutFor(doc, 1920, 1080, { title: true });
    const { ctx, calls } = fakeCtx();
    drawFrame(ctx, doc, sceneAt(doc, 0), layout, { title: true, watermark: "Fatto con Trama Board" });
    const texts = calls.filter((c) => c[0] === "fillText").map((c) => c[1]);
    expect(texts).toEqual(
      expect.arrayContaining(["Uscita dal basso", "Il portiere ha palla", "Fatto con Trama Board"]),
    );
    const b = layout.board;
    expect(calls).toContainEqual(["fillRect", b.x, b.y, b.w, b.h]);
  });

  it("turns the pitch upright in 9:16 (§16.3): the board takes most of the height", () => {
    const doc = boardWithFormations("4-3-3", "4-4-2");
    expect(rotatesFor(1080, 1920)).toBe(true);
    expect(rotatesFor(1920, 1080)).toBe(false);
    expect(rotatesFor(1080, 1350)).toBe(false);
    const tall = layoutFor(doc, 1080, 1920);
    const flat = layoutFor(doc, 1080, 1920, { rotate: false });
    expect(tall.board.h).toBeGreaterThan(1920 * 0.7);
    expect(flat.board.h).toBeLessThan(1920 * 0.45);
  });

  it("adds the stands only when asked, around the pitch", () => {
    const doc = boardWithFormations("4-3-3", "4-4-2");
    const plain = layoutFor(doc, 1920, 1080);
    const stands = layoutFor(doc, 1920, 1080, { stadium: true });
    const { ctx, calls } = fakeCtx();
    drawFrame(ctx, doc, sceneAt(doc, 0), stands, { stadium: true });
    expect(calls.some((c) => c[0] === "roundRect" || c[0] === "rect")).toBe(true);
    expect(stands.board.w).toBeGreaterThan(0);
    expect(plain.board.w).toBeGreaterThan(0);
  });
});
