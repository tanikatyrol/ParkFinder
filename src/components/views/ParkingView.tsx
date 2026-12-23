"use client";

import { Banknote, List, LocateFixed, Map as MapIcon, Star, Umbrella } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { findNearby, loadIndex, pointOf, type Hit } from "@/lib/carparks/data";
import { formatDay, formatDistance, isCovered } from "@/lib/carparks/describe";
import { originKey, searchMemory, type Filter, type Origin } from "@/lib/carparks/memory";
import type { CarPark, Place } from "@/lib/carparks/types";
import { captureLocation, distanceMeters, GeoError, geoErrorMessage, geolocationPermission } from "@/lib/geo";
import { CarParkItem } from "../carparks/CarParkItem";
import { CarParkMap } from "../carparks/CarParkMap";
import { CarParkPreview } from "../carparks/CarParkPreview";
import { PlaceSearch } from "../carparks/PlaceSearch";
import { RecentSearches } from "../carparks/RecentSearches";
import { PageHeader, Screen } from "../layout/Screen";
import { useParking } from "../providers/ParkingProvider";
import { Button } from "../ui/Button";
import { CardSkeleton, EmptyState, ErrorState, SmallSpinner } from "../ui/States";

const PAGE = 20;

const FILTERS: { id: Filter; label: string; icon?: typeof Star }[] = [
  { id: "all", label: "All" },
  { id: "free", label: "Free", icon: Banknote },
  { id: "covered", label: "Covered", icon: Umbrella },
  { id: "saved", label: "Saved", icon: Star },
];

const WANTED: Record<Exclude<Filter, "saved">, (carPark: CarPark) => boolean> = {
  all: () => true,
  free: (carPark) => carPark.fee === "no",
  covered: isCovered,
};

function Segmented({ view, onChange }: { view: "list" | "map"; onChange: (view: "list" | "map") => void }) {
  return (
    <div role="group" aria-label="Show results as" className="relative grid shrink-0 grid-cols-2 rounded-2xl bg-card p-1 shadow-card ring-1 ring-border">
      <span
        aria-hidden
        className={`absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-xl bg-navy transition-transform duration-300 ease-out-soft ${view === "map" ? "translate-x-full" : ""}`}
      />
      {(
        [
          ["list", "List", List],
          ["map", "Map", MapIcon],
        ] as const
      ).map(([id, label, Icon]) => (
        <button
          key={id}
          type="button"
          aria-pressed={view === id}
          onClick={() => onChange(id)}
          className={`relative flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition-colors ${view === id ? "text-white" : "text-text-secondary hover:text-primary"}`}
        >
          <Icon aria-hidden className="size-4" />
          {label}
        </button>
      ))}
    </div>
  );
}

