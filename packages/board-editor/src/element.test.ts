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

  it("puts a template of space on the board from the same flyout (§7.3), undone in one step", () => {
    const { el, $, $$ } = mount();
    el.controller.addPhase();
    $('.launcher[data-group="formations"]')!.click();
    const spaces = $$(".flyout .space-grid button");
    expect(spaces.length).toBeGreaterThanOrEqual(6);
    expect(spaces.every((b) => b.querySelector("svg"))).toBe(true);
    $('.flyout [data-space="possession"]')!.click();
    expect($(".flyout")!.hidden).toBe(true);
    expect([el.doc.pitch.w, el.doc.pitch.h]).toEqual([30, 25]);
    expect(el.doc.phases).toHaveLength(1);
    expect(el.controller.phase).toBe(0);
    expect(el.doc.entities.filter((e) => e.team === "N")).toHaveLength(3);
    el.controller.undo();
    expect(el.doc.pitch.w).toBe(105);
    expect(el.doc.phases).toHaveLength(2);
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

describe("<trama-board-editor> reordering phases by dragging (§16.1)", () => {
  /** Three phases with different captions, tiles 100 px wide with a 6 px gap. */
  function threePhases() {
    const m = mount(createBoard());
    const c = m.el.controller;
    c.addPhase();
    c.setPhaseProps({ caption: "uno" });
    c.addPhase();
    c.setPhaseProps({ caption: "due" });
    c.setPhase(0);
    m.$$(".thumb").forEach((t, k) => {
      t.getBoundingClientRect = () => ({ left: k * 106, width: 100, top: 0, height: 60 }) as DOMRect;
      t.setPointerCapture = () => {};
    });
    return m;
  }
  const pointer = (t: HTMLElement, type: string, x: number, init: PointerEventInit = {}) =>
    t.dispatchEvent(
      new PointerEvent(type, { clientX: x, clientY: 30, pointerId: 1, bubbles: true, pointerType: "mouse", ...init }),
    );
  const captions = (doc: BoardDoc) => doc.phases.map((p) => p.caption);

  it("moves a phase to the gap where the mouse is released", () => {
    const { el, $$ } = threePhases();
    const first = $$(".thumb")[0]!;
    pointer(first, "pointerdown", 50);
    pointer(first, "pointermove", 200);
    expect(first.classList.contains("dragging")).toBe(true);
    pointer(first, "pointermove", 300);
    expect($$(".thumb")[2]!.classList.contains("drop-after")).toBe(true);
    pointer(first, "pointerup", 300);
    first.click(); // the click after the drag does not select anything
    expect(captions(el.doc)).toEqual(["uno", "due", undefined]);
    expect(el.controller.phase).toBe(2);
    expect($$(".dragging, .drop-before, .drop-after")).toHaveLength(0);
    // One undo puts the order back.
    el.controller.undo();
    expect(captions(el.doc)).toEqual([undefined, "uno", "due"]);
  });

  it("a click without moving still selects the phase", () => {
    const { el, $$ } = threePhases();
    const second = $$(".thumb")[1]!;
    pointer(second, "pointerdown", 150);
    pointer(second, "pointerup", 151);
    second.click();
    expect(el.controller.phase).toBe(1);
    expect(captions(el.doc)).toEqual([undefined, "uno", "due"]);
  });

  it("Escape cancels the drag", () => {
    const { el, $$ } = threePhases();
    const last = $$(".thumb")[2]!;
    pointer(last, "pointerdown", 250);
    pointer(last, "pointermove", 10);
    expect($$(".thumb")[0]!.classList.contains("drop-before")).toBe(true);
    key(el, "Escape");
    pointer(last, "pointerup", 10);
    expect(captions(el.doc)).toEqual([undefined, "uno", "due"]);
  });

  it("with a finger a swipe scrolls, a hold and then a drag reorders", async () => {
    const { el, $$ } = threePhases();
    const touch = { pointerType: "touch" };
    const last = $$(".thumb")[2]!;
    pointer(last, "pointerdown", 250, touch);
    pointer(last, "pointermove", 10, touch);
    pointer(last, "pointerup", 10, touch);
    expect(captions(el.doc)).toEqual([undefined, "uno", "due"]);

    pointer(last, "pointerdown", 250, touch);
    await new Promise((r) => setTimeout(r, 350));
    expect(last.classList.contains("dragging")).toBe(true);
    pointer(last, "pointermove", 10, touch);
    pointer(last, "pointerup", 10, touch);
    expect(captions(el.doc)).toEqual(["due", undefined, "uno"]);
  });
});

describe("<trama-board-editor> player photos (§4.1, §16.1)", () => {
  const flush = () => new Promise((r) => setTimeout(r, 0));
  const fakeHost = () => {
    const loaded: string[] = [];
    return {
      loaded,
      host: {
        add: async () => "ph-1",
        load: async (asset: string) => (loaded.push(asset), { width: 100, height: 100, href: `blob:test/${asset}` }),
      },
    };
  };

  it("has no photo section without a photo store", () => {
    const { el, $$ } = mount();
    el.controller.select({ entities: ["a9"] });
    expect($$(".inspector h4").map((x) => x.textContent)).not.toContain("Foto");
  });

  it("adds a photo, shows it in the strip, adjusts the crop and removes it", async () => {
    const { el, $, $$ } = mount();
    const { host, loaded } = fakeHost();
    el.photos = host;
    el.controller.select({ entities: ["a9"] });
    const section = () => $$(".inspector .section").find((s) => s.querySelector("h4")?.textContent === "Foto")!;
    expect(section()).toBeDefined();
    const input = section().querySelector<HTMLInputElement>("input[type=file]")!;
    Object.defineProperty(input, "files", { value: [new Blob(["x"], { type: "image/jpeg" })] });
    input.dispatchEvent(new Event("change"));
    await flush();
    await flush();
    const a9 = () => el.doc.entities.find((e) => e.id === "a9")!;
    expect(a9().photo).toEqual({ asset: "ph-1", crop: { x: 0.5, y: 0.5, scale: 1 } });
    expect(loaded).toEqual(["ph-1"]);
    expect($(".thumb .img")!.innerHTML).toContain("blob:test/ph-1");
    expect(el.photoLookup.get("ph-1")).toBeDefined();

    const zoom = section().querySelector<HTMLInputElement>("input[type=number]")!;
    zoom.value = "2";
    zoom.dispatchEvent(new Event("change"));
    expect(a9().photo!.crop.scale).toBe(2);

    const remove = [...section().querySelectorAll("button")].find((b) => b.textContent === "Togli")!;
    remove.click();
    expect(a9().photo).toBeUndefined();
    el.controller.undo();
    expect(a9().photo?.asset).toBe("ph-1");
  });

  it("shows the store's error and keeps the board as it was", async () => {
    const { el, $$ } = mount();
    el.photos = { add: async () => Promise.reject(new Error("Foto troppo pesante")), load: async () => null };
    el.controller.select({ entities: ["a9"] });
    const input = $$(".inspector input[type=file]")[0] as HTMLInputElement;
    Object.defineProperty(input, "files", { value: [new Blob(["x"])] });
    input.dispatchEvent(new Event("change"));
    await flush();
    await flush();
    expect($$(".inspector .hint.error")[0]?.textContent).toBe("Foto troppo pesante");
    expect(el.doc.entities.find((e) => e.id === "a9")!.photo).toBeUndefined();
  });
});
