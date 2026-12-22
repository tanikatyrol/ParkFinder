"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { LocalSession } from "@/lib/types";
import { Screen, TopBar } from "../layout/Screen";
import { ParkingForm } from "../parking/ParkingForm";
import { useParking } from "../providers/ParkingProvider";
import { ErrorState, Spinner } from "../ui/States";
import { useToast } from "../ui/Toast";

export function SaveView() {
  const { ready, current, saveParking, loadError, retry } = useParking();
  const router = useRouter();
  const toast = useToast();
  // Remember what was current when the screen opened (saving changes it).
  const [previous, setPrevious] = useState<LocalSession | null | undefined>(undefined);
  if (ready && previous === undefined) setPrevious(current);

  return (
    <Screen nav={false} header={<TopBar title="Save My Parking" />}>
      {loadError ? (
        <ErrorState message={loadError} onRetry={retry} />
      ) : !ready ? (
        <Spinner />
      ) : (
        <ParkingForm
          currentSpot={previous}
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
      )}
    </Screen>
  );
}
