/**
 * Whether to show the introduction: on someone's first visit, or when they
 * ask to see it again from Settings.
 */
import { useSyncExternalStore } from "react";

export type IntroState = "first-visit" | "replay" | "done";

const KEY = "parkfinder:intro-seen";
const listeners = new Set<() => void>();
let replaying = false;
let finished = false; // still closes if the browser refuses to save

function read(): IntroState {
  if (replaying) return "replay";
  if (finished) return "done";
  try {
    return localStorage.getItem(KEY) ? "done" : "first-visit";
  } catch {
    return "first-visit";
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const emit = () => listeners.forEach((listener) => listener());

export function replayIntro() {
  replaying = true;
  emit();
}

export function finishIntro() {
  replaying = false;
  finished = true;
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    // Private browsing: it will show again next time.
  }
  emit();
}

/** null on the server and while the page starts, when we can't know yet. */
export function useIntro(): IntroState | null {
  return useSyncExternalStore(subscribe, read, () => null);
}
