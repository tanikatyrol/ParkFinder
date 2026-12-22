"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import type { LocalSession } from "@/lib/types";
import { Screen, TopBar } from "../layout/Screen";
import { KeepSpotsNotice } from "../parking/KeepSpotsNotice";
import { ParkingForm } from "../parking/ParkingForm";
import { useParking } from "../providers/ParkingProvider";
import { ErrorState, Spinner } from "../ui/States";
import { useToast } from "../ui/Toast";

export function SaveView() {
  const { ready, current, sessions, saveParking, loadError, retry } = useParking();
  const router = useRouter();
  const toast = useToast();
  const place = useSearchParams().get("place") ?? "";
  // Remember what was current when the screen opened (saving changes it).
  const [previous, setPrevious] = useState<LocalSession | null | undefined>(undefined);
  if (ready && previous === undefined) setPrevious(current);
  const [firstSave, setFirstSave] = useState<boolean>();
  if (ready && firstSave === undefined) setFirstSave(sessions.length === 0);

  return (
    <Screen nav={false} width="form" header={<TopBar title="Save My Parking" />}>
      {loadError ? (
        <ErrorState message={loadError} onRetry={retry} />
      ) : !ready ? (
        <Spinner />
      ) : (
        <>
        {firstSave && <KeepSpotsNotice className="mt-2 mb-2" />}
        <ParkingForm
          currentSpot={previous}
          defaultPlace={place}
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
            toast(gpsMissed ? "Parking saved, without a GPS location" : "Parking saved", gpsMissed ? "info" : "success");
            router.replace("/find");
          }}
        />
        </>
      )}
    </Screen>
  );
}
