/** `tokens.css` generated from the constants, so CSS and canvas never disagree. */
import { cut, field, font, radius, shadow, space, ui, type UiRole } from "./tokens";

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** CSS variable name of an interface role: `accentInk` → `--mind-accent-ink`. */
export const cssVar = (role: UiRole | string) => `--mind-${kebab(role)}`;

function block(selector: string, vars: Record<string, string | number>, extra = ""): string {
  const lines = Object.entries(vars).map(([k, v]) => `  ${k}: ${v};`);
  return `${selector} {\n${lines.join("\n")}${extra ? `\n${extra}` : ""}\n}\n`;
}

const roles = (theme: "dark" | "light") =>
  Object.fromEntries(Object.entries(ui[theme]).map(([k, v]) => [cssVar(k), v]));

/** The whole stylesheet: dark by default (BRAND §5), light with `data-theme="light"` and always on paper. */
export function tokensCss(): string {
  const constants = {
    ...Object.fromEntries(Object.entries(field).map(([k, v]) => [`--mind-field-${kebab(k)}`, v])),
    "--mind-font-display": font.display,
    "--mind-font-text": font.text,
    "--mind-font-mono": font.mono,
    ...Object.fromEntries(Object.entries(radius).map(([k, v]) => [`--mind-radius-${k}`, `${v}px`])),
    ...Object.fromEntries(Object.entries(cut).map(([k, v]) => [`--mind-cut-${k}`, `${v}px`])),
    ...Object.fromEntries(Object.entries(space).map(([k, v]) => [`--mind-space-${k}`, `${v}px`])),
    "--mind-shadow-panel": shadow.panel,
    "--mind-shadow-modal": shadow.modal,
  };
  return (
    "/* Generated from packages/tokens/src/tokens.ts (pnpm --filter @mind/tokens build:css): do not edit by hand. */\n" +
    block(":root", constants) +
    block(':root,\n[data-theme="dark"]', roles("dark"), "  color-scheme: dark;") +
    block('[data-theme="light"]', roles("light"), "  color-scheme: light;") +
    // On paper always the light roles, whatever theme is on screen.
    "@media print {\n" +
    block(':root,\n[data-theme="dark"]', roles("light"), "  color-scheme: light;") +
    "}\n"
  );
}
