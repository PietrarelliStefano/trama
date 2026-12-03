// @vitest-environment happy-dom
import { boardWithFormations, totalDuration, type BoardDoc } from "@trama/board-core";
import { beforeAll, describe, expect, it } from "vitest";
import { defineBoardPlayer, phaseReached, presentationStep } from "./player";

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
  const el = document.createElement("trama-board-player");
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  document.body.append(el);
  const root = el.shadowRoot!;
  return {
    el,
    $: (s: string) => root.querySelector<HTMLElement>(s),
    $$: (s: string) => [...root.querySelectorAll<HTMLElement>(s)],
  };
}

describe("<trama-board-player>", () => {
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

  it("keeps the speed in step between the inline select and the «…» menu of the large size", () => {
    const { el, $, $$ } = mount({ size: "large" });
    el.doc = board();
    expect($(".more summary")?.getAttribute("aria-label")).toBe("Altre azioni");
    const [inline, menu] = $$("select.speed") as HTMLSelectElement[];
    menu!.value = "0.5";
    menu!.dispatchEvent(new Event("change"));
    expect(inline!.value).toBe("0.5");
  });

  it("has no phase buttons for a single-phase board", () => {
    const { el, $$ } = mount();
    el.doc = boardWithFormations("4-4-2", "4-4-2");
    expect($$(".phases button")).toHaveLength(0);
  });
});

describe("presentationStep", () => {
  it("goes forward one phase at a time and back by jumps", () => {
    const doc = board();
    const h0 = doc.phases[0]!.hold;
    const reached1 = phaseReached(doc, 1);
    expect(reached1).toBeCloseTo(h0 + 2);
    // At the start: phase 0 is already reached, forward plays into phase 1.
    expect(presentationStep(doc, 0, 1)).toEqual({ to: reached1, animate: true });
    expect(presentationStep(doc, 0, -1)).toBeNull();
    // Halfway through the movement: forward finishes it, back jumps to phase 0.
    expect(presentationStep(doc, h0 + 1, 1)).toEqual({ to: reached1, animate: true });
    expect(presentationStep(doc, h0 + 1, -1)).toEqual({ to: 0, animate: false });
    // At the last phase: nowhere to go forward.
    expect(presentationStep(doc, reached1, 1)).toBeNull();
    expect(presentationStep(doc, totalDuration(doc), -1)).toEqual({ to: reached1, animate: false });
  });

  it("steps with the arrows and stops on the phase", async () => {
    const { el } = mount();
    el.doc = board();
    el.focus();
    el.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
    expect(el.currentTime).toBe(0);
    el.step(1);
    el.step(-1);
    expect(el.currentTime).toBe(0);
  });
});
