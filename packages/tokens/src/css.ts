/** `tokens.css` generated from the constants, so CSS and canvas never disagree. */
import { cut, field, font, radius, shadow, space, ui, type UiRole } from "./tokens";

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** CSS variable name of an interface role: `accentInk` → `--trama-accent-ink`. */
export const cssVar = (role: UiRole | string) => `--trama-${kebab(role)}`;

function block(selector: string, vars: Record<string, string | number>, extra = ""): string {
  const lines = Object.entries(vars).map(([k, v]) => `  ${k}: ${v};`);
  return `${selector} {\n${lines.join("\n")}${extra ? `\n${extra}` : ""}\n}\n`;
}

const roles = (theme: "dark" | "light") =>
  Object.fromEntries(Object.entries(ui[theme]).map(([k, v]) => [cssVar(k), v]));

/** The whole stylesheet: dark by default (BRAND §5), light with `data-theme="light"` and always on paper. */
export function tokensCss(): string {
  const constants = {
    ...Object.fromEntries(Object.entries(field).map(([k, v]) => [`--trama-field-${kebab(k)}`, v])),
    "--trama-font-display": font.display,
    "--trama-font-text": font.text,
    "--trama-font-mono": font.mono,
    ...Object.fromEntries(Object.entries(radius).map(([k, v]) => [`--trama-radius-${k}`, `${v}px`])),
    ...Object.fromEntries(Object.entries(cut).map(([k, v]) => [`--trama-cut-${k}`, `${v}px`])),
    ...Object.fromEntries(Object.entries(space).map(([k, v]) => [`--trama-space-${k}`, `${v}px`])),
    "--trama-shadow-panel": shadow.panel,
    "--trama-shadow-modal": shadow.modal,
  };
  return (
    "/* Generated from packages/tokens/src/tokens.ts (pnpm --filter @trama/tokens build:css): do not edit by hand. */\n" +
    block(":root", constants) +
    block(':root,\n[data-theme="dark"]', roles("dark"), "  color-scheme: dark;") +
    block('[data-theme="light"]', roles("light"), "  color-scheme: light;") +
    // On paper always the light roles, whatever theme is on screen.
    "@media print {\n" +
    block(':root,\n[data-theme="dark"]', roles("light"), "  color-scheme: light;") +
    "}\n"
  );
}
