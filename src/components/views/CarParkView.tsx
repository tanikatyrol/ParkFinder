"use client";

import { Banknote, Clock, MapPinned, NotebookPen, Plus, Ruler, SquareParking } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, ViewTransition } from "react";
import { findCarPark, pointOf } from "@/lib/carparks/data";
import {
  accessText,
  carParkSubtitle,
  carParkTitle,
  carParkType,
  formatDay,
  hoursText,
  isCovered,
  maxStayText,
  priceText,
} from "@/lib/carparks/describe";
import { searchMemory } from "@/lib/carparks/memory";
import type { CarPark, Favourite } from "@/lib/carparks/types";
import { LIMITS } from "@/lib/config";
import { distanceMeters } from "@/lib/geo";
import { CarParkIcon, Distance } from "../carparks/CarParkItem";
import { FavouriteButton } from "../carparks/FavouriteButton";
import { Screen, TopBar } from "../layout/Screen";
import { Directions } from "../parking/Directions";
import { ParkingMap } from "../parking/ParkingMap";
import { useParking } from "../providers/ParkingProvider";
import { Button, buttonClass } from "../ui/Button";
import { Card, cardClass, CardTitle } from "../ui/Card";
import { inputClass } from "../ui/ChipSelect";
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
        <CardTitle icon={NotebookPen}>
          <label htmlFor="note">Your price or tip</label>
        </CardTitle>
        <p className="-mt-1 mb-2 text-sm text-text-secondary">Only on this phone. Shown in your lists so you can compare.</p>
        <textarea
          id="note"
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={LIMITS.location}
          rows={2}
          placeholder="e.g. RM4 first hour, then RM2"
          className={`${inputClass} py-3`}
        />
        {changed && (
          <Button type="submit" variant="soft" className="mt-2 w-full animate-rise" loading={busy}>
            Save note
          </Button>
        )}
      </form>
    </Card>
  );
}

function Fact({ icon: Icon, label, value }: { icon: typeof Clock; label: string; value: string | null }) {
  return (
    <div className={`${cardClass} p-3.5`}>
      <dt className="flex items-center gap-1.5 text-xs font-semibold text-text-secondary">
        <Icon aria-hidden className="size-4 text-primary" />
        {label}
      </dt>
      <dd className={`mt-1.5 leading-snug wrap-break-word ${value ? "font-bold" : "text-sm text-text-secondary"}`}>
        {value ?? "Not recorded"}
      </dd>
    </div>
  );
}

/** The four things people compare before choosing. */
function KeyFacts({ carPark }: { carPark: CarPark }) {
  const price = priceText(carPark);
  return (
    <>
      <dl className="grid grid-cols-2 gap-3">
        <Fact icon={Banknote} label="Price" value={price === "Price not recorded" ? null : price} />
        <Fact icon={Clock} label="Opening hours" value={hoursText(carPark)} />
        <Fact icon={SquareParking} label="Total spaces" value={carPark.capacity ? String(carPark.capacity) : null} />
        <Fact icon={Ruler} label="Height limit" value={carPark.height ?? null} />
      </dl>
      <p className="mt-3 flex items-center gap-2.5 rounded-2xl border border-border bg-card px-4 py-3 text-sm">
        <span aria-hidden className="size-2.5 shrink-0 rounded-full border-2 border-secondary" />
        <span className="text-text-secondary">
          <b className="font-semibold text-text">Spaces free now: no live information.</b> Check the signs at the entrance.
        </span>
      </p>
    </>
  );
}

function Details({ carPark }: { carPark: CarPark }) {
  const rows: [string, string | null][] = [
    ["Who can park", accessText(carPark) ?? "Not recorded"],
    ["Type", carParkType(carPark) + (isCovered(carPark) ? " (covered)" : "")],
    ["Longest stay", maxStayText(carPark)],
    ["Accessible spaces", carPark.disabled ? String(carPark.disabled) : null],
    ["Park and ride", carPark.parkRide ? "Yes" : null],
    ["Run by", carPark.operator ?? null],
    ["Address", carPark.address ?? null],
  ];
  return (
    <Card className="py-2!">
      <h2 className="sr-only">Details</h2>
      <dl className="divide-y divide-border">
        {rows.map(
          ([label, value]) =>
            value && (
              <div key={label} className="grid grid-cols-[2fr_3fr] gap-3 py-3">
                <dt className="text-text-secondary">{label}</dt>
                <dd className={`wrap-break-word ${value === "Not recorded" ? "text-text-secondary" : "font-semibold"}`}>{value}</dd>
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
  // The one just tapped shows at once, while the data loads.
  const [opened] = useState(() => searchMemory.opened);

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
  const carPark = answer?.carPark ?? saved?.carPark ?? (!answer && opened?.id === id ? opened : null);
  const origin = searchMemory.origin;

  const header = (
    <TopBar
      title="Car park"
      backHref="/parking"
      onBack={fromSearch ? () => router.back() : undefined}
      action={carPark && <FavouriteButton carPark={carPark} className="bg-card shadow-card ring-1 ring-border" />}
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
            mood="confused"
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
      <div className="flex flex-col gap-4 pt-2 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
        <div className="contents lg:flex lg:flex-col lg:gap-4">
          <div className="order-1 flex items-start gap-3.5 px-1">
            <CarParkIcon carPark={carPark} className="size-14" />
            <div className="min-w-0 flex-1">
              <h2 className="text-2xl leading-tight font-extrabold tracking-tight wrap-break-word">
                <ViewTransition name={`carpark-${carPark.id}`} share="retitle" default="none">
                  <span className="block">{carParkTitle(carPark)}</span>
                </ViewTransition>
              </h2>
              {subtitle && <p className="text-text-secondary">{subtitle}</p>}
              {metres !== null && origin && (
                <p className="mt-1 flex flex-wrap items-center gap-x-1.5">
                  <Distance metres={metres} />
                  <span className="text-sm text-text-secondary">from {origin.kind === "me" ? "you" : origin.name}</span>
                </p>
              )}
            </div>
          </div>
          <div className="order-2">
            <KeyFacts carPark={carPark} />
          </div>
          <div className="order-4">
            <Details carPark={carPark} />
          </div>
          <div className="order-5">
            <Notes key={`${carPark.id}:${saved?.note ?? ""}`} carPark={carPark} saved={saved} />
          </div>
        </div>

        <div className="contents lg:sticky lg:top-20 lg:flex lg:flex-col lg:gap-4">
          <Card className="order-3">
            <CardTitle icon={MapPinned}>Getting there</CardTitle>
            <ParkingMap
              latitude={latitude}
              longitude={longitude}
              carPark
              label="Map showing the car park"
              offlineNote="Map pictures need internet."
              className="h-48 lg:h-72"
            />
            <div className="mt-3">
              <Directions latitude={latitude} longitude={longitude} mode="driving" />
            </div>
          </Card>
          <div className="float-action order-6 lg:static lg:before:hidden">
            <Link href={`/save?place=${encodeURIComponent(place)}`} className={buttonClass("primary", "lg", "w-full")}>
              <Plus aria-hidden className="size-6" />
              I&apos;m parking here
            </Link>
          </div>
          <p className="order-7 px-1 text-sm text-text-secondary">
            From OpenStreetMap{carPark.edited && `, last edited there ${formatDay(carPark.edited)}`}. Something wrong or
            missing?{" "}
            <a
              href={`https://www.openstreetmap.org/note/new#map=19/${latitude}/${longitude}&layers=N`}
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-primary underline hover:text-primary-hover"
            >
              Report it to OpenStreetMap
            </a>
          </p>
        </div>
      </div>
    </Screen>
  );
}
