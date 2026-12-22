"use client";

import {
  CircleCheckBig,
  CloudUpload,
  LocateFixed,
  MapPin,
  MapPinOff,
  Pencil,
  Repeat,
  Share2,
  StickyNote,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useNow } from "@/hooks/useNow";
import { useWhereAmI } from "@/hooks/useWhereAmI";
import { formatDistance } from "@/lib/carparks/describe";
import { formatDateTime, parkedAgoSentence, sessionTitle, spokenDuration } from "@/lib/format";
import { distanceMeters } from "@/lib/geo";
import { shareParking } from "@/lib/share";
import type { LocalSession } from "@/lib/types";
import { useParking } from "../providers/ParkingProvider";
import { Button, buttonClass } from "../ui/Button";
import { Card, CardTitle } from "../ui/Card";
import { ConfirmSheet } from "../ui/Sheet";
import { useToast } from "../ui/Toast";
import { Directions } from "./Directions";
import { ParkingMap } from "./ParkingMap";
import { PhotoGallery } from "./PhotoGallery";
import { ReminderCard } from "./ReminderCard";
import { SpotTiles } from "./SpotTiles";

export function ShareButton({ session }: { session: LocalSession }) {
  const toast = useToast();
  return (
    <button
      type="button"
      aria-label="Share parking spot"
      onClick={async () => {
        try {
          if ((await shareParking(session)) === "copied") toast("Parking details copied");
        } catch {
          toast("Couldn't share from this browser.", "error");
        }
      }}
      className="grid size-11 place-items-center rounded-full border border-border bg-card transition-colors hover:border-primary hover:text-primary"
    >
      <Share2 aria-hidden className="size-5" />
    </button>
  );
}

/** "How far is my car?" in a straight line; honest about GPS wobble. */
function DistanceLine({ car, me }: { car: { latitude: number; longitude: number }; me: ReturnType<typeof useWhereAmI> }) {
  const { position, locating, error, locate } = me;
  if (position) {
    const metres = distanceMeters(position, car);
    const close = metres <= Math.max(30, position.accuracy);
    return (
      <p role="status" className="flex items-center gap-2 font-semibold">
        <LocateFixed aria-hidden className="size-4.5 shrink-0 text-primary" />
        {close ? "You're about where you parked." : `About ${formatDistance(metres)} from you in a straight line.`}
      </p>
    );
  }
  return (
    <>
      <Button variant="soft" className="w-full" onClick={locate} loading={locating}>
        {!locating && <LocateFixed aria-hidden className="size-5" />}
        {locating ? "Finding you…" : "How far am I?"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-text-secondary">
          Couldn&apos;t get your position. Directions still work.
        </p>
      )}
    </>
  );
}

