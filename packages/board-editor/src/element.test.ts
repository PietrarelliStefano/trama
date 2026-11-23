// @vitest-environment happy-dom
import { boardWithFormations, createBoard, type BoardDoc } from "@trama/board-core";
import { beforeAll, describe, expect, it } from "vitest";
import { defineBoardEditor, phaseWidth } from "./element";

beforeAll(() => defineBoardEditor());

function mount(doc: BoardDoc = boardWithFormations("4-3-3", "4-4-2")) {
  const el = document.createElement("trama-board-editor");
  document.body.append(el);
  el.doc = doc;
  const changes: BoardDoc[] = [];
  el.addEventListener("change", (e) => changes.push((e as CustomEvent<{ doc: BoardDoc }>).detail.doc));
  const root = el.shadowRoot!;
  return {
    el,
    changes,
    $: (sel: string) => root.querySelector<HTMLElement>(sel),
    $$: (sel: string) => [...root.querySelectorAll<HTMLElement>(sel)],
  };
}

const key = (el: HTMLElement, k: string, init: KeyboardEventInit = {}) =>
  el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, composed: true, ...init }));

describe("<trama-board-editor>", () => {
  it("registers once and builds tools, pitch, inspector and phase strip", () => {
    defineBoardEditor();
    const { $, $$ } = mount();
    expect(customElements.get("trama-board-editor")).toBeDefined();
    expect($$(".tool").length).toBeGreaterThanOrEqual(26);
    expect($("canvas")).not.toBeNull();
    expect($$(".thumb")).toHaveLength(1);
    expect($(".inspector h3")?.textContent).toBe("Fase 0");
  });

  it("draws each phase of the strip as wide as it lasts (plan 2.0, T10)", () => {
    const { el, $$ } = mount();
    key(el, "n");
    const d = el.doc.phases[1]!.duration;
    expect($$(".thumb").map((b) => b.style.width)).toEqual([`${phaseWidth(null)}px`, `${phaseWidth(d)}px`]);
    expect(phaseWidth(1)).toBeLessThan(phaseWidth(4));
    expect(phaseWidth(0.1)).toBe(96);
    expect(phaseWidth(60)).toBe(240);
  });

  it("selects a tool from the toolbar and marks it pressed", () => {
    const { el, $ } = mount();
    $('[data-tool="cone"]')!.click();
    expect(el.controller.toolId).toBe("cone");
    expect($('[data-tool="cone"]')!.getAttribute("aria-pressed")).toBe("true");
  });

  it("emits change after each action, and undo works from the keyboard", () => {
    const { el, changes, $$ } = mount();
    key(el, "n");
    expect(changes).toHaveLength(1);
    expect(changes[0]!.phases).toHaveLength(2);
    expect($$(".thumb")).toHaveLength(2);
    key(el, "z", { ctrlKey: true });
    expect(el.doc.phases).toHaveLength(1);
    expect(changes).toHaveLength(2);
  });

  it("does not run shortcuts while typing in the inspector", () => {
    const { el, $ } = mount();
    const input = $(".inspector input[type=text]") as HTMLInputElement;
    expect(input).not.toBeNull();
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "n", bubbles: true, composed: true }));
    expect(el.doc.phases).toHaveLength(1);
  });

  it("edits the phase from the inspector and the strip", () => {
    const { el, $, $$ } = mount(createBoard());
    ($(".strip-actions .icon") as HTMLButtonElement).click(); // + phase
    expect(el.controller.phase).toBe(1);
    const duration = $(".inspector input[type=number]") as HTMLInputElement;
    duration.value = "3.5";
    duration.dispatchEvent(new Event("change"));
    expect(el.doc.phases[1]!.duration).toBe(3.5);
    $$(".thumb")[0]!.click();
    expect(el.controller.phase).toBe(0);
  });

  it("shows the entity panel for a selected player and edits its label", () => {
    const { el, $ } = mount();
    el.controller.select({ entities: ["a9"] });
    expect($(".inspector h3")?.textContent).toBe("Giocatore 9");
    const label = $(".inspector input[type=text]") as HTMLInputElement;
    label.value = "CF";
    label.dispatchEvent(new Event("change"));
    expect(el.doc.entities.find((e) => e.id === "a9")?.label).toBe("CF");
  });

  it("loading another board resets history", () => {
    const { el } = mount();
    key(el, "n");
    el.doc = createBoard();
    expect(el.controller.history.canUndo).toBe(false);
    expect(el.doc.entities).toEqual([]);
  });
});

describe("<trama-board-editor> layout of §16.1", () => {
  it("opens a group of tools in a flyout and closes it when a tool is chosen", () => {
    const { el, $, $$ } = mount();
    const arrows = $('.launcher[data-group="arrows"]')!;
    arrows.click();
    expect($(".flyout")!.hidden).toBe(false);
    expect($$(".flyout .tool").length).toBeGreaterThan(3);
    ($('.flyout [data-tool="press"]') as HTMLButtonElement).click();
    expect(el.controller.toolId).toBe("press");
    expect($(".flyout")!.hidden).toBe(true);
    expect(arrows.getAttribute("aria-pressed")).toBe("true");
  });

  it("applies a formation from the formations flyout", () => {
    const { el, $, $$ } = mount(createBoard());
    $('.launcher[data-group="formations"]')!.click();
    const buttons = $$(".flyout.formations button");
    expect(buttons.length).toBeGreaterThanOrEqual(20);
    buttons[0]!.click();
    expect(el.doc.entities.length).toBeGreaterThanOrEqual(11);
  });

  it("cycles the playback speed and edits the title in its pill", () => {
    const { el, $ } = mount();
    const speed = $(".speed")!;
    expect(speed.textContent).toBe("1,00×");
    speed.click();
    expect($(".speed")!.textContent).toBe("1,50×");
    const title = $(".title input") as HTMLInputElement;
    title.value = "Pressione alta";
    title.dispatchEvent(new Event("change"));
    expect(el.doc.title).toBe("Pressione alta");
  });

  it("shows labels, size, colours and effects for a player, and «Collega» for several", () => {
    const { el, $$ } = mount();
    el.controller.select({ entities: ["a9"] });
    const top = $$(".inspector input[type=text]")[1] as HTMLInputElement;
    top.value = "Punta";
    top.dispatchEvent(new Event("change"));
    expect(el.doc.entities.find((e) => e.id === "a9")?.labelTop).toBe("Punta");
    ($$(".inspector .swatch")[0] as HTMLButtonElement).click();
    expect(el.doc.entities.find((e) => e.id === "a9")?.color).toBe("#E4572E");
    el.controller.select({ entities: ["a2", "a3", "a4", "a5"] });
    const open = $$(".inspector .seg").find((b) => b.textContent === "Linea aperta")!;
    open.click();
    expect(el.doc.phases[0]!.annotations.some((a) => a.type === "connect")).toBe(true);
  });

  it("hides and shows the panel", () => {
    const { $ } = mount();
    ($('[data-act="panel"]') as HTMLButtonElement).click();
    expect($(".inspector")!.hidden).toBe(true);
    ($('[data-act="panel"]') as HTMLButtonElement).click();
    expect($(".inspector")!.hidden).toBe(false);
  });
});
