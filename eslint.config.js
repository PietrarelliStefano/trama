import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["**/dist/**", "**/node_modules/**", "**/coverage/**"] },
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
    // The app's own pieces instead of the browser's (Trama 2.0 plan, T1): DateField writes gg/mm/aaaa
    // everywhere, ConfirmDialog and TextDialog are styled, keyboard-friendly and work in the iOS app.
    files: ["apps/**/*.{ts,tsx}", "packages/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXAttribute[name.name='type'][value.value='date']",
          message: 'Niente <input type="date">: usa DateField (gg/mm/aaaa) da src/ui.',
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
    // Browser checks: the code inside page.evaluate runs in the page.
    files: ["apps/*/e2e/**"],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
);