export function SessionDetail({ session, isCurrent }: { session: LocalSession; isCurrent: boolean }) {
  const { deleteParking, endParking, resumeParking } = useParking();
  const router = useRouter();
  const toast = useToast();
  const now = useNow();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { latitude, longitude } = session;
  const hasGps = latitude !== null && longitude !== null;
  const me = useWhereAmI(isCurrent && hasGps);
  const stayed = session.endedAt ? Date.parse(session.endedAt) - Date.parse(session.parkedAt) : null;
  const editHref = `/edit?id=${session.id}`;

  async function leaveAnd(task: () => Promise<void>, to: string, done: () => void) {
    router.replace(to);
    try {
      await task();
      done();
    } catch (error) {
      toast((error as Error).message, "error");
    }
  }

  /** "I found my car" is one tap, so offer to undo it. */
  const found = () => {
    const { id, remindAt } = session;
    void leaveAnd(
      () => endParking(id),
      "/",
      () =>
        toast("Welcome back! Saved to your history.", "success", {
          label: "Undo",
          run: () => void resumeParking(id, remindAt).catch((error: Error) => toast(error.message, "error")),
        }),
    );
  };

  return (
    <div className="space-y-4 pt-2 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0">
      <div className="space-y-4">
      <div className="px-1">
        {isCurrent && (
          <span className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-success/15 px-3 py-1 text-xs font-bold text-success">
            <span aria-hidden className="size-2 animate-pulse rounded-full bg-success" />
            Parked now
          </span>
        )}
        <h2 className="text-2xl font-bold tracking-tight wrap-break-word">{sessionTitle(session)}</h2>
        <p className="mt-1 text-[1.05rem] text-text-secondary" data-testid="parked-ago">
          {isCurrent ? parkedAgoSentence(session.parkedAt, now) : `Parked ${formatDateTime(session.parkedAt, now)}`}
        </p>
      </div>

      <SpotTiles floor={session.floor} zone={session.parkingZone} bay={session.parkingBay} />

      {session.photos.length > 0 ? (
        <PhotoGallery sessionId={session.id} photos={session.photos} />
      ) : (
        <Card className="flex items-center justify-between gap-3">
          <p className="text-text-secondary">No photos for this spot.</p>
          <Link href={editHref} className={buttonClass("soft", "sm")}>
            Add photo
          </Link>
        </Card>
      )}

      {session.notes && (
        <Card>
          <CardTitle icon={StickyNote}>Notes</CardTitle>
          <p className="text-lg whitespace-pre-wrap wrap-break-word">{session.notes}</p>
        </Card>
      )}
      </div>

      <div className="space-y-4">
      <Card>
        <CardTitle icon={MapPin}>Location</CardTitle>
        {hasGps ? (
          <>
            <ParkingMap latitude={latitude} longitude={longitude} accuracy={session.locationAccuracy} you={me.position} />
            <div className="mt-3 space-y-3">
              {isCurrent && <DistanceLine car={{ latitude, longitude }} me={me} />}
              <Directions latitude={latitude} longitude={longitude} mode={isCurrent ? "walking" : "driving"} />
            </div>
          </>
        ) : (
          <p className="flex items-center gap-2.5 text-text-secondary">
            <MapPinOff aria-hidden className="size-5 shrink-0" />
            No GPS position was saved for this spot.
          </p>
        )}
      </Card>

      <Card>
        <dl className="space-y-3">
          <div className="flex justify-between gap-4">
            <dt className="text-text-secondary">Parked</dt>
            <dd className="text-right font-semibold">{formatDateTime(session.parkedAt, now)}</dd>
          </div>
          {stayed !== null && (
            <div className="flex justify-between gap-4">
              <dt className="text-text-secondary">Stayed for</dt>
              <dd className="text-right font-semibold">{spokenDuration(stayed)}</dd>
            </div>
          )}
        </dl>
        {session.state === "pending" && (
          <p className="mt-3 flex items-center gap-2 text-sm text-text-secondary">
            <CloudUpload aria-hidden className="size-4" />
            Saved on this phone · uploads when you have signal
          </p>
        )}
      </Card>

      {isCurrent && <ReminderCard session={session} />}

      <div className="space-y-2.5 pt-2">
        {isCurrent && (
          <Button variant="primary" size="lg" className="w-full" onClick={found}>
            <CircleCheckBig aria-hidden className="size-6" />
            I found my car
          </Button>
        )}
        {!isCurrent && session.parkingLocation && (
          <Link
            href={`/save?place=${encodeURIComponent(session.parkingLocation)}`}
            className={buttonClass("soft", "md", "w-full")}
          >
            <Repeat aria-hidden className="size-5" />
            Park here again
          </Link>
        )}
        <div className="grid grid-cols-2 gap-2.5">
          <Link href={editHref} className={buttonClass("secondary", "md")}>
            <Pencil aria-hidden className="size-5" />
            Edit
          </Link>
          <Button variant="danger" onClick={() => setConfirmDelete(true)}>
            <Trash2 aria-hidden className="size-5" />
            Delete
          </Button>
        </div>
      </div>

      </div>

      <ConfirmSheet
        open={confirmDelete}
        title="Delete this parking record?"
        message="Its photos, notes and location will be removed permanently."
        confirmLabel="Delete"
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          void leaveAnd(
            () => deleteParking(session.id),
            isCurrent ? "/" : "/history",
            () => toast("Parking record deleted"),
          );
        }}
      />
    </div>
  );
}
