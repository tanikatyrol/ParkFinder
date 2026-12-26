"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import "@/lib/install";
import { useApplyLocale } from "@/lib/i18n/store";
import { useApplyTextSize } from "@/lib/text-size";
import { useApplyTheme } from "@/lib/theme";
import { MainNav } from "../layout/MainNav";
import { ReminderWatcher } from "../parking/ReminderWatcher";
import { CelebrationProvider } from "../ui/Celebration";
import { MotionProvider } from "../ui/Motion";
import { ToastProvider } from "../ui/Toast";
import { AuthGate } from "./AuthGate";
import { ParkingProvider } from "./ParkingProvider";

async function enableOffline() {
  const workers = navigator.serviceWorker;
  await workers.register(`/sw.js?v=${process.env.NEXT_PUBLIC_BUILD_ID}`);
  if (!workers.controller) {
    await new Promise((resolve) => workers.addEventListener("controllerchange", resolve, { once: true }));
  }
  // Code that loads on demand (the map, animations): fetch it now, through the service worker, for offline use.
  await Promise.all([import("leaflet"), import("../ui/motion-features")]);
}

/** Offline support and install; only in production so development stays fresh. */
function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    enableOffline().catch((error) => console.warn("Offline support unavailable:", error));
  }, []);
  return null;
}

function ThemeSync() {
  useApplyTheme(usePathname());
  useApplyTextSize();
  // Keeps <html lang> in step with the chosen language. Screens re-render on their own (useT).
  useApplyLocale();
  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <MotionProvider>
      <ToastProvider>
        <CelebrationProvider>
          <ParkingProvider>
            <AuthGate>
              {children}
              <MainNav />
            </AuthGate>
            <ReminderWatcher />
          </ParkingProvider>
        </CelebrationProvider>
      </ToastProvider>
      <ServiceWorker />
      <ThemeSync />
    </MotionProvider>
  );
}
