"use client";

import { CloudOff, RefreshCw, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useOnline } from "@/hooks/useOnline";
import { useParking } from "../providers/ParkingProvider";

/** Quiet status indicator; only appears when something is worth knowing. */
export function SyncPill() {
  const { sync, pendingCount } = useParking();
  const online = useOnline();
  const pill = "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold";

  if (!online) {
    return (
      <span className={`${pill} animate-pop bg-warning/15 text-warning-ink`}>
        <CloudOff aria-hidden className="size-3.5" />
        Offline
      </span>
    );
  }
  if (sync?.status === "error") {
    return (
      <Link href="/settings" className={`${pill} animate-pop bg-error/12 text-error-ink`}>
        <TriangleAlert aria-hidden className="size-3.5" />
        Sync problem
      </Link>
    );
  }
  if (sync?.status === "syncing" && pendingCount > 0) {
    return (
      <span className={`${pill} bg-blue-light text-primary`}>
        <RefreshCw aria-hidden className="size-3.5 animate-spin" />
        Saving
      </span>
    );
  }
  return null;
}
