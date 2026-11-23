/**
 * styles.css can only shrink (plan 2.0): new looks go into @trama/ui, so every PR keeps or lowers the number
 * of rules and of labels in upper case. When a PR removes rules, lower the numbers in styles-budget.json.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import budget from "./styles-budget.json";

const css = readFileSync(join(import.meta.dirname, "styles.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const rules = [...css.matchAll(/([^{};]*)\{/g)].filter((m) => !m[1]!.trim().startsWith("@")).length;
const upper = css.split("text-transform: uppercase").length - 1;

describe("styles.css only shrinks (plan 2.0)", () => {
  it(`no more rules than the budget (${budget.rules})`, () => {
    expect(rules, "new styles go into @trama/ui (packages/ui/src/ui.css)").toBeLessThanOrEqual(budget.rules);
  });

  it(`no more labels in upper case than the budget (${budget.uppercase})`, () => {
    expect(upper, "upper case only for the brand and the MD days (BRAND §10)").toBeLessThanOrEqual(budget.uppercase);
  });

  it("the budget follows the file down (lower styles-budget.json when rules go)", () => {
    expect(budget.rules - rules).toBeLessThan(20);
  });
});
