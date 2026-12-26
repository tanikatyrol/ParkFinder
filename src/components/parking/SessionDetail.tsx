"use client";

import {
  CircleCheckBig,
  CloudUpload,
  ImagePlus,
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
import { useState, ViewTransition } from "react";
import { useNow } from "@/hooks/useNow";
import { useWhereAmI } from "@/hooks/useWhereAmI";
import { formatDistance } from "@/lib/carparks/describe";
import { formatDateTime, formatWhen, parkedAgoSentence, sessionTitle, spokenDuration } from "@/lib/format";
import { distanceMeters } from "@/lib/geo";
import { shareParking } from "@/lib/share";
import type { LocalSession } from "@/lib/types";
import { canDelete } from "@/lib/vehicles";
import { Parky } from "../brand/Parky";
import { useParking } from "../providers/ParkingProvider";
import { Button, buttonClass, iconButtonClass } from "../ui/Button";
import { Card, cardClass, CardTitle } from "../ui/Card";
import { useCelebrate } from "../ui/Celebration";
import { ConfirmSheet } from "../ui/Sheet";
import { useToast } from "../ui/Toast";
import { useVehicles } from "../vehicles/useVehicles";
import { Directions } from "./Directions";
import { ParkingMap } from "./ParkingMap";
import { PhotoGallery } from "./PhotoGallery";
import { ReminderCard } from "./ReminderCard";
import { ReadAloudButton } from "./ReadAloudButton";
import { useShareExtras, WhatsAppAction } from "./ShareActions";
import { SpotTiles } from "./SpotTiles";

export function ShareButton({ session }: { session: LocalSession }) {
  const toast = useToast();
  const extras = useShareExtras(session);
  return (
    <button
      type="button"
      aria-label="Share parking spot"
      onClick={async () => {
        try {
          if ((await shareParking(session, extras)) === "copied") toast("Parking details copied");
        } catch {
          toast("Couldn't share from this browser.", "error");
        }
      }}
      className={iconButtonClass}
    >
      <Share2 aria-hidden className="size-5" />
    </button>
  );
}

/** "How far is my car?" in a straight line; honest about GPS wobble. */
function DistanceLine({ car, here }: { car: { latitude: number; longitude: number }; here: ReturnType<typeof useWhereAmI> }) {
  const { position, locating, error, locate } = here;
  if (position) {
    const metres = distanceMeters(position, car);
    const close = metres <= Math.max(30, position.accuracy);
    return (
      <p role="status" className="flex animate-rise items-center gap-2.5 rounded-2xl bg-blue-light px-4 py-3 font-semibold">
        <LocateFixed aria-hidden className="size-4.5 shrink-0 text-link" />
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
  const { deleteParking, endParking, resumeParking, vehicles, me } = useParking();
  const { several, choiceFor, savedBy } = useVehicles();
  const vehicle = several ? choiceFor(session) : null;
  const by = savedBy(session);
  const own = session.userId === me;
  const deletable = canDelete(session, vehicles, me);
  const router = useRouter();
  const toast = useToast();
  const celebrate = useCelebrate();
  const now = useNow();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { latitude, longitude } = session;
  const hasGps = latitude !== null && longitude !== null;
  const here = useWhereAmI(isCurrent && hasGps);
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
      () => {
        celebrate({ title: "Welcome back!", message: "Glad you found your car." });
        toast("Saved to your history.", "success", {
          label: "Undo",
          run: () => void resumeParking(id, remindAt).catch((error: Error) => toast(error.message, "error")),
        });
      },
    );
  };

  const hero = (
    <div className="rounded-card bg-navy p-4 text-white shadow-overlay">
      <div className="flex items-start justify-between gap-3 px-1">
        <div className="min-w-0 flex-1">
          {isCurrent ? (
            <span className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-xs font-bold">
              <span aria-hidden className="relative flex size-2">
                <span className="absolute inset-0 animate-ping rounded-full bg-success opacity-75" />
                <span className="relative size-2 rounded-full bg-success" />
              </span>
              Parked now
            </span>
          ) : (
            <span className="mb-2 inline-block rounded-full bg-white/12 px-3 py-1 text-xs font-bold text-navy-muted">Past parking</span>
          )}
          <h2 className="text-2xl leading-tight font-extrabold tracking-tight wrap-break-word">{sessionTitle(session)}</h2>
          <p className="mt-1 text-navy-muted" data-testid="parked-ago">
            {isCurrent
              ? parkedAgoSentence(session.parkedAt, now, { own, several })
              : `Parked ${formatWhen(session.parkedAt, now)}`}
          </p>
          {(vehicle || by) && (
            <p className="mt-1 text-sm font-semibold wrap-break-word">
              {[vehicle?.name, vehicle?.plate, by && `saved by ${by}`].filter(Boolean).join(" · ")}
            </p>
          )}
        </div>
        <Parky mood={isCurrent ? "guide" : "sleepy"} className="-mr-1 h-24 w-26 shrink-0 max-[22rem]:hidden" />
      </div>
      <div className="mt-3">
        <SpotTiles floor={session.floor} zone={session.parkingZone} bay={session.parkingBay} />
      </div>
      <div className="mt-3">
        <ReadAloudButton session={session} own={own} tone="onNavy" />
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-4 pt-2 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
      <div className="contents lg:flex lg:flex-col lg:gap-4">
        {isCurrent ? (
          <ViewTransition name={`spot-${session.id}`} share="morph" default="none">
            {hero}
          </ViewTransition>
        ) : (
          hero
        )}

        {session.photos.length > 0 ? (
          <PhotoGallery sessionId={session.id} photos={session.photos} />
        ) : (
          <div className={`${cardClass} flex items-center justify-between gap-3 p-4`}>
            <p className="flex items-center gap-2.5 text-text-secondary">
              <ImagePlus aria-hidden className="size-5 shrink-0" />
              No photos for this spot.
            </p>
            <Link href={editHref} className={buttonClass("soft", "sm")}>
              Add photo
            </Link>
          </div>
        )}

        {session.notes && (
          <Card>
            <CardTitle icon={StickyNote}>Notes</CardTitle>
            <p className="text-lg whitespace-pre-wrap wrap-break-word">{session.notes}</p>
          </Card>
        )}
      </div>

      <div className="contents lg:flex lg:flex-col lg:gap-4">
        <Card>
          <CardTitle icon={MapPin}>Location</CardTitle>
          {hasGps ? (
            <>
              <ParkingMap latitude={latitude} longitude={longitude} accuracy={session.locationAccuracy} you={here.position} />
              <div className="mt-3 space-y-3">
                {isCurrent && <DistanceLine car={{ latitude, longitude }} here={here} />}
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

        <Card className="py-3!">
          <dl className="divide-y divide-border">
            <div className="flex justify-between gap-4 py-2">
              <dt className="text-text-secondary">Parked</dt>
              <dd className="text-right font-semibold">{formatDateTime(session.parkedAt, now)}</dd>
            </div>
            {stayed !== null && (
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-text-secondary">Stayed for</dt>
                <dd className="text-right font-semibold">{spokenDuration(stayed)}</dd>
              </div>
            )}
          </dl>
          {session.state === "pending" && (
            <p className="mt-1 flex items-center gap-2 pb-1 text-sm text-text-secondary">
              <CloudUpload aria-hidden className="size-4" />
              Saved on this phone · uploads when you have signal
            </p>
          )}
        </Card>

        {isCurrent && <ReminderCard session={session} owner={own ? null : (by ?? "someone")} />}

        {isCurrent ? (
          <div className="float-action grid gap-2.5">
            <WhatsAppAction session={session} />
            <Button variant="primary" size="lg" className="w-full" onClick={found}>
              <CircleCheckBig aria-hidden className="size-6" />
              I found my car
            </Button>
          </div>
        ) : (
          <WhatsAppAction session={session} />
        )}

        <div className="space-y-2.5">
          {!isCurrent && session.parkingLocation && (
            <Link
              href={`/save?place=${encodeURIComponent(session.parkingLocation)}${vehicle?.id ? `&vehicle=${vehicle.id}` : ""}`}
              className={buttonClass("soft", "md", "w-full")}
            >
              <Repeat aria-hidden className="size-5" />
              Park here again
            </Link>
          )}
          <div className={`grid gap-2.5 ${deletable ? "grid-cols-2" : ""}`}>
            <Link href={editHref} className={buttonClass("secondary", "md")}>
              <Pencil aria-hidden className="size-5" />
              Edit
            </Link>
            {deletable && (
              <Button variant="danger" onClick={() => setConfirmDelete(true)}>
                <Trash2 aria-hidden className="size-5" />
                Delete
              </Button>
            )}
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
