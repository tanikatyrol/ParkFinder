"use client";

import { SearchX } from "lucide-react";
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
  const { ready, sessions, current, updateParking, loadError, retry } = useParking();
  const router = useRouter();
  const toast = useToast();
  const session = sessions.find((s) => s.id === id);
  const back = session && current?.id === session.id ? "/find" : session ? `/session?id=${session.id}` : "/history";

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
          icon={SearchX}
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
