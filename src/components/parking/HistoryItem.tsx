import { ChevronRight, SquareParking } from "lucide-react";
import Link from "next/link";
import { ViewTransition } from "react";
import { formatDate, formatTime, sessionTitle, shortDuration } from "@/lib/format";
import type { LocalSession } from "@/lib/types";
import { cardClass } from "../ui/Card";
import { useVehicles } from "../vehicles/useVehicles";
import { StoredPhoto } from "./Photos";
import { SpotBadges } from "./SpotTiles";

export function SessionThumb({ session, className = "size-18" }: { session: LocalSession; className?: string }) {
  const photo = session.photos[0];
  if (photo) {
    return <StoredPhoto sessionId={session.id} photo={photo} alt="" className={`shrink-0 rounded-2xl ${className}`} />;
  }
  return (
    <div className={`grid shrink-0 place-items-center rounded-2xl bg-blue-light text-link ${className}`}>
      <SquareParking aria-hidden className="size-8" />
    </div>
  );
}

export function HistoryItem({ session, current, now }: { session: LocalSession; current?: boolean; now: number }) {
  const { nameFor, savedBy } = useVehicles();
  const vehicle = nameFor(session);
  const by = savedBy(session);
  const stayed = session.endedAt ? Date.parse(session.endedAt) - Date.parse(session.parkedAt) : null;
  return (
    <Link
      href={current ? `/find?id=${session.id}` : `/session?id=${session.id}`}
      className={`${cardClass} group flex items-center gap-3.5 p-3 transition duration-200 hover:border-blue/40 hover:shadow-raised active:scale-[0.99]`}
    >
      <ViewTransition name={`photo-${session.id}`} share="morph" default="none">
        <div className="shrink-0">
          <SessionThumb session={session} />
        </div>
      </ViewTransition>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{sessionTitle(session)}</span>
        {(vehicle || by) && (
          <span className="block truncate text-sm font-semibold text-link">
            {[vehicle, by && `by ${by}`].filter(Boolean).join(" · ")}
          </span>
        )}
        <span className="mb-1.5 block text-sm text-text-secondary">
          {current && <span className="font-bold text-success-ink">Parked now · </span>}
          {formatDate(session.parkedAt, now || undefined)} · {formatTime(session.parkedAt)}
          {stayed !== null && stayed >= 60_000 && ` · ${shortDuration(stayed)}`}
        </span>
        <SpotBadges floor={session.floor} zone={session.parkingZone} bay={session.parkingBay} />
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-secondary transition group-hover:translate-x-0.5 group-hover:text-link" />
    </Link>
  );
}
