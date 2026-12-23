"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useNow } from "@/hooks/useNow";
import { formatDate, sessionTitle } from "@/lib/format";
import { Screen, TopBar } from "../layout/Screen";
import { SessionDetail, ShareButton } from "../parking/SessionDetail";
import { useParking } from "../providers/ParkingProvider";
import { buttonClass } from "../ui/Button";
import { CardSkeleton, EmptyState, ErrorState } from "../ui/States";
import { useVehicles } from "../vehicles/useVehicles";
import { VehicleChips } from "../vehicles/VehicleChips";

export function FindView() {
  const { ready, current, parked, sessions, loadError, retry } = useParking();
  const { choiceFor } = useVehicles();
  const router = useRouter();
  const id = useSearchParams().get("id");
  const now = useNow();
  const last = sessions[0];
  // With several vehicles parked, the address says which one; otherwise the latest.
  const spot = parked.find((s) => s.id === id) ?? current;

  return (
    <Screen width={spot ? "wide" : "narrow"} header={<TopBar title="Find My Car" action={spot && <ShareButton session={spot} />} />}>
      {loadError ? (
        <ErrorState message={loadError} onRetry={retry} />
      ) : !ready ? (
        <div className="space-y-4 pt-2">
          <CardSkeleton className="h-36" />
          <CardSkeleton className="h-56" />
        </div>
      ) : spot ? (
        <>
          {parked.length > 1 && (
            <div className="pt-2">
              <VehicleChips
                label="Which vehicle?"
                hideLabel
                choices={parked.map(choiceFor)}
                value={choiceFor(spot).id}
                onChange={(vehicle) => {
                  const next = parked.find((s) => choiceFor(s).id === vehicle);
                  if (next) router.replace(`/find?id=${next.id}`, { scroll: false });
                }}
              />
            </div>
          )}
          <SessionDetail key={spot.id} session={spot} isCurrent />
        </>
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
              <Link href={`/session?id=${last.id}`} className="font-semibold text-link hover:text-link-hover">
                Last saved: {sessionTitle(last)}, {formatDate(last.parkedAt, now || undefined)}
              </Link>
            </span>
          )}
        </EmptyState>
      )}
    </Screen>
  );
}
