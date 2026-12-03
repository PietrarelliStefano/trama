import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Select } from "./Select";

const html = (el: React.ReactElement) => renderToStaticMarkup(el);

describe("Select (E8)", () => {
  it("draws the suite's button and list beside the native select, which keeps the value", () => {
    const out = html(
      <Select aria-label="Reparto" value="DEF" onChange={() => undefined}>
        <option value="all">Tutti</option>
        <option value="DEF">Difensori</option>
      </Select>,
    );
    expect(out).toContain('role="combobox"');
    expect(out).toContain('aria-haspopup="listbox"');
    expect(out).toContain('aria-expanded="false"');
    expect(out).toContain('data-value="DEF"');
    expect(out).toMatch(/<span class="tu-select-value">Difensori<\/span>/);
    expect(out).toContain('role="listbox"');
    expect(out).toMatch(/role="option"[^>]*aria-selected="true"[^>]*data-value="DEF"/);
    expect(out).toMatch(/<select aria-label="Reparto" class="tu-input tu-select tu-select-native">/);
    expect(out).toContain('<option value="DEF" selected="">Difensori</option>');
  });

  it("reads options without value, numbers, placeholders, groups and the options prop", () => {
    const out = html(
      <Select placeholder="—" options={[{ value: "a", label: "Alfa" }]} defaultValue="">
        <option>4-3-3</option>
        <option value={7}>Sette</option>
        <optgroup label="Altri">
          <option value="x" disabled>
            Ics
          </option>
        </optgroup>
      </Select>,
    );
    const values = [...out.matchAll(/role="option"[^>]*data-value="([^"]*)"/g)].map((m) => m[1]);
    expect(values).toEqual(["", "a", "4-3-3", "7", "x"]);
    expect(out).toContain('<div role="presentation" class="tu-select-group">Altri</div>');
    expect(out).toMatch(/aria-disabled="true"[^>]*data-value="x"/);
    expect(out).toMatch(/<span class="tu-select-value">—<\/span>/);
  });

  it("an uncontrolled select shows its first option", () => {
    const out = html(
      <Select aria-label="Giorni">
        <option value="3">3</option>
        <option value="4">4</option>
      </Select>,
    );
    expect(out).toMatch(/<span class="tu-select-value">3<\/span>/);
  });

  it("disabled reaches both controls", () => {
    const out = html(
      <Select aria-label="MD" value="" disabled onChange={() => undefined}>
        <option value="">—</option>
      </Select>,
    );
    expect(out).toMatch(/<button[^>]*disabled=""/);
    expect(out).toMatch(/<select[^>]*disabled=""/);
  });
});
