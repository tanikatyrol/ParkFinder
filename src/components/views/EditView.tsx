"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Screen, TopBar } from "../layout/Screen";
import { ParkingForm } from "../parking/ParkingForm";
import { useParking } from "../providers/ParkingProvider";
import { buttonClass } from "../ui/Button";
import { EmptyState, ErrorState, Spinner } from "../ui/States";
import { useToast } from "../ui/Toast";

export function EditView() {
  const id = useSearchParams().get("id");
  const { ready, sessions, parked, updateParking, loadError, retry } = useParking();
  const router = useRouter();
  const toast = useToast();
  const session = sessions.find((s) => s.id === id);
  const isCurrent = parked.some((s) => s.id === id);
  const back = !session ? "/history" : isCurrent ? `/find?id=${session.id}` : `/session?id=${session.id}`;

  return (
    <Screen nav={false} width="form" header={<TopBar title="Edit parking" backHref={back} />}>
      {loadError ? (
        <ErrorState message={loadError} onRetry={retry} />
      ) : !ready ? (
        <Spinner />
      ) : session ? (
        <ParkingForm
          key={session.id}
          initial={session}
          submitLabel="Save changes"
          onSubmit={async (details, photos) => {
            await updateParking(session.id, details, photos);
            toast("Changes saved");
            router.replace(back);
          }}
        />
      ) : (
        <EmptyState
          mood="confused"
          title="Record not found"
          action={
            <Link href="/history" className={buttonClass("primary", "md", "w-full")}>
              Back to history
            </Link>
          }
        />
      )}
    </Screen>
  );
}
