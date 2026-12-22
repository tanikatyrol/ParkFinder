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
      <span className={`${pill} bg-amber-100 text-amber-900`}>
        <CloudOff aria-hidden className="size-3.5" />
        Offline
      </span>
    );
  }
  if (sync?.status === "error") {
    return (
      <Link href="/settings" className={`${pill} bg-red-100 text-red-800`}>
        <TriangleAlert aria-hidden className="size-3.5" />
        Sync problem
      </Link>
    );
  }
  if (sync?.status === "syncing" && pendingCount > 0) {
    return (
      <span className={`${pill} bg-accent-50 text-accent-600`}>
        <RefreshCw aria-hidden className="size-3.5 animate-spin" />
        Saving
      </span>
    );
  }
  return null;
}
