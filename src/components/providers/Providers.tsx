"use client";

import { useEffect } from "react";
import "@/lib/install";
import { ReminderWatcher } from "../parking/ReminderWatcher";
import { ToastProvider } from "../ui/Toast";
import { AuthGate } from "./AuthGate";
import { ParkingProvider } from "./ParkingProvider";

async function enableOffline() {
  const workers = navigator.serviceWorker;
  await workers.register(`/sw.js?v=${process.env.NEXT_PUBLIC_BUILD_ID}`);
  if (!workers.controller) {
    await new Promise((resolve) => workers.addEventListener("controllerchange", resolve, { once: true }));
  }
  // The map code loads on demand; fetch it now (through the service worker) for offline use.
  await import("leaflet");
}

/** Offline support and install; only in production so development stays fresh. */
function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    enableOffline().catch((error) => console.warn("Offline support unavailable:", error));
  }, []);
  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <ParkingProvider>
        <AuthGate>{children}</AuthGate>
        <ReminderWatcher />
      </ParkingProvider>
      <ServiceWorker />
    </ToastProvider>
  );
}
