/** `tokens.css` generated from the constants, so CSS and canvas never disagree. */
import {
  cut,
  field,
  font,
  frame,
  googleButton,
  icon,
  motion,
  radius,
  shadow,
  space,
  type,
  ui,
  type UiRole,
} from "./tokens";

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
    // Nested groups (`field.trama`) become `--trama-field-trama-<key>`.
    ...Object.fromEntries(
      Object.entries(field).flatMap(([k, v]): [string, string | number][] =>
        typeof v === "object"
          ? Object.entries(v).map(([k2, v2]): [string, string | number] => [
              `--trama-field-${kebab(k)}-${kebab(k2)}`,
              v2,
            ])
          : [[`--trama-field-${kebab(k)}`, v]],
      ),
    ),
    ...Object.fromEntries(Object.entries(googleButton).map(([k, v]) => [`--trama-google-${kebab(k)}`, v])),
    "--trama-font-display": font.display,
    "--trama-font-text": font.text,
    "--trama-font-mono": font.mono,
    "--trama-font-title": font.title,
    "--trama-font-figures": font.figures,
    ...Object.fromEntries(Object.entries(radius).map(([k, v]) => [`--trama-radius-${k}`, `${v}px`])),
    ...Object.fromEntries(Object.entries(cut).map(([k, v]) => [`--trama-cut-${k}`, `${v}px`])),
    ...Object.fromEntries(Object.entries(space).map(([k, v]) => [`--trama-space-${k}`, `${v}px`])),
    "--trama-shadow-panel": shadow.panel,
    "--trama-shadow-modal": shadow.modal,
    ...Object.fromEntries(
      Object.entries(type).flatMap(([k, t]) => [
        [`--trama-type-${kebab(k)}-size`, `${t.size}px`],
        [`--trama-type-${kebab(k)}-font`, t.font],
        [`--trama-type-${kebab(k)}-weight`, t.weight],
        [`--trama-type-${kebab(k)}-line`, t.lineHeight],
        [`--trama-type-${kebab(k)}-stretch`, t.stretch],
        [`--trama-type-${kebab(k)}-tracking`, t.tracking],
      ]),
    ),
    "--trama-motion-panel": `${motion.panel}ms`,
    "--trama-motion-tick": `${motion.tick}ms`,
    "--trama-frame-rail": `${frame.rail}px`,
    "--trama-icon-stroke": icon.stroke,
    "--trama-icon-size": `${icon.size}px`,
    "--trama-motion-ease": `cubic-bezier(${motion.ease.join(", ")})`,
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
