"use client";

/** "Install app" support. Chrome/Android offers a prompt; iPhones need manual steps. */
import { useSyncExternalStore } from "react";

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export type Platform = "installed" | "ios" | "android" | "other";

let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

// Registered at import time because the browser fires this very early.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferred = event as InstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    emit();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function platform(): Platform {
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone) return "installed";
  const ua = navigator.userAgent;
  if (/iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  return /android/i.test(ua) ? "android" : "other";
}

const apple = () => /iphone|ipad|ipod|macintosh/i.test(navigator.userAgent);

/** Apple Maps is only worth offering on Apple devices. */
export const useAppleDevice = () => useSyncExternalStore(subscribe, apple, () => false);

export function useInstall() {
  const canPrompt = useSyncExternalStore(subscribe, () => deferred !== null, () => false);
  const device = useSyncExternalStore(subscribe, platform, (): Platform => "other");
  const install = async () => {
    const event = deferred;
    if (!event) return;
    deferred = null;
    emit();
    await event.prompt();
  };
  return { canPrompt, platform: device, install };
}
