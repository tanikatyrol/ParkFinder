/**
 * Light, dark, or whatever the phone is set to. The result is written to
 * <html data-theme>; themeScript (theme-head.ts) does the same before the
 * first paint.
 */
import { useEffect, useSyncExternalStore } from "react";
import { DARK_QUERY, THEME_COLORS, THEME_KEY } from "./theme-head";

export type ThemeChoice = "light" | "dark" | "system";

const listeners = new Set<() => void>();
let unsaved: ThemeChoice | null = null; // still applies if the browser refuses to save

export function readThemeChoice(): ThemeChoice {
  if (unsaved) return unsaved;
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

export function setThemeChoice(choice: ThemeChoice) {
  try {
    if (choice === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, choice);
    unsaved = null;
  } catch {
    unsaved = choice;
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Changed in another tab.
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function useThemeChoice(): ThemeChoice {
  return useSyncExternalStore(subscribe, readThemeChoice, () => "system");
}

/** Keeps the page in step with the choice, and with the phone while on "system". */
export function useApplyTheme(page: string) {
  const choice = useThemeChoice();
  useEffect(() => {
    const media = window.matchMedia?.(DARK_QUERY);
    const apply = () => {
      // Read afresh: the first render can't know the saved choice.
      const saved = readThemeChoice();
      const theme = saved === "dark" || (saved === "system" && media?.matches) ? "dark" : "light";
      document.documentElement.setAttribute("data-theme", theme);
      for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
        meta.setAttribute("content", THEME_COLORS[theme]);
      }
    };
    apply();
    media?.addEventListener("change", apply);
    return () => media?.removeEventListener("change", apply);
  }, [choice, page]);
}
