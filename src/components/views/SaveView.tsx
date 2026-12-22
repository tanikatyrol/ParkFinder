"use client";

import { Info } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { sessionTitle } from "@/lib/format";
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
  const [previous, setPrevious] = useState<string | null | undefined>(undefined);
  if (ready && previous === undefined) setPrevious(current ? sessionTitle(current) : null);

  return (
    <Screen nav={false} header={<TopBar title="Save My Parking" />}>
      {loadError ? (
        <ErrorState message={loadError} onRetry={retry} />
      ) : !ready ? (
        <Spinner />
      ) : (
        <>
          {previous && (
            <p className="mt-2 flex gap-2.5 rounded-2xl bg-accent-50 px-4 py-3 text-sm text-navy-700">
              <Info aria-hidden className="mt-0.5 size-4.5 shrink-0 text-accent" />
              This becomes your current spot. “{previous}” stays in your history.
            </p>
          )}
          <ParkingForm
            submitLabel="Save Parking"
            onSubmit={async (details, photos) => {
              await saveParking(details, photos.add);
              toast("Parking saved");
              // Ask the browser to keep photos even when storage runs low.
              void navigator.storage?.persist?.().catch(() => {});
              router.replace("/find");
            }}
          />
        </>
      )}
    </Screen>
  );
}
