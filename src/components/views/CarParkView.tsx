"use client";

import { MapPinned, Plus, SearchX } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { findCarPark, pointOf } from "@/lib/carparks/data";
import {
  accessText,
  carParkSubtitle,
  carParkTitle,
  carParkType,
  formatDay,
  formatDistance,
  hoursText,
  isCovered,
  maxStayText,
  priceText,
  walkMinutes,
} from "@/lib/carparks/describe";
import { searchMemory } from "@/lib/carparks/memory";
import type { CarPark, Favourite } from "@/lib/carparks/types";
import { LIMITS } from "@/lib/config";
import { distanceMeters } from "@/lib/geo";
import { FavouriteButton } from "../carparks/FavouriteButton";
import { Screen, TopBar } from "../layout/Screen";
import { Directions } from "../parking/Directions";
import { ParkingMap } from "../parking/ParkingMap";
import { useParking } from "../providers/ParkingProvider";
import { Button, buttonClass } from "../ui/Button";
import { Card, CardTitle } from "../ui/Card";
import { EmptyState, ErrorState, Spinner } from "../ui/States";
import { useToast } from "../ui/Toast";

/** "3.14,101.71" from the link; says which part of the data to read. */
function parseAt(value: string | null): [number, number] | null {
  const [lat, lon] = (value ?? "").split(",").map(Number);
  return value?.includes(",") && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lat, lon] : null;
}

/** Your own price or tip for this car park, kept with the saved star. */
function Notes({ carPark, saved }: { carPark: CarPark; saved: Favourite | undefined }) {
  const { setFavourite } = useParking();
  const toast = useToast();
  const [text, setText] = useState(saved?.note ?? "");
  const [busy, setBusy] = useState(false);
  const changed = text.trim() !== (saved?.note ?? "");

  return (
    <Card>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          try {
            await setFavourite(carPark, true, text.trim());
            toast(saved ? "Note saved" : "Note saved, and the car park added to Saved");
          } catch (error) {
            toast((error as Error).message, "error");
          } finally {
            setBusy(false);
          }
        }}
      >
        <label htmlFor="note" className="mb-1 block font-semibold">
          Your price or tip
        </label>
        <p className="mb-2 text-sm text-text-secondary">Only on this phone. Shown in your lists so you can compare.</p>
        <textarea
          id="note"
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={LIMITS.location}
          rows={2}
          placeholder="e.g. RM4 first hour, then RM2"
          className="w-full rounded-2xl bg-surface px-4 py-3 ring-1 ring-border"
        />
        {changed && (
          <Button type="submit" variant="soft" className="mt-2 w-full" loading={busy}>
            Save note
          </Button>
        )}
      </form>
    </Card>
  );
}

function Facts({ carPark }: { carPark: CarPark }) {
  const missing = "Not recorded"; // also what an unknown price says
  const rows: [string, string | null][] = [
    ["Price", priceText(carPark)],
    ["Opening hours", hoursText(carPark) ?? missing],
    ["Spaces free now", "No live information"],
    ["Total spaces", carPark.capacity ? String(carPark.capacity) : missing],
    ["Height limit", carPark.height ?? missing],
    ["Who can park", accessText(carPark) ?? missing],
    ["Type", carParkType(carPark) + (isCovered(carPark) ? " (covered)" : "")],
    ["Longest stay", maxStayText(carPark)],
    ["Accessible spaces", carPark.disabled ? String(carPark.disabled) : null],
    ["Park and ride", carPark.parkRide ? "Yes" : null],
    ["Run by", carPark.operator ?? null],
    ["Address", carPark.address ?? null],
  ];
  return (
    <Card>
      <dl className="divide-y divide-border">
        {rows.map(
          ([label, value]) =>
            value && (
              <div key={label} className="grid grid-cols-[2fr_3fr] gap-3 py-2.5 first:pt-0 last:pb-0">
                <dt className="text-text-secondary">{label}</dt>
                <dd className={`wrap-break-word ${/not recorded$|^No live/i.test(value) && !value.startsWith("Paid") ? "text-text-secondary" : "font-semibold"}`}>
                  {value}
                </dd>
              </div>
            ),
        )}
      </dl>
    </Card>
  );
}

