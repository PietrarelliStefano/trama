/**
 * Theme of the app (docs/BRAND.md §5): dark unless the coach chose light. The choice stays in this browser.
 * The field mode switches to light on its own (in the sun) and puts back what it found.
 */
import { useEffect, useState } from "react";

export type Theme = "dark" | "light";
const KEY = "trama.theme";
const EVENT = "trama-theme";

export function storedTheme(): Theme {
  try {
    return localStorage.getItem(KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export function applyTheme(theme: Theme = storedTheme()): void {
  document.documentElement.dataset.theme = theme;
}

export function setTheme(theme: Theme): void {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Private windows: the choice lasts until the page is closed.
  }
  applyTheme(theme);
  dispatchEvent(new CustomEvent(EVENT, { detail: theme }));
}

export function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, set] = useState<Theme>(storedTheme);
  useEffect(() => {
    const on = (e: Event) => set((e as CustomEvent<Theme>).detail);
    addEventListener(EVENT, on);
    return () => removeEventListener(EVENT, on);
  }, []);
  return [theme, setTheme];
}
