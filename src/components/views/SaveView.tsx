"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import type { LocalSession } from "@/lib/types";
import { Parky } from "../brand/Parky";
import { Screen, TopBar } from "../layout/Screen";
import { KeepSpotsNotice } from "../parking/KeepSpotsNotice";
import { ParkingForm } from "../parking/ParkingForm";
import { QuickSave } from "../parking/QuickSave";
import { useParking } from "../providers/ParkingProvider";
import { useCelebrate } from "../ui/Celebration";
import { ErrorState, Spinner } from "../ui/States";
import { useToast } from "../ui/Toast";

export function SaveView() {
  const { ready, parked, sessions, saveParking, loadError, retry } = useParking();
  const router = useRouter();
  const toast = useToast();
  const celebrate = useCelebrate();
  const query = useSearchParams();
  const place = query.get("place") ?? "";
  const vehicle = query.get("vehicle");
  // Remember what was current when the screen opened (saving changes it).
  const [previous, setPrevious] = useState<LocalSession[]>();
  if (ready && !previous) setPrevious(parked);
  const [firstSave, setFirstSave] = useState<boolean>();
  if (ready && firstSave === undefined) setFirstSave(sessions.length === 0);

  return (
    <Screen width="form" header={<TopBar title="Save with photos" />}>
      {loadError ? (
        <ErrorState message={loadError} onRetry={retry} />
      ) : !ready ? (
        <Spinner />
      ) : (
        <>
        {/* No typing needed: the same one tap as on the home screen. */}
        <QuickSave className="mt-2" />
        {firstSave && <KeepSpotsNotice className="mt-2 mb-2" />}
        {firstSave && (
          <div className="flex items-center gap-2 px-1 pt-1">
            <Parky mood="guide" className="h-20 w-24 shrink-0" />
            <p className="relative rounded-2xl bg-card px-4 py-3 text-sm font-medium shadow-card ring-1 ring-border before:absolute before:top-1/2 before:-left-1.5 before:size-3 before:-translate-y-1/2 before:rotate-45 before:border-b before:border-l before:border-border before:bg-card">
              A photo of the floor sign is often all you need.
            </p>
          </div>
        )}
        <ParkingForm
          currentSpots={previous}
          defaultPlace={place}
          defaultVehicle={vehicle}
          submitLabel="Save Parking"
          onSubmit={async (details, photos, { gpsMissed }) => {
            const saved = await saveParking(details, photos.add);
            // Ask the browser to keep photos even when storage runs low.
            void navigator.storage?.persist?.().catch(() => {});
            if (saved.endedAt) {
              toast("Added to your history");
              router.replace(`/session?id=${saved.id}`);
              return;
            }
            if (gpsMissed) toast("Parking saved, without a GPS location", "info");
            else celebrate({ title: "Parking saved!", message: "I'll remember where your car is." });
            router.replace(`/find?id=${saved.id}`);
          }}
        />
        </>
      )}
    </Screen>
  );
}
