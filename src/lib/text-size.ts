/**
 * Normal or large text. Large text makes everything in the app about a fifth
 * bigger and is meant for drivers who find small writing hard to read. The
 * result is written to <html data-text-size>; textSizeScript (text-size-head.ts)
 * does the same before the first paint.
 */
import { useEffect, useSyncExternalStore } from "react";
import { TEXT_SIZE_KEY } from "./text-size-head";

export type TextSize = "normal" | "large";

const listeners = new Set<() => void>();
let unsaved: TextSize | null = null; // still applies if the browser refuses to save

export function readTextSize(): TextSize {
  if (unsaved) return unsaved;
  try {
    return localStorage.getItem(TEXT_SIZE_KEY) === "large" ? "large" : "normal";
  } catch {
    return "normal";
  }
}

export function setTextSize(size: TextSize) {
  try {
    if (size === "normal") localStorage.removeItem(TEXT_SIZE_KEY);
    else localStorage.setItem(TEXT_SIZE_KEY, size);
    unsaved = null;
  } catch {
    unsaved = size;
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

export function useTextSize(): TextSize {
  return useSyncExternalStore(subscribe, readTextSize, () => "normal");
}

/** Keeps the page in step with the choice. */
export function useApplyTextSize() {
  const size = useTextSize();
  useEffect(() => {
    const apply = () => {
      const large = readTextSize() === "large";
      if (large) document.documentElement.setAttribute("data-text-size", "large");
      else document.documentElement.removeAttribute("data-text-size");
    };
    apply();
    window.addEventListener("storage", apply);
    return () => window.removeEventListener("storage", apply);
  }, [size]);
}
