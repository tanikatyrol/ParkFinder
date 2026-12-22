import { ChevronRight, CircleParking } from "lucide-react";
import Link from "next/link";
import { formatDate, formatTime, sessionTitle } from "@/lib/format";
import type { LocalSession } from "@/lib/types";
import { StoredPhoto } from "./Photos";
import { SpotBadges } from "./SpotTiles";

export function SessionThumb({ session, className = "size-18" }: { session: LocalSession; className?: string }) {
  const photo = session.photos[0];
  if (photo) {
    return (
      <StoredPhoto sessionId={session.id} photo={photo} alt="" className={`shrink-0 rounded-2xl ${className}`} />
    );
  }
  return (
    <div className={`grid shrink-0 place-items-center rounded-2xl bg-elevated text-primary ${className}`}>
      <CircleParking aria-hidden className="size-8" />
    </div>
  );
}

export function HistoryItem({ session, current, now }: { session: LocalSession; current?: boolean; now: number }) {
  return (
    <Link
      href={current ? "/find" : `/session?id=${session.id}`}
      className="flex items-center gap-3.5 rounded-3xl border border-border-subtle bg-card p-3 transition hover:border-primary/50 active:scale-[0.99]"
    >
      <SessionThumb session={session} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{sessionTitle(session)}</span>
        <span className="mb-1.5 block text-sm text-text-secondary">
          {current && <span className="font-bold text-success">Parked now · </span>}
          {formatDate(session.parkedAt, now || undefined)} · {formatTime(session.parkedAt)}
        </span>
        <SpotBadges floor={session.floor} zone={session.parkingZone} bay={session.parkingBay} />
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-text-muted" />
    </Link>
  );
}
