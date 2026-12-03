/** Cards, banner and club theme of the export (STATO block B). */
import { applyFormation, boardWithFormations, createBoard, formationPositions, sceneAt } from "@trama/board-core";
import { contrast, luminance, type Ctx2D } from "@trama/board-render";
import { card, field, ui } from "@trama/tokens";
import { describe, expect, it } from "vitest";
import {
  drawBanner,
  drawLineupCard,
  drawPhaseStrip,
  drawTitleCard,
  formationOf,
  lineupOf,
  lineupPitch,
  titleCardOf,
} from "./cards";
import { drawFrame, framedFor, layoutFor, splitCaption } from "./frame";
import { frameLayout, frameSize } from "./layout";
import { darkFrom, dominantColor, lookFrom, visibleAccent } from "./theme";
import { introPlan } from "./video";

type Call = [string, ...unknown[]];

/** A 2D context that records calls and the state at each `fillText`. */
function fakeCtx() {
  const calls: Call[] = [];
  const state: Record<string, unknown> = {};
  const texts: Array<{ text: string; x: number; y: number; font: string; fill: unknown }> = [];
  const ctx = new Proxy(state, {
    get: (t, k: string) => {
      if (k === "measureText")
        return (s: string) => ({ width: s.length * Number(/([\d.]+)px/.exec(String(t.font))?.[1] ?? 10) * 0.5 });
      if (k === "fillText")
        return (s: string, x: number, y: number) =>
          texts.push({ text: s, x, y, font: String(t.font), fill: t.fillStyle });
      if (k in t) return t[k];
      return (...a: unknown[]) => calls.push([k, ...a]);
    },
    set: (t, k: string, v) => {
      t[k] = v;
      return true;
    },
  });
  return { ctx: ctx as unknown as Ctx2D, calls, texts };
}

const look = lookFrom("#1B3F86");

describe("club theme (MatchMind theme.ts)", () => {
  it("lifts a club colour too dark for the band, keeping its hue, and leaves bright ones alone", () => {
    const navy = visibleAccent("#0A1530");
    expect(luminance(navy)).toBeGreaterThanOrEqual(0.1);
    const [r, , b] = [1, 3, 5].map((i) => parseInt(navy.slice(i, i + 2), 16));
    expect(b!).toBeGreaterThan(r!);
    expect(visibleAccent("#E4572E")).toBe("#E4572E");
    expect(visibleAccent("non un colore")).toBe(ui.dark.accent);
  });

  it("uses the brand amber without a colour, the graphite barely tinted, readable text on the accent", () => {
    expect(lookFrom(undefined).accent).toBe(ui.dark.accent);
    expect(lookFrom(undefined).club).toBe(false);
    expect(lookFrom("#E4572E").club).toBe(true);
    expect(luminance(darkFrom("#E4572E"))).toBeLessThan(0.02);
    for (const c of ["#E6AD46", "#2F6FDB", "#F2C230", "#FFFFFF", "#7A0019"]) {
      const l = lookFrom(c);
      expect(contrast(l.onAccent, l.accent)).toBeGreaterThanOrEqual(3);
      expect(contrast(card.title, l.background)).toBeGreaterThanOrEqual(7);
    }
  });

  it("finds the strongest colour of a crest, ignoring greys and transparent pixels", () => {
    const px = (r: number, g: number, b: number, a = 255) => [r, g, b, a];
    const crest = [
      ...Array.from({ length: 30 }, () => px(200, 16, 46)),
      ...Array.from({ length: 50 }, () => px(240, 240, 240)),
      ...Array.from({ length: 60 }, () => px(10, 120, 250, 20)),
      ...Array.from({ length: 10 }, () => px(20, 60, 200)),
    ].flat();
    expect(dominantColor(crest)).toBe("#C8102E");
    expect(dominantColor(px(128, 128, 128))).toBeNull();
  });
});

