import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ActivityStrip, Bars, HeatGrid, Meter, StepTrack } from "./index";

const html = (node: ReactElement) => renderToStaticMarkup(node);

describe("charts of use", () => {
  it("the strip of days fills the days that counted and says it in words", () => {
    const out = html(<ActivityStrip days={[true, false, true]} label="2 giorni su 3" />);
    expect(out).toContain('aria-label="2 giorni su 3"');
    expect(out.match(/is-on/g)).toHaveLength(2);
  });

  it("the steps mark the key step and count those reached", () => {
    const out = html(
      <StepTrack
        label="2 tappe su 3"
        steps={[
          { label: "Entrato", done: true },
          { label: "Settimana", done: true, key: true },
          { label: "Abituale", done: false },
        ]}
      />,
    );
    expect(out).toContain("is-done is-key");
    expect(out).toMatch(/<small aria-hidden="true">2(<!-- -->)?\/(<!-- -->)?3<\/small>/);
  });

  it("bars are as tall as their share of the highest, never negative", () => {
    const out = html(
      <Bars
        label="attivi"
        bars={[
          { key: "a", value: 2 },
          { key: "b", value: 4, highlight: true },
          { key: "c", value: -1 },
        ]}
      />,
    );
    expect(out).toContain("height:50%");
    expect(out).toContain('class="is-highlight" style="height:100%"');
    expect(out).toContain("height:0%");
  });

  it("the meter stays inside its bar and takes the product's colour", () => {
    const out = html(<Meter label="Trama Train" value={14} max={12} product="train" display="14 su 12" />);
    expect(out).toContain("tu-meter--train");
    expect(out).toContain("width:100%");
  });

  it("the heat map clamps levels between 0 and 4", () => {
    const out = html(<HeatGrid label="giorni" levels={[0, 2.4, 9, -3]} />);
    expect(out).toContain("is-0");
    expect(out).toContain("is-2");
    expect(out).toContain("is-4");
  });
});
