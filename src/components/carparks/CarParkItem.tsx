"use client";

import {
  ArrowDownToLine,
  Bike,
  Building2,
  Clock,
  Footprints,
  Lock,
  Route,
  SquareParking,
  Umbrella,
  Warehouse,
} from "lucide-react";
import Link from "next/link";
import { ViewTransition } from "react";
import {
  accessText,
  carParkSubtitle,
  carParkTitle,
  formatDistance,
  hoursText,
  isCovered,
  restricted,
  priceText,
  walkMinutes,
} from "@/lib/carparks/describe";
import { carParkHref } from "@/lib/carparks/data";
import { searchMemory } from "@/lib/carparks/memory";
import type { CarPark } from "@/lib/carparks/types";
import { useParking } from "../providers/ParkingProvider";
import { Badge } from "../ui/Badge";
import { FavouriteButton } from "./FavouriteButton";

const TYPE_ICONS: Record<string, typeof SquareParking> = {
  "multi-storey": Building2,
  underground: ArrowDownToLine,
  sheds: Warehouse,
  carports: Warehouse,
  garage_boxes: Warehouse,
  street_side: Route,
  lane: Route,
  shoulder: Route,
  layby: Route,
  motorcycle: Bike,
};

/** What kind of car park it is, at a glance. */
export function CarParkIcon({ carPark, className = "size-12" }: { carPark: CarPark; className?: string }) {
  const Icon = TYPE_ICONS[carPark.type ?? ""] ?? SquareParking;
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-2xl bg-blue-light text-primary ${className}`}>
      <Icon className="size-1/2" />
    </span>
  );
}

/** The facts worth comparing at a glance. Only what OpenStreetMap actually says. */
export function CarParkBadges({ carPark }: { carPark: CarPark }) {
  const hours = hoursText(carPark);
  const price = carPark.fee === "no" || carPark.charge ? priceText(carPark) : carPark.fee === "yes" ? "Paid" : null;
  const facts = price || hours || isCovered(carPark) || restricted(carPark) || carPark.capacity;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {price && <Badge tone={carPark.fee === "no" ? "blue" : "neutral"}>{price}</Badge>}
      {hours && (
        <Badge>
          <Clock aria-hidden className="size-3" />
          {hours}
        </Badge>
      )}
      {isCovered(carPark) && (
        <Badge>
          <Umbrella aria-hidden className="size-3" />
          Covered
        </Badge>
      )}
      {carPark.capacity ? <Badge>{carPark.capacity} spaces</Badge> : null}
      {restricted(carPark) && (
        <Badge tone="warning">
          <Lock aria-hidden className="size-3" />
          {accessText(carPark)}
        </Badge>
      )}
      {!facts && <span className="text-xs text-text-secondary">Price and hours not recorded</span>}
    </span>
  );
}

/** "350 m · 5 min walk" */
export function Distance({ metres, className = "" }: { metres: number; className?: string }) {
  return (
    <span className={`flex items-center gap-1.5 text-sm ${className}`}>
      <b className="font-bold text-primary">{formatDistance(metres)}</b>
      {metres < 2000 && (
        <span className="flex items-center gap-1 text-text-secondary">
          <span aria-hidden>·</span>
          <Footprints aria-hidden className="size-3.5" />
          {walkMinutes(metres)} min walk
        </span>
      )}
    </span>
  );
}

export function CarParkItem({
  carPark,
  metres,
  highlighted,
  onHover,
}: {
  carPark: CarPark;
  metres?: number;
  highlighted?: boolean;
  /** For lighting up its pin on the map beside the list. */
  onHover?: (id: string | null) => void;
}) {
  const subtitle = carParkSubtitle(carPark);
  const note = useParking().favourites.find((f) => f.carPark.id === carPark.id)?.note;
  return (
    <div
      onPointerEnter={onHover && (() => onHover(carPark.id))}
      onPointerLeave={onHover && (() => onHover(null))}
      onFocus={onHover && (() => onHover(carPark.id))}
      className={`relative flex items-start gap-3 rounded-card border bg-card p-3.5 pr-1.5 shadow-card transition duration-200 has-[a:active]:scale-[0.99] ${highlighted ? "border-blue ring-1 ring-blue" : "border-border hover:border-blue/40 hover:shadow-raised"}`}
    >
      <CarParkIcon carPark={carPark} />
      <div className="min-w-0 flex-1">
        {/* The whole card opens the car park; the star sits above this link. */}
        <Link
          href={carParkHref(carPark)}
          onClick={() => (searchMemory.opened = carPark)}
          className="block leading-snug font-semibold wrap-break-word after:absolute after:inset-0 after:rounded-card"
        >
          <ViewTransition name={`carpark-${carPark.id}`} share="retitle" default="none">
            <span className="block">{carParkTitle(carPark)}</span>
          </ViewTransition>
        </Link>
        {subtitle && <p className="truncate text-sm text-text-secondary">{subtitle}</p>}
        {metres !== undefined && <Distance metres={metres} className="mt-1" />}
        <div className="mt-2">
          <CarParkBadges carPark={carPark} />
        </div>
        {note && <p className="mt-2 line-clamp-2 text-sm font-medium wrap-break-word">Your note: {note}</p>}
      </div>
      <FavouriteButton carPark={carPark} className="relative z-10 -mt-1" />
    </div>
  );
}