describe("title card", () => {
  it("takes title, named teams and phases from the board", () => {
    const doc = boardWithFormations("4-3-3", "4-4-2", { title: "Uscita dal basso" });
    expect(titleCardOf(doc)).toEqual({
      eyebrow: "Lavagna tattica",
      title: "Uscita dal basso",
      subtitle: "",
      text: "Posizione di partenza",
    });
    doc.teams[0]!.name = "Leoni";
    doc.teams[1]!.name = "Aquile";
    doc.phases.push({ id: "f1", duration: 2, hold: 1, positions: {}, annotations: [] });
    expect(titleCardOf(doc)).toMatchObject({ eyebrow: "Leoni", subtitle: "Leoni contro Aquile", text: "1 fase" });
  });

  it("draws every text inside the frame in every aspect, opaque, with the club colour", () => {
    const info = {
      eyebrow: "Leoni",
      title: "Uscita dal basso contro il pressing alto a tre punte",
      subtitle: "4-3-3 contro 4-4-2",
      text: "Il portiere apre sul centrale, il mediano si abbassa tra i due e la palla esce dal lato debole.",
    };
    for (const aspect of ["16:9", "9:16", "1:1", "4:5"] as const) {
      const { width, height } = frameSize(aspect);
      const { ctx, calls, texts } = fakeCtx();
      drawTitleCard(ctx, info, width, height, look);
      expect(calls.slice(0, 2)).toEqual([["save"], ["setTransform", 1, 0, 0, 1, 0, 0]]);
      expect(calls).toContainEqual(["fillRect", 0, 0, width, height]);
      const joined = texts.map((t) => t.text).join(" ");
      expect(joined).toContain("Uscita");
      expect(joined).toContain("4-3-3 contro 4-4-2");
      for (const t of texts) {
        expect(t.x).toBeGreaterThanOrEqual(0);
        expect(t.x).toBeLessThan(width);
        expect(t.y).toBeGreaterThan(0);
        expect(t.y).toBeLessThan(height);
      }
      // The subtitle in the club colour, lifted when too dark to read on the background.
      const sub = String(texts.find((t) => t.text === "4-3-3 contro 4-4-2")!.fill);
      expect(luminance(sub)).toBeGreaterThan(luminance(look.accent));
      expect(contrast(sub, look.background)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("line-up card", () => {
  it("reads the formation from the positions, keeper first", () => {
    const pitch = { w: 105, h: 68 };
    const at = (xs: number[]) => xs.map((x, i) => ({ x, y: (i * 6) % 68 }));
    expect(formationOf(at([5, 20, 20, 20, 20, 35, 35, 35, 50, 50, 50]), pitch)).toBe("4-3-3");
    expect(formationOf(at([5, 18, 19, 18, 30, 31, 30, 29, 45, 46, 40]), pitch)).toBe("3-4-1-2");
    expect(formationOf(at([5, 20, 30]), pitch)).toBe("");
    // BoardMind's own formations are recognised even with a deeper midfielder.
    for (const key of ["4-3-3", "4-2-3-1", "3-5-2", "4-4-2"] as const)
      expect(formationOf(formationPositions(key, "A", pitch), pitch)).toBe(key);
  });

  it("gives each team as it sees itself: from its goal to the other, its left on the left", () => {
    let doc = boardWithFormations("4-3-3", "4-4-2");
    expect(lineupOf(doc, "A").formation).toBe("4-3-3");
    expect(lineupOf(doc, "B").formation).toBe("4-4-2");
    for (const team of ["A", "B"] as const) {
      const l = lineupOf(doc, team);
      expect(l.starters).toHaveLength(11);
      expect(l.label).toBe("Formazione");
      // Keeper at the back, centred; everybody on the card's pitch.
      const keeper = l.starters[0]!;
      expect(keeper.x).toBeCloseTo(0.07, 6);
      expect(keeper.y).toBeCloseTo(0.48, 1);
      for (const s of l.starters) {
        expect(s.x).toBeGreaterThanOrEqual(0.07 - 1e-9);
        expect(s.x).toBeLessThanOrEqual(0.87 + 1e-9);
        expect(s.y).toBeGreaterThan(0);
        expect(s.y).toBeLessThan(1);
      }
    }
    doc = applyFormation(doc, "B", "4-3-3");
    // Same formation on both sides: the same card, mirrored by the side the team attacks.
    const [a, b] = [lineupOf(doc, "A"), lineupOf(doc, "B")];
    const sorted = (l: typeof a) => l.starters.map((s) => [s.x.toFixed(3), s.y.toFixed(3)].join()).sort();
    expect(sorted(b)).toEqual(sorted(a));
  });

  it("draws eleven discs with numbers and names, inside the pitch box, in every aspect", () => {
    const doc = boardWithFormations("4-3-3", "4-4-2");
    doc.entities.forEach((e, i) => {
      if (e.team === "A") e.labelBottom = `Giocatore ${i}`;
    });
    const lineup = lineupOf(doc, "A");
    for (const aspect of ["16:9", "9:16", "1:1", "4:5"] as const) {
      const { width, height } = frameSize(aspect);
      const { ctx, calls, texts } = fakeCtx();
      drawLineupCard(ctx, lineup, width, height, look);
      const p = lineupPitch(width, height);
      expect(p.upright).toBe(aspect === "9:16" || aspect === "4:5");
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x + p.w).toBeLessThanOrEqual(width);
      expect(p.y + p.h).toBeLessThanOrEqual(height);
      const discs = calls.filter((c) => c[0] === "arc" && (c[3] as number) > 20);
      // Fill and rim of each disc.
      expect(discs).toHaveLength(22);
      for (const [, x, y] of discs) {
        expect(x as number).toBeGreaterThan(p.x);
        expect(x as number).toBeLessThan(p.x + p.w);
        expect(y as number).toBeGreaterThan(p.y);
        expect(y as number).toBeLessThan(p.y + p.h);
      }
      expect(texts.map((t) => t.text)).toEqual(expect.arrayContaining(["4-3-3", "Squadra A", "1"]));
      expect(texts.filter((t) => t.text.startsWith("Giocatore")).length).toBeGreaterThanOrEqual(11);
    }
  });

  it("without a club colour the discs are team A of the Trama pitch, never the brand amber", () => {
    const lineup = lineupOf(boardWithFormations("4-3-3", "4-4-2"), "A");
    const plain = fakeCtx();
    drawLineupCard(plain.ctx, lineup, 1920, 1080, lookFrom(undefined));
    expect(plain.texts.find((t) => t.text === "1")!.fill).toBe(field.trama.teamAText);
    expect(plain.texts.find((t) => t.text === "4-3-3")!.fill).toBe(card.title);
    const club = fakeCtx();
    drawLineupCard(club.ctx, lineup, 1920, 1080, lookFrom("#E4572E"));
    expect(club.texts.find((t) => t.text === "4-3-3")!.fill).toBe("#E4572E");
  });

  it("in tall frames the team attacks upwards: the keeper is at the bottom", () => {
    const lineup = lineupOf(boardWithFormations("4-3-3", "4-4-2"), "A");
    const { ctx, calls } = fakeCtx();
    drawLineupCard(ctx, lineup, 1080, 1920, look);
    const discs = calls.filter((c) => c[0] === "arc" && (c[3] as number) > 20).map((c) => c[2] as number);
    expect(discs[0]).toBe(Math.max(...discs));
  });
});

describe("numbered banner", () => {
  it("has its band at the bottom of the frame instead of the caption band", () => {
    for (const aspect of ["16:9", "9:16", "1:1", "4:5"] as const) {
      const { width, height } = frameSize(aspect);
      const l = frameLayout(width, height, { caption: true, banner: true, title: true });
      expect(l.caption).toBeNull();
      expect(l.banner).toMatchObject({ x: 0, w: width });
      expect(l.banner!.y + l.banner!.h).toBe(height);
      expect(l.board.y + l.board.h).toBeLessThanOrEqual(l.banner!.y);
    }
    expect(frameLayout(1920, 1080, { banner: true }).banner!.h).toBe(120);
  });

  it("writes the phase number, the title and the caption, cut to fit", () => {
    const { ctx, texts } = fakeCtx();
    drawBanner(
      ctx,
      { number: 3, title: "Uscita dal basso", text: "Il mediano si abbassa ".repeat(20), team: "Leoni" },
      { x: 0, y: 960, w: 1920, h: 120 },
      look,
    );
    const t = texts.map((x) => x.text);
    expect(t).toEqual(expect.arrayContaining(["03", "USCITA DAL BASSO", "LEONI"]));
    expect(t).not.toContain(expect.stringMatching(/ s$/));
    const caption = t.find((x) => x.startsWith("Il mediano"))!;
    expect(caption.endsWith("…")).toBe(true);
    // Regia: the number on the light block of the phase box.
    expect(texts.find((x) => x.text === "03")!.fill).toBe(card.phaseInk);
  });

  it("shows the phase length on the amber bar of the phase box, cut on the right", () => {
    const { ctx, calls, texts } = fakeCtx();
    drawBanner(
      ctx,
      { number: 1, title: "Pressing", text: "", team: "Leoni", seconds: 3.5 },
      { x: 0, y: 960, w: 1920, h: 120 },
      look,
    );
    expect(texts.map((x) => x.text)).toContain("3,5 s");
    // Bars are polygons with a slanted right edge, not rectangles.
    expect(calls.filter((c) => c[0] === "closePath").length).toBeGreaterThanOrEqual(3);
  });

  it("is drawn by the export frame with the phase of the scene (older surfaces)", () => {
    const doc = boardWithFormations("4-3-3", "4-4-2", { title: "Pressing" });
    doc.pitch.surface = "stripes";
    doc.phases.push({ id: "f1", duration: 2, hold: 1, positions: {}, annotations: [], caption: "Riaggressione" });
    const layout = layoutFor(doc, 1920, 1080, { banner: true });
    expect(layout.banner).not.toBeNull();
    const { ctx, texts } = fakeCtx();
    drawFrame(ctx, doc, sceneAt(doc, 10), layout, { banner: true });
    expect(texts.map((x) => x.text)).toEqual(expect.arrayContaining(["01", "PRESSING", "Riaggressione"]));
  });
});

describe("e1 frame (BRAND e1)", () => {
  const sizes = (["16:9", "9:16", "1:1", "4:5"] as const).map((a) => frameSize(a));

  it("is used for boards on the Trama pitch, not with the stands nor on older surfaces", () => {
    const doc = boardWithFormations("4-3-3", "4-4-2");
    expect(doc.pitch.surface).toBe("trama");
    expect(framedFor(doc)).toBe(true);
    expect(framedFor(doc, { stadium: true })).toBe(false);
    expect(framedFor({ pitch: { ...doc.pitch, surface: "stripes" } })).toBe(false);
  });

  it("insets the pitch and stacks title, pitch, strip and caption inside the frame, the wordmark in the corner", () => {
    for (const { width, height } of sizes) {
      const l = frameLayout(width, height, {
        framed: true,
        title: true,
        banner: true,
        caption: true,
        boardAspect: 0.7,
      });
      const boxes = [l.title!, l.board, l.banner!, l.caption!, l.mark!];
      for (const b of boxes) {
        expect(b.x).toBeGreaterThan(0);
        expect(b.y).toBeGreaterThan(0);
        expect(b.x + b.w).toBeLessThan(width);
        expect(b.y + b.h).toBeLessThan(height);
      }
      expect(l.title!.y + l.title!.h).toBeLessThanOrEqual(l.board.y);
      expect(l.board.y + l.board.h).toBeLessThanOrEqual(l.banner!.y);
      expect(l.banner!.y + l.banner!.h).toBeLessThanOrEqual(l.caption!.y);
      // Texts align to the pitch; the wordmark ends at its right edge, beside the caption.
      expect(l.title!.x).toBe(l.board.x);
      expect(l.mark!.x + l.mark!.w).toBe(l.board.x + l.board.w);
      expect(l.caption!.x + l.caption!.w).toBeLessThan(l.mark!.x);
    }
  });

  it("puts the first line of the caption on the strip and the rest under it", () => {
    const fits = (t: string) => t.length < 30;
    expect(splitCaption("Cambio di gioco\nRegola: dopo il terzo passaggio", 4, fits)).toEqual({
      strip: "Cambio di gioco",
      rest: "Regola: dopo il terzo passaggio",
    });
    expect(splitCaption("Riaggressione", 2, fits)).toEqual({ strip: "Riaggressione", rest: "" });
    expect(splitCaption("Una frase lunga che non entra nella striscia", 2, fits)).toEqual({
      strip: "Fase 2",
      rest: "Una frase lunga che non entra nella striscia",
    });
    expect(splitCaption("", 0, fits)).toEqual({ strip: "", rest: "" });
  });

  it("draws the graphite, the eyebrow and title, the phase strip, the caption and the wordmark", () => {
    const doc = boardWithFormations("4-3-3", "4-4-2", { title: "Uscita dal basso" });
    doc.phases.push({
      id: "f1",
      duration: 2,
      hold: 1,
      positions: {},
      annotations: [],
      caption: "Cambio di gioco\nRegola: dopo il terzo passaggio si può cambiare lato",
    });
    for (const { width, height } of sizes) {
      const layout = layoutFor(doc, width, height, { banner: true, title: true });
      expect(layout.framed).toBe(true);
      const { ctx, calls, texts } = fakeCtx();
      drawFrame(ctx, doc, sceneAt(doc, 10), layout, { banner: true, title: true });
      expect(calls[0]).toEqual(["save"]);
      expect(calls).toContainEqual(["fillRect", 0, 0, width, height]);
      const t = texts.map((x) => x.text);
      expect(t).toEqual(
        expect.arrayContaining([
          "Trama Board",
          "Uscita dal basso",
          "01",
          "Cambio di gioco",
          "Regola: dopo il terzo passaggio si può cambiare lato",
        ]),
      );
      // Archivo as typed, never uppercase; the number on the light block.
      expect(texts.find((x) => x.text === "Cambio di gioco")!.font).toContain("Archivo");
      expect(texts.find((x) => x.text === "01")!.fill).toBe(card.phaseInk);
      for (const x of texts) {
        expect(x.x).toBeGreaterThanOrEqual(0);
        expect(x.x).toBeLessThanOrEqual(width);
        expect(x.y).toBeGreaterThan(0);
        expect(x.y).toBeLessThan(height);
      }
      // The wordmark plate, in the brand amber.
      expect(calls.some((c) => c[0] === "setTransform" && c[1] !== 1)).toBe(true);
    }
  });

  it("draws the strip as long as its text, and the number alone without one", () => {
    const long = fakeCtx();
    drawPhaseStrip(long.ctx, { number: 7, text: "Pressing alto" }, { x: 10, y: 10, w: 900, h: 60 });
    expect(long.texts.map((x) => x.text)).toEqual(["07", "Pressing alto"]);
    const bar = long.calls.filter((c) => c[0] === "lineTo").map((c) => c[1] as number);
    expect(Math.max(...bar)).toBeLessThan(900);
    const alone = fakeCtx();
    drawPhaseStrip(alone.ctx, { number: 0, text: " " }, { x: 10, y: 10, w: 900, h: 60 });
    expect(alone.texts.map((x) => x.text)).toEqual(["00"]);
  });
});

describe("video with cards", () => {
  it("puts title card then line-ups before the board, with their frames", () => {
    const doc = createBoard({ title: "x" });
    expect(introPlan(doc, {})).toEqual([]);
    const plan = introPlan(doc, { intro: true, lineups: ["A", "B"] }, 30);
    expect(plan.map((c) => c.kind)).toEqual(["title", "lineup", "lineup"]);
    expect(plan.map((c) => c.frames)).toEqual([75, 150, 150]);
    expect(plan[0]).toMatchObject({ info: { title: "x" } });
  });
});
