"use client";

import { useSyncExternalStore } from "react";

/** A shared clock that re-renders subscribers every 15s, for "2h 15m ago" labels. */
let now = 0;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

function tick() {
  now = Date.now();
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    now = Date.now();
    timer = setInterval(tick, 15_000);
    document.addEventListener("visibilitychange", tick);
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      now = 0;
    }
  };
}

const snapshot = () => (now ||= Date.now());

export function useNow(): number {
  return useSyncExternalStore(subscribe, snapshot, () => 0);
}
