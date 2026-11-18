// @vitest-environment happy-dom
import { boardWithFormations, createBoard, type BoardDoc } from "@mind/board-core";
import { beforeAll, describe, expect, it } from "vitest";
import { defineBoardEditor } from "./element";

beforeAll(() => defineBoardEditor());

function mount(doc: BoardDoc = boardWithFormations("4-3-3", "4-4-2")) {
  const el = document.createElement("mind-board-editor");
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

describe("<mind-board-editor>", () => {
  it("registers once and builds tools, pitch, inspector and phase strip", () => {
    defineBoardEditor();
    const { $, $$ } = mount();
    expect(customElements.get("mind-board-editor")).toBeDefined();
    expect($$(".tool").length).toBeGreaterThanOrEqual(26);
    expect($("canvas")).not.toBeNull();
    expect($$(".thumb")).toHaveLength(1);
    expect($(".inspector h3")?.textContent).toBe("Fase 0");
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
