"use client";

import { SearchX } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Screen, TopBar } from "../layout/Screen";
import { SessionDetail, ShareButton } from "../parking/SessionDetail";
import { useParking } from "../providers/ParkingProvider";
import { buttonClass } from "../ui/Button";
import { CardSkeleton, EmptyState, ErrorState } from "../ui/States";

export function SessionView() {
  const id = useSearchParams().get("id");
  const { ready, sessions, current, sync, loadError, retry } = useParking();
  const session = sessions.find((s) => s.id === id);
  // A link opened on a new phone may arrive before the first download finishes.
  const stillSyncing = !session && sync?.status === "syncing";

  return (
    <Screen
      width={session ? "wide" : "narrow"}
      header={
        <TopBar title="Parking record" backHref="/history" action={session && <ShareButton session={session} />} />
      }
    >
      {loadError ? (
        <ErrorState message={loadError} onRetry={retry} />
      ) : !ready || stillSyncing ? (
        <div className="space-y-4 pt-2">
          <CardSkeleton className="h-36" />
          <CardSkeleton className="h-56" />
        </div>
      ) : session ? (
        <SessionDetail key={session.id} session={session} isCurrent={current?.id === session.id} />
      ) : (
        <EmptyState
          icon={SearchX}
          title="Record not found"
          action={
            <Link href="/history" className={buttonClass("primary", "md", "w-full")}>
              Back to history
            </Link>
          }
        >
          It may have been deleted on another device.
        </EmptyState>
      )}
    </Screen>
  );
}
