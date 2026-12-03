/** The call-up as an image (docs/SQUAD_BASE.md §4.2, F1). */
import type { Ctx2D } from "@trama/board-render";
import { describe, expect, it } from "vitest";
import { drawCallupCard, listLayout, type CallupCardInfo, type CallupPlayer } from "./callup";
import { lookFrom } from "./theme";

interface Drawn {
  text: string;
  x: number;
  y: number;
  size: number;
  width: number;
  align: string;
}

const sizeOf = (f: unknown) => Number(/([\d.]+)px/.exec(String(f))?.[1] ?? 10);
const measure = (text: string, size: number) => text.length * size * 0.55;

/** A 2D context that records every `fillText` with its size and width (0.55 em per character). */
function fakeCtx() {
  const texts: Drawn[] = [];
  const state: Record<string, unknown> = { textAlign: "left" };
  const ctx = new Proxy(state, {
    get: (t, k: string) => {
      if (k === "measureText") return (s: string) => ({ width: measure(s, sizeOf(t.font)) });
      if (k === "fillText")
        return (s: string, x: number, y: number) => {
          const size = sizeOf(t.font);
          texts.push({ text: s, x, y, size, width: measure(s, size), align: String(t.textAlign) });
        };
      if (k in t) return t[k];
      return () => undefined;
    },
    set: (t, k: string, v) => {
      t[k] = v;
      return true;
    },
  });
  return { ctx: ctx as unknown as Ctx2D, texts };
}

const box = (d: Drawn) => {
  const x0 = d.align === "right" ? d.x - d.width : d.x;
  return { x0, x1: x0 + d.width, y0: d.y - d.size * 0.72, y1: d.y + d.size * 0.18 };
};

const players = (n: number, long = false): CallupPlayer[] =>
  Array.from({ length: n }, (_, i) => ({
    number: String(i + 1),
    name: long && i % 5 === 0 ? `Giocatoreconcognomelunghissimo${i} Primonome Secondonome` : `Giocatore${i + 1} P.`,
  }));

const info = (list: CallupPlayer[]): CallupCardInfo => ({
  eyebrow: "Juniores U19 · Convocazione",
  title: "contro Squadra Ospite Con Un Nome Lungo",
  when: "Sabato 6 dicembre · ore 15:30",
  details: ["Ritrovo 14:15 · Spogliatoi del campo", "Campo comunale di Prova", "Campionato · in casa"],
  heading: `Convocati (${list.length})`,
  players: list,
  empty: "Convocati da definire",
  footer: "Creata il 03/12 alle 11:40",
});

describe("call-up card", () => {
  for (const [w, h] of [
    [1080, 1080],
    [1080, 1920],
  ] as const) {
    for (const n of [1, 18, 30]) {
      it(`${w}×${h}, ${n} names (some very long): every text inside the frame, none over another`, () => {
        const { ctx, texts } = fakeCtx();
        drawCallupCard(ctx, info(players(n, true)), w, h, lookFrom("#1B3F86"));
        expect(texts.filter((t) => /Giocator/.test(t.text))).toHaveLength(n);
        const boxes = texts.map(box);
        for (const [i, b] of boxes.entries()) {
          expect(b.x0, texts[i]!.text).toBeGreaterThanOrEqual(0);
          expect(b.x1, texts[i]!.text).toBeLessThanOrEqual(w);
          expect(b.y0, texts[i]!.text).toBeGreaterThanOrEqual(0);
          expect(b.y1, texts[i]!.text).toBeLessThanOrEqual(h);
        }
        for (let i = 0; i < boxes.length; i++)
          for (let j = i + 1; j < boxes.length; j++) {
            const [a, b] = [boxes[i]!, boxes[j]!];
            const overlap = a.x0 < b.x1 - 0.5 && b.x0 < a.x1 - 0.5 && a.y0 < b.y1 - 0.5 && b.y0 < a.y1 - 0.5;
            expect(overlap, `«${texts[i]!.text}» / «${texts[j]!.text}»`).toBe(false);
          }
      });
    }
  }

  it("says the list is still to be decided when nobody is called up", () => {
    const { ctx, texts } = fakeCtx();
    drawCallupCard(ctx, info([]), 1080, 1080, lookFrom(undefined));
    expect(texts.some((t) => t.text === "Convocati da definire")).toBe(true);
  });

  it("leaves out empty detail lines and a missing kick-off", () => {
    const { ctx, texts } = fakeCtx();
    drawCallupCard(
      ctx,
      { ...info(players(3)), when: "", details: ["", "Campo", " "] },
      1080,
      1920,
      lookFrom(undefined),
    );
    expect(texts.filter((t) => t.text === "Campo")).toHaveLength(1);
    expect(texts.some((t) => t.text === "")).toBe(false);
  });
});

describe("listLayout", () => {
  const area = { w: 936, h: 560 };
  it("one column for a short list, more columns for a long one (two over 25 names)", () => {
    expect(listLayout(players(8), area, measure, 1).cols).toBe(1);
    expect(listLayout(players(26), area, measure, 1).cols).toBeGreaterThanOrEqual(2);
  });

  it("rows fit the box", () => {
    for (const n of [5, 18, 30, 40]) {
      const L = listLayout(players(n), area, measure, 1);
      expect(L.rows * L.lineH).toBeLessThanOrEqual(area.h + 1e-6);
      expect(L.cols * L.rows).toBeGreaterThanOrEqual(n);
    }
  });
});