export function CarParkView() {
  const router = useRouter();
  const params = useSearchParams();
  const id = params.get("id") ?? "";
  const at = params.get("at");
  const { favourites, ready } = useParking();
  const [loaded, setLoaded] = useState<{ id: string; carPark: CarPark | null; failed: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [fromSearch] = useState(() => searchMemory.visited);

  useEffect(() => {
    const point = parseAt(at);
    let active = true;
    const found = point ? findCarPark(id, { latitude: point[0], longitude: point[1] }) : Promise.resolve(null);
    found
      .then((carPark) => active && setLoaded({ id, carPark, failed: false }))
      .catch(() => active && setLoaded({ id, carPark: null, failed: true }));
    return () => {
      active = false;
    };
  }, [id, at, attempt]);

  const saved = favourites.find((f) => f.carPark.id === id);
  const answer = loaded?.id === id ? loaded : null;
  // The saved copy covers being offline, or the car park leaving the data.
  const carPark = answer?.carPark ?? saved?.carPark ?? null;
  const origin = searchMemory.origin;

  const header = (
    <TopBar
      title="Car park"
      backHref="/parking"
      onBack={fromSearch ? () => router.back() : undefined}
      action={carPark && <FavouriteButton carPark={carPark} className="border border-border bg-card" />}
    />
  );

  if (!carPark) {
    return (
      <Screen header={header}>
        {!ready || !answer ? (
          <Spinner />
        ) : answer.failed ? (
          <ErrorState message="Couldn't load this car park. Check your connection." onRetry={() => setAttempt((n) => n + 1)} />
        ) : (
          <EmptyState
            icon={SearchX}
            title="Car park not found"
            action={
              <Link href="/parking" className={buttonClass("primary", "md", "w-full")}>
                Find a car park
              </Link>
            }
          >
            It may have been removed from OpenStreetMap.
          </EmptyState>
        )}
      </Screen>
    );
  }

  const { latitude, longitude } = pointOf(carPark);
  const subtitle = carParkSubtitle(carPark);
  const metres = origin ? distanceMeters(origin, { latitude, longitude }) : null;
  const place = carPark.name ?? carPark.near ?? carPark.area ?? "";

  return (
    <Screen width="wide" header={header}>
      <div className="space-y-4 pt-2 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0">
        <div className="space-y-4">
          <div className="px-1">
            {metres !== null && origin && (
              <p className="text-sm font-bold text-primary">
                {formatDistance(metres)} from {origin.kind === "me" ? "you" : origin.name}
                {metres < 2000 && ` · about ${walkMinutes(metres)} min walk`}
              </p>
            )}
            <h2 className="text-2xl font-bold tracking-tight wrap-break-word">{carParkTitle(carPark)}</h2>
            {subtitle && <p className="text-text-secondary">{subtitle}</p>}
          </div>
          <Facts carPark={carPark} />
          <Notes key={`${carPark.id}:${saved?.note ?? ""}`} carPark={carPark} saved={saved} />
        </div>

        <div className="space-y-4">
          <Card>
            <CardTitle icon={MapPinned}>Getting there</CardTitle>
            <ParkingMap
              latitude={latitude}
              longitude={longitude}
              carPark
              label="Map showing the car park"
              offlineNote="Map pictures need internet."
            />
            <div className="mt-3">
              <Directions latitude={latitude} longitude={longitude} mode="driving" />
            </div>
          </Card>
          <Link href={`/save?place=${encodeURIComponent(place)}`} className={buttonClass("primary", "lg", "w-full")}>
            <Plus aria-hidden className="size-6" />
            I&apos;m parking here
          </Link>
          <p className="px-1 text-sm text-text-secondary">
            From OpenStreetMap{carPark.edited && `, last edited there ${formatDay(carPark.edited)}`}. Something wrong or
            missing?{" "}
            <a
              href={`https://www.openstreetmap.org/note/new#map=19/${latitude}/${longitude}&layers=N`}
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-primary underline hover:text-primary-light"
            >
              Report it to OpenStreetMap
            </a>
          </p>
        </div>
      </div>
    </Screen>
  );
}
