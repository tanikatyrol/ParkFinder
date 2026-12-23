"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useNow } from "@/hooks/useNow";
import { formatDate, sessionTitle } from "@/lib/format";
import { Screen, TopBar } from "../layout/Screen";
import { SessionDetail, ShareButton } from "../parking/SessionDetail";
import { useParking } from "../providers/ParkingProvider";
import { buttonClass } from "../ui/Button";
import { CardSkeleton, EmptyState, ErrorState } from "../ui/States";

export function FindView() {
  const { ready, current, sessions, loadError, retry } = useParking();
  const now = useNow();
  const last = sessions[0];

  return (
    <Screen width={current ? "wide" : "narrow"} header={<TopBar title="Find My Car" action={current && <ShareButton session={current} />} />}>
      {loadError ? (
        <ErrorState message={loadError} onRetry={retry} />
      ) : !ready ? (
        <div className="space-y-4 pt-2">
          <CardSkeleton className="h-36" />
          <CardSkeleton className="h-56" />
        </div>
      ) : current ? (
        <SessionDetail session={current} isCurrent />
      ) : (
        <EmptyState
          mood="sleepy"
          title="No parked car saved"
          className="pt-12"
          action={
            <Link href="/save" className={buttonClass("primary", "lg", "w-full")}>
              <Plus aria-hidden className="size-6" />
              Save My Parking
            </Link>
          }
        >
          When you park, save the floor, bay and a photo — then you&apos;ll find your car here.
          {last && (
            <span className="mt-4 block">
              <Link href={`/session?id=${last.id}`} className="font-semibold text-primary hover:text-primary-hover">
                Last saved: {sessionTitle(last)}, {formatDate(last.parkedAt, now || undefined)}
              </Link>
            </span>
          )}
        </EmptyState>
      )}
    </Screen>
  );
}
