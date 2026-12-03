// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Field } from "./base";
import { Select } from "./select";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ROLES = [
  { value: "gk", label: "Portiere" },
  { value: "def", label: "Difensore" },
  { value: "dm", label: "Mediano" },
  { value: "mid", label: "Mezzala" },
  { value: "fwd", label: "Attaccante" },
];

let root: Root;
let host: HTMLDivElement;
let changes: string[];
/** Phone or computer for the media query the select reads. */
function screen(phone: boolean) {
  window.matchMedia = ((q: string) => ({
    matches: phone && q.includes("max-width"),
    media: q,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
}

function Demo() {
  const [role, setRole] = useState("def");
  return (
    <Field label="Ruolo">
      <Select
        options={ROLES}
        placeholder="—"
        value={role}
        onChange={(e) => {
          changes.push(e.target.value);
          setRole(e.target.value);
        }}
      />
    </Field>
  );
}

beforeEach(() => {
  changes = [];
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const button = () => host.querySelector<HTMLButtonElement>("[role=combobox]")!;
const press = (key: string, opts: KeyboardEventInit = {}) =>
  act(() => {
    button().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, ...opts }));
  });
const activeLabel = () => document.getElementById(button().getAttribute("aria-activedescendant") ?? "")?.textContent;

describe("Select", () => {
  it("on a phone it is the system's select", () => {
    screen(true);
    act(() => root.render(<Demo />));
    expect(host.querySelector("select")?.value).toBe("def");
    expect(host.querySelector("[role=listbox]")).toBeNull();
  });

  it("on a computer: a combobox named by the field, the list closed, the value shown", () => {
    screen(false);
    act(() => root.render(<Demo />));
    const b = button();
    const label = host.querySelector(".tu-label")!;
    expect(b.getAttribute("aria-labelledby")).toBe(label.id);
    expect(b.getAttribute("aria-expanded")).toBe("false");
    expect(b.textContent).toBe("Difensore");
    expect(host.querySelector<HTMLElement>("[role=listbox]")!.hidden).toBe(true);
  });

  it("arrows open the list on the chosen option and move; Enter chooses, Esc closes without choosing", () => {
    screen(false);
    act(() => root.render(<Demo />));
    press("ArrowDown");
    expect(button().getAttribute("aria-expanded")).toBe("true");
    expect(activeLabel()).toBe("Difensore");
    press("ArrowDown");
    press("ArrowDown");
    expect(activeLabel()).toBe("Mezzala");
    press("Escape");
    expect(button().getAttribute("aria-expanded")).toBe("false");
    expect(changes).toEqual([]);
    press("ArrowDown");
    press("ArrowUp");
    expect(activeLabel()).toBe("Portiere");
    press("Enter");
    expect(changes).toEqual(["gk"]);
    expect(button().textContent).toBe("Portiere");
    press("End");
    expect(activeLabel()).toBe("Attaccante");
    press("Home");
    expect(activeLabel()).toBe("—");
  });

  it("letters search the labels: closed it chooses, a repeated letter cycles, open it only moves", () => {
    screen(false);
    act(() => root.render(<Demo />));
    press("m");
    expect(changes).toEqual(["dm"]);
    press("m");
    expect(changes).toEqual(["dm", "mid"]);
    press("ArrowDown");
    press("a");
    expect(activeLabel()).toBe("Attaccante");
    expect(changes).toEqual(["dm", "mid"]);
  });

  it("a click on an option chooses it and closes the list", () => {
    screen(false);
    act(() => root.render(<Demo />));
    act(() => button().click());
    const option = host.querySelector<HTMLElement>('[role=option][data-value="fwd"]')!;
    act(() => option.click());
    expect(changes).toEqual(["fwd"]);
    expect(button().getAttribute("aria-expanded")).toBe("false");
    expect(host.querySelector('[role=option][aria-selected="true"]')?.textContent).toBe("Attaccante");
  });
});
