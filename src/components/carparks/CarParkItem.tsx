"use client";

import { Clock, Lock, Umbrella } from "lucide-react";
import Link from "next/link";
import {
  accessText,
  carParkSubtitle,
  carParkTitle,
  formatDistance,
  hoursText,
  isCovered,
  priceText,
  restricted,
} from "@/lib/carparks/describe";
import { carParkHref } from "@/lib/carparks/data";
import type { CarPark } from "@/lib/carparks/types";
import { useParking } from "../providers/ParkingProvider";
import { FavouriteButton } from "./FavouriteButton";

function Badge({ tone = "plain", children }: { tone?: "plain" | "good" | "warn"; children: React.ReactNode }) {
  const tones = {
    plain: "bg-canvas text-muted",
    good: "bg-emerald-100 text-emerald-800",
    warn: "bg-amber-100 text-amber-900",
  };
  return <span className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}

/** The facts worth comparing at a glance. */
export function CarParkBadges({ carPark }: { carPark: CarPark }) {
  const hours = hoursText(carPark);
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <Badge tone={carPark.fee === "no" ? "good" : "plain"}>{priceText(carPark)}</Badge>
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
      {restricted(carPark) && (
        <Badge tone="warn">
          <Lock aria-hidden className="size-3" />
          {accessText(carPark)}
        </Badge>
      )}
    </span>
  );
}

export function CarParkItem({ carPark, metres, highlighted }: { carPark: CarPark; metres?: number; highlighted?: boolean }) {
  const subtitle = carParkSubtitle(carPark);
  const note = useParking().favourites.find((f) => f.carPark.id === carPark.id)?.note;
  return (
    <div
      className={`relative flex items-start gap-2 rounded-3xl bg-white p-4 pr-2 shadow-card ${highlighted ? "ring-2 ring-accent" : ""}`}
    >
      <div className="min-w-0 flex-1">
        {metres !== undefined && <p className="text-sm font-bold text-accent-600">{formatDistance(metres)}</p>}
        {/* The whole card opens the car park; the star sits above this link. */}
        <Link href={carParkHref(carPark)} className="block font-semibold wrap-break-word after:absolute after:inset-0 after:rounded-3xl">
          {carParkTitle(carPark)}
        </Link>
        {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
        <div className="mt-2">
          <CarParkBadges carPark={carPark} />
        </div>
        {note && <p className="mt-2 line-clamp-2 text-sm font-medium wrap-break-word">Your note: {note}</p>}
      </div>
      <FavouriteButton carPark={carPark} className="relative z-10" />
    </div>
  );
}
