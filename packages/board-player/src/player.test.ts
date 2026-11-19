// @vitest-environment happy-dom
import { boardWithFormations, totalDuration, type BoardDoc } from "@mind/board-core";
import { beforeAll, describe, expect, it } from "vitest";
import { defineBoardPlayer } from "./player";

beforeAll(() => defineBoardPlayer());

function board(): BoardDoc {
  const doc = boardWithFormations("4-3-3", "4-4-2", { title: "Prova" });
  doc.phases.push({
    id: "f2",
    duration: 2,
    hold: 0.5,
    positions: { a9: { x: 70, y: 30 } },
    annotations: [],
    caption: "Attacco",
  });
  return doc;
}

function mount(attrs: Record<string, string> = {}) {
  const el = document.createElement("mind-board-player");
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  document.body.append(el);
  const root = el.shadowRoot!;
  return {
    el,
    $: (s: string) => root.querySelector<HTMLElement>(s),
    $$: (s: string) => [...root.querySelectorAll<HTMLElement>(s)],
  };
}

describe("<mind-board-player>", () => {
  it("shows the controls, the timeline and one button per phase", () => {
    const { el, $, $$ } = mount();
    el.doc = board();
    expect($(".play")?.textContent).toBe("Riproduci");
    expect(($("input") as HTMLInputElement).max).toBe(String(totalDuration(el.doc!)));
    expect($$(".phases button").map((b) => b.textContent)).toEqual(["Fase 0", "Fase 1"]);
    expect($("canvas")?.getAttribute("aria-label")).toBe("Lavagna animata: Prova");
  });

  it("jumps to a phase and seeks within the board", () => {
    const { el, $$ } = mount();
    el.doc = board();
    $$(".phases button")[1]!.click();
    expect(el.currentTime).toBeCloseTo(el.doc!.phases[0]!.hold);
    expect($$(".phases button")[1]!.getAttribute("aria-current")).toBe("step");
    el.seek(999);
    expect(el.currentTime).toBe(totalDuration(el.doc!));
  });

  it("plays and pauses", () => {
    const { el, $ } = mount();
    el.doc = board();
    el.play();
    expect($(".play")?.textContent).toBe("Pausa");
    el.pause();
    expect($(".play")?.textContent).toBe("Riproduci");
  });

  it("starts by itself with autoplay and hides the controls with controls=none", () => {
    const { el, $ } = mount({ autoplay: "", controls: "none" });
    el.doc = board();
    expect($(".play")?.textContent).toBe("Pausa");
    expect($(".controls")?.hidden).toBe(true);
  });

  it("has no phase buttons for a single-phase board", () => {
    const { el, $$ } = mount();
    el.doc = boardWithFormations("4-4-2", "4-4-2");
    expect($$(".phases button")).toHaveLength(0);
  });
});