export function ParkingView() {
  const { favourites, ready, recents, addRecent, clearRecents } = useParking();
  const wide = useMediaQuery("(min-width: 64rem)");
  const [intent] = useState(() => searchMemory.intent);
  const [origin, setOrigin] = useState<Origin | null>(searchMemory.origin);
  const [results, setResults] = useState(searchMemory.results);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>(intent === "saved" ? "saved" : searchMemory.filter);
  const [view, setView] = useState(searchMemory.view);
  const [shown, setShown] = useState(searchMemory.shown);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [dataDate, setDataDate] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  /** Stops an older GPS request from overriding a newer choice. */
  const request = useRef<{ cancel: () => void; stale: boolean } | null>(null);

  const key = origin && filter !== "saved" ? `${originKey(origin)}|${filter}` : null;
  const current = key ? results[key] : undefined;
  const failed = key !== null && failedKey === `${key}#${attempt}`;

  useEffect(() => {
    searchMemory.visited = true;
    searchMemory.origin = origin;
    searchMemory.results = results;
    searchMemory.filter = filter;
    searchMemory.view = view;
    searchMemory.shown = shown;
  }, [origin, results, filter, view, shown]);

  useEffect(() => {
    loadIndex()
      .then((index) => setDataDate(index.dataDate))
      .catch(() => {});
  }, []);

  const search = useEffectEvent(() => {
    if (!origin || !key || current || filter === "saved") return;
    const forAttempt = `${key}#${attempt}`;
    findNearby(origin, WANTED[filter])
      .then((found) => setResults((all) => ({ ...all, [key]: found })))
      .catch(() => setFailedKey(forAttempt));
  });
  useEffect(() => search(), [key, attempt]);

  const cancelLocate = () => {
    if (!request.current) return;
    request.current.stale = true;
    request.current.cancel();
    request.current = null;
    setLocating(false);
  };

  const choose = (next: Origin, keepFilter = false) => {
    setOrigin(next);
    setShown(PAGE);
    setSelected(null);
    if (filter === "saved" && !keepFilter) setFilter("all");
  };

  const locate = (keepFilter = false) => {
    cancelLocate();
    setProblem(null);
    setLocating(true);
    let used: { latitude: number; longitude: number } | null = null;
    const handle = { cancel: () => {}, stale: false };
    const take = (fix: { latitude: number; longitude: number }) => {
      // Small corrections aren't worth reshuffling the list for.
      if (handle.stale || (used && distanceMeters(used, fix) < 75)) return;
      used = fix;
      choose({ kind: "me", latitude: fix.latitude, longitude: fix.longitude }, keepFilter);
    };
    const capture = captureLocation({ onProgress: (fix) => fix.accuracy <= 150 && take(fix) });
    handle.cancel = capture.cancel;
    request.current = handle;
    capture.promise
      .then(take)
      .catch((error: unknown) => {
        if (!handle.stale) setProblem(geoErrorMessage[error instanceof GeoError ? error.code : "unavailable"]);
      })
      .finally(() => {
        if (!handle.stale) setLocating(false);
      });
  };

  const pickPlace = (place: Place) => {
    cancelLocate();
    setProblem(null);
    choose({ kind: "place", name: place.name, latitude: place.latitude, longitude: place.longitude });
    void addRecent(place).catch(() => {});
  };

  // Do what Home asked for, or go straight to "near me" when that won't pop up a permission question.
  const arrive = useEffectEvent(async (active: () => boolean) => {
    searchMemory.intent = null;
    const asked = intent === "near";
    const permission = asked ? null : await geolocationPermission();
    await Promise.resolve(); // state changes belong after the effect, not inside it
    if (!active() || (!asked && (permission !== "granted" || searchMemory.origin || request.current))) return;
    locate(!asked);
  });
  useEffect(() => {
    let active = true;
    void arrive(() => active);
    return () => {
      active = false;
      if (request.current) {
        request.current.stale = true;
        request.current.cancel();
      }
    };
  }, []);

  const saved: Hit[] = useMemo(() => {
    const hits = favourites.map((f) => ({
      carPark: f.carPark,
      metres: origin ? distanceMeters(origin, pointOf(f.carPark)) : 0,
    }));
    return origin ? hits.sort((a, b) => a.metres - b.metres) : hits;
  }, [favourites, origin]);
  const savedIds = useMemo(() => new Set(favourites.map((f) => f.carPark.id)), [favourites]);

  const hits = useMemo(() => (filter === "saved" ? saved : (current?.hits ?? [])), [filter, saved, current]);

  const showList = wide || view === "list";
  const showMap = wide || view === "map";
  const picked = showMap ? hits.find((h) => h.carPark.id === selected) : undefined;
  const originLabel = origin ? (origin.kind === "me" ? "You" : origin.name) : "";
  const kind = filter === "all" || filter === "saved" ? "" : `${filter} `;

  const items = (list: Hit[], hover?: (id: string | null) => void) => (
    <ul className="space-y-3">
      {list.map((hit, i) => (
        <li key={hit.carPark.id} className="stagger" style={{ "--i": i % PAGE } as React.CSSProperties}>
          <CarParkItem
            carPark={hit.carPark}
            metres={origin ? hit.metres : undefined}
            highlighted={wide && selected === hit.carPark.id}
            onHover={hover}
          />
        </li>
      ))}
    </ul>
  );

  return (
    <Screen width="wide" header={<PageHeader title="Car parks" subtitle="Near you, or where you're going" />}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <PlaceSearch here={origin} onPick={pickPlace} autoFocus={intent === "search"} />
        </div>
        <button
          type="button"
          onClick={() => locate()}
          disabled={locating}
          aria-label="Car parks near me"
          aria-busy={locating || undefined}
          className="flex min-h-13 min-w-13 shrink-0 items-center justify-center gap-2 rounded-2xl bg-primary font-semibold text-white shadow-[0_10px_20px_-10px_var(--color-blue)] transition hover:bg-primary-hover active:scale-95 sm:px-4"
        >
          {locating ? <SmallSpinner className="size-5 text-white!" /> : <LocateFixed aria-hidden className="size-5" />}
          <span className="max-sm:sr-only">Near me</span>
        </button>
      </div>
      {locating && (
        <p role="status" className="sr-only">
          Finding you…
        </p>
      )}
      {problem && (
        <p role="alert" className="mt-3 animate-rise rounded-2xl bg-warning/12 px-4 py-3 text-sm ring-1 ring-warning/40">
          {problem.replace("add the floor and bay below", "search for a place instead")}
        </p>
      )}

      {!origin ? (
        <div className="mt-6 space-y-7">
          {filter !== "saved" && (
            <RecentSearches recents={recents} onPick={pickPlace} onClear={() => void clearRecents()} />
          )}
          {!ready ? (
            <CardSkeleton />
          ) : saved.length ? (
            <section>
              <h2 className="mb-3 flex items-center gap-2 px-1 font-bold tracking-tight">
                <Star aria-hidden className="size-5 text-primary" fill="currentColor" />
                Saved car parks
              </h2>
              <div className="lg:max-w-xl">{items(saved)}</div>
            </section>
          ) : (
            <EmptyState
              mood="search"
              title="Find a car park"
              action={
                <Button variant="soft" className="w-full" onClick={() => locate()} loading={locating}>
                  {!locating && <LocateFixed aria-hidden className="size-5" />}
                  {locating ? "Finding you…" : "Car parks near me"}
                </Button>
              }
            >
              Search for a mall, station or area, or use your location. Tap the star on a car park to keep it here.
            </EmptyState>
          )}
        </div>
      ) : (
        <section aria-labelledby="results-heading" className="mt-4">
          <div className="flex items-center justify-between gap-3 px-1">
            <div className="min-w-0">
              <h2 id="results-heading" className="line-clamp-2 leading-snug font-bold tracking-tight wrap-break-word lg:text-lg">
                {origin.kind === "me" ? "Near you" : `Near ${origin.name}`}
              </h2>
              <p className="text-sm text-text-secondary">
                {filter === "saved"
                  ? `${saved.length} saved`
                  : current
                    ? `${current.hits.length} ${kind}car park${current.hits.length === 1 ? "" : "s"} within ${formatDistance(current.radius)}`
                    : "Looking…"}
              </p>
            </div>
            {!wide && <Segmented view={view} onChange={setView} />}
          </div>

          <div role="group" aria-label="Filter car parks" className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 py-1.5 scrollbar-none">
            {FILTERS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-pressed={filter === id}
                onClick={() => {
                  setFilter(id);
                  setShown(PAGE);
                  setSelected(null);
                }}
                className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition active:scale-95 ${filter === id ? "bg-navy text-white shadow-raised" : "bg-card text-text ring-1 ring-border hover:text-primary hover:ring-blue/50"}`}
              >
                {Icon && <Icon aria-hidden className="size-4" />}
                {label}
              </button>
            ))}
          </div>

          <div className="mt-2 lg:grid lg:grid-cols-[minmax(0,26rem)_1fr] lg:items-start lg:gap-5">
            {showList && (
              <div aria-live="polite">
                {filter !== "saved" && !current ? (
                  failed ? (
                    <ErrorState message="Couldn't load car parks. Check your connection." onRetry={() => setAttempt((n) => n + 1)} />
                  ) : (
                    <div className="space-y-3" role="status" aria-label="Looking for car parks">
                      <CardSkeleton />
                      <CardSkeleton />
                      <CardSkeleton />
                    </div>
                  )
                ) : hits.length ? (
                  <>
                    {items(hits.slice(0, shown), wide ? setHovered : undefined)}
                    {hits.length > shown && (
                      <Button variant="secondary" className="mt-3 w-full" onClick={() => setShown((n) => n + PAGE)}>
                        Show more
                      </Button>
                    )}
                  </>
                ) : (
                  <EmptyState mood={filter === "saved" ? "sleepy" : "confused"} title={filter === "saved" ? "No saved car parks yet" : "Nothing found here"}>
                    {filter === "saved" ? "Tap the star on a car park to save it." : `No ${kind}car parks are recorded within 15 km.`}
                  </EmptyState>
                )}
              </div>
            )}

            {showMap && (
              <div className="relative lg:sticky lg:top-4">
                <CarParkMap
                  origin={origin}
                  originKind={origin.kind}
                  originLabel={originLabel}
                  hits={hits}
                  saved={savedIds}
                  selected={selected}
                  hovered={hovered}
                  bottomInset={picked ? 200 : 0}
                  onSelect={setSelected}
                  className="h-[calc(100dvh-23rem-env(safe-area-inset-bottom))] min-h-80 lg:h-[calc(100dvh-13rem)] lg:min-h-[28rem]"
                />
                <AnimatePresence>
                  {picked && (
                    <CarParkPreview
                      key={picked.carPark.id}
                      hit={picked}
                      showDistance
                      morph={!wide}
                      onClose={() => setSelected(null)}
                    />
                  )}
                </AnimatePresence>
                {!picked && hits.length > 0 && (
                  <p className="pointer-events-none absolute top-3 left-1/2 z-10 -translate-x-1/2 animate-fade rounded-full bg-navy/90 px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap text-white shadow-raised">
                    Tap a “P” to see that car park
                  </p>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      <p className="mt-6 px-1 text-xs text-text-secondary">
        Car park details are from{" "}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline hover:text-primary">
          OpenStreetMap contributors
        </a>
        {dataDate && `, updated ${formatDay(dataDate)}`}. Distances are straight lines. Prices and opening hours are often
        missing and live availability isn&apos;t published, so check the signs when you arrive.
      </p>
    </Screen>
  );
}
