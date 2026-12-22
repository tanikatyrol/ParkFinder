/**
 * "Not now" for the advice about keeping saved spots on iPhone.
 *
 * Safari deletes a website's saved data after seven days of use without a
 * visit, unless the site was added to the Home Screen. While accounts are off,
 * saved spots live only in that data, so iPhone users need telling.
 * https://webkit.org/tracking-prevention/
 */
import { useSyncExternalStore } from "react";

const KEY = "parkfinder:keep-spots-not-now";
/** How long "Not now" hides the advice. */
export const NOT_NOW_MS = 30 * 24 * 60 * 60 * 1000;

const listeners = new Set<() => void>();
let tappedAt = 0; // still hides if the browser refuses to save

function hidden(): boolean {
  let saved = 0;
  try {
    saved = Number(localStorage.getItem(KEY)) || 0;
  } catch {
    // Storage is blocked: rely on this visit's tap.
  }
  return Date.now() - Math.max(saved, tappedAt) < NOT_NOW_MS;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notNow() {
  tappedAt = Date.now();
  try {
    localStorage.setItem(KEY, String(tappedAt));
  } catch {
    // Private browsing: it will show again next time.
  }
  listeners.forEach((listener) => listener());
}

/** Hidden on the server and while the page starts, so it never flashes. */
export const useNotNow = () => useSyncExternalStore(subscribe, hidden, () => true);
