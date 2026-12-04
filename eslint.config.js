import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "**/dist/**",
      "**/dist-beta/**",
      "**/node_modules/**",
      "**/coverage/**",
      "**/.vercel/**",
      "trama-social/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      globals: { ...globals.node },
    },
    rules: {
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  {
    // The app's own pieces instead of the browser's (Trama 2.0 plan, T1): DateField writes gg/mm/aaaa and
    // TimeField hh:mm on 24 hours everywhere, ConfirmDialog and TextDialog are styled, keyboard-friendly and work in the iOS app.
    files: ["apps/**/*.{ts,tsx}", "packages/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXAttribute[name.name='type'][value.value='date']",
          message: 'Niente <input type="date">: usa DateField (gg/mm/aaaa) da src/ui.',
        },
        {
          selector: "JSXAttribute[name.name='type'][value.value='time']",
          message: 'Niente <input type="time">: usa TimeField (hh:mm, 24 ore) da @trama/ui.',
        },
      ],
      "no-restricted-globals": [
        "error",
        { name: "confirm", message: "Niente confirm(): usa useConfirm / ConfirmDialog da src/ui." },
        { name: "prompt", message: "Niente prompt(): usa TextDialog da src/ui." },
      ],
      "no-restricted-properties": [
        "error",
        { object: "window", property: "confirm", message: "Niente window.confirm: usa useConfirm / ConfirmDialog." },
        { object: "window", property: "prompt", message: "Niente window.prompt: usa TextDialog." },
        { object: "globalThis", property: "confirm", message: "Niente confirm: usa useConfirm / ConfirmDialog." },
        { object: "globalThis", property: "prompt", message: "Niente prompt: usa TextDialog." },
      ],
    },
  },
  {
    // Shared components only from the package's entry (plan 2.0, T3): no deep imports, no local copies.
    files: ["apps/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["@trama/ui/src/*"], message: 'Importa da "@trama/ui", non dai suoi file interni.' },
            {
              group: ["**/ui/ConfirmDialog", "**/ui/DateField", "**/ui/TextDialog"],
              message: "Questi componenti stanno in @trama/ui.",
            },
          ],
        },
      ],
    },
  },
  {
    // Packages never depend on apps (CLAUDE.md: the apps use the packages, never the other way round).
    files: ["packages/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["**/apps/**", "trama-web", "board-demo"], message: "I pacchetti non importano dalle app." },
          ],
        },
      ],
    },
  },
  {
    // Browser checks: the code inside page.evaluate runs in the page.
    files: ["apps/*/e2e/**"],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  {
    // The site's classic scripts, served as they are (apps/site/public).
    files: ["apps/site/public/**/*.js"],
    languageOptions: { sourceType: "script", globals: globals.browser },
  },
);
