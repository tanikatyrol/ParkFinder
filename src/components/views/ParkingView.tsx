"use client";

import { CircleParking, List, LocateFixed, Map as MapIcon, SearchX, Star } from "lucide-react";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { findNearby, loadIndex, pointOf, type Hit } from "@/lib/carparks/data";
import { formatDay, formatDistance, isCovered } from "@/lib/carparks/describe";
import { originKey, searchMemory, type Filter, type Origin } from "@/lib/carparks/memory";
import type { CarPark } from "@/lib/carparks/types";
import { captureLocation, distanceMeters, GeoError, geoErrorMessage, geolocationPermission } from "@/lib/geo";
import { CarParkItem } from "../carparks/CarParkItem";
import { CarParkMap } from "../carparks/CarParkMap";
import { PlaceSearch } from "../carparks/PlaceSearch";
import { PageHeader, Screen } from "../layout/Screen";
import { useParking } from "../providers/ParkingProvider";
import { Button } from "../ui/Button";
import { CardSkeleton, EmptyState, ErrorState } from "../ui/States";

const PAGE = 20;

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "free", label: "Free" },
  { id: "covered", label: "Covered" },
  { id: "saved", label: "Saved" },
];

const WANTED: Record<Exclude<Filter, "saved">, (carPark: CarPark) => boolean> = {
  all: () => true,
  free: (carPark) => carPark.fee === "no",
  covered: isCovered,
};

function NearMeButton({ onClick, loading }: { onClick: () => void; loading: boolean }) {
  return (
    <Button variant="soft" className="w-full" onClick={onClick} loading={loading}>
      {!loading && <LocateFixed aria-hidden className="size-5" />}
      {loading ? "Finding you…" : "Car parks near me"}
    </Button>
  );
}

function Segmented({ view, onChange }: { view: "list" | "map"; onChange: (view: "list" | "map") => void }) {
  return (
    <div role="group" aria-label="Show results as" className="flex shrink-0 rounded-xl border border-border bg-card p-1">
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
          className={`flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition-colors ${view === id ? "bg-primary text-on-primary" : "text-text-secondary hover:text-primary"}`}
        >
          <Icon aria-hidden className="size-4" />
          {label}
        </button>
      ))}
    </div>
  );
}

export function ParkingView() {
  const { favourites, ready } = useParking();
  const wide = useMediaQuery("(min-width: 64rem)");
  const [origin, setOrigin] = useState<Origin | null>(searchMemory.origin);
  const [results, setResults] = useState(searchMemory.results);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>(searchMemory.filter);
  const [view, setView] = useState(searchMemory.view);
  const [shown, setShown] = useState(searchMemory.shown);
  const [selected, setSelected] = useState<string | null>(null);
  const pickedCard = useRef<HTMLDivElement>(null);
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

  const choose = (next: Origin) => {
    setOrigin(next);
    setShown(PAGE);
    setSelected(null);
    if (filter === "saved") setFilter("all");
  };

  const locate = () => {
    cancelLocate();
    setProblem(null);
    setLocating(true);
    let used: { latitude: number; longitude: number } | null = null;
    const handle = { cancel: () => {}, stale: false };
    const take = (fix: { latitude: number; longitude: number }) => {
      // Small corrections aren't worth reshuffling the list for.
      if (handle.stale || (used && distanceMeters(used, fix) < 75)) return;
      used = fix;
      choose({ kind: "me", latitude: fix.latitude, longitude: fix.longitude });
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

  // Go straight to "near me" when that won't pop up a permission question.
  const autoLocate = useEffectEvent((active: () => boolean) => {
    void geolocationPermission().then((state) => {
      if (state === "granted" && active() && !searchMemory.origin && !request.current) locate();
    });
  });
  useEffect(() => {
    let active = true;
    autoLocate(() => active);
    return () => {
      active = false;
      if (request.current) {
        request.current.stale = true;
        request.current.cancel();
      }
    };
  }, []);

  // On a phone the tapped car park's card is below the map: bring it into view.
  useEffect(() => {
    if (selected) pickedCard.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selected]);

  const saved: Hit[] = useMemo(() => {
    const hits = favourites.map((f) => ({
      carPark: f.carPark,
      metres: origin ? distanceMeters(origin, pointOf(f.carPark)) : 0,
    }));
    return origin ? hits.sort((a, b) => a.metres - b.metres) : hits;
  }, [favourites, origin]);

  const hits = useMemo(() => (filter === "saved" ? saved : (current?.hits ?? [])), [filter, saved, current]);

  const showList = wide || view === "list";
  const showMap = wide || view === "map";
  const picked = hits.find((h) => h.carPark.id === selected);
  const originLabel = origin ? (origin.kind === "me" ? "You" : origin.name) : "";

  const items = (list: Hit[]) => (
    <ul className="space-y-3">
      {list.map((hit) => (
        <li key={hit.carPark.id}>
          <CarParkItem carPark={hit.carPark} metres={origin ? hit.metres : undefined} />
        </li>
      ))}
    </ul>
  );

  return (
    <Screen width="wide" header={<PageHeader title="Car parks" subtitle="Near you, or where you're going" />}>
      <div className="space-y-3 lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start lg:gap-3 lg:space-y-0">
        <PlaceSearch
          here={origin}
          onPick={(place) => {
            cancelLocate();
            setProblem(null);
            choose({ kind: "place", name: place.name, latitude: place.latitude, longitude: place.longitude });
          }}
        />
        <NearMeButton onClick={locate} loading={locating} />
      </div>
      {problem && (
        <p role="alert" className="mt-3 rounded-2xl bg-warning/10 px-4 py-3 text-sm ring-1 ring-warning/30">
          {problem.replace("add the floor and bay below", "search for a place instead")}
        </p>
      )}

      {!origin ? (
        !ready ? (
          <div className="mt-6">
            <CardSkeleton />
          </div>
        ) : saved.length ? (
          <section className="mt-6">
            <h2 className="mb-3 flex items-center gap-2 px-1 text-lg font-bold tracking-tight">
              <Star aria-hidden className="size-5 text-primary" fill="currentColor" />
              Saved car parks
            </h2>
            {items(saved)}
          </section>
        ) : (
          <EmptyState icon={CircleParking} title="Find a car park">
            Search for a mall, station or area, or use your location. Tap the star on a car park to keep it here.
          </EmptyState>
        )
      ) : (
        <section aria-labelledby="results-heading" className="mt-5">
          <div className="flex items-center justify-between gap-3 px-1">
            <h2 id="results-heading" className="min-w-0 text-lg leading-snug font-bold tracking-tight">
              {origin.kind === "me" ? "Near you" : `Near ${origin.name}`}
            </h2>
            {!wide && <Segmented view={view} onChange={setView} />}
          </div>

          <div role="group" aria-label="Filter car parks" className="-mx-4 mt-1.5 flex gap-2 overflow-x-auto px-4 py-1.5">
            {FILTERS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={filter === id}
                onClick={() => {
                  setFilter(id);
                  setShown(PAGE);
                  setSelected(null);
                }}
                className={`min-h-11 shrink-0 rounded-full border px-4 text-sm font-semibold transition-colors ${filter === id ? "border-primary bg-primary text-on-primary" : "border-border bg-card hover:border-primary/60 hover:text-primary"}`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="mt-1.5 lg:grid lg:grid-cols-[minmax(0,26rem)_1fr] lg:items-start lg:gap-5">
            {showList && (
              <div aria-live="polite">
                {filter !== "saved" && !current ? (
                  failed ? (
                    <ErrorState message="Couldn't load car parks. Check your connection." onRetry={() => setAttempt((n) => n + 1)} />
                  ) : (
                    <div className="space-y-3" role="status" aria-label="Looking for car parks">
                      <CardSkeleton />
                      <CardSkeleton />
                    </div>
                  )
                ) : hits.length ? (
                  <>
                    {items(hits.slice(0, shown))}
                    {hits.length > shown && (
                      <Button variant="secondary" className="mt-3 w-full" onClick={() => setShown((n) => n + PAGE)}>
                        Show more
                      </Button>
                    )}
                  </>
                ) : (
                  <EmptyState icon={SearchX} title={filter === "saved" ? "No saved car parks yet" : "Nothing found here"}>
                    {filter === "saved"
                      ? "Tap the star on a car park to save it."
                      : `No ${filter === "all" ? "" : `${filter} `}car parks are recorded within 15 km.`}
                  </EmptyState>
                )}
              </div>
            )}

            {showMap && (
              <div className="lg:sticky lg:top-4">
                <CarParkMap
                  origin={origin}
                  originLabel={originLabel}
                  hits={hits}
                  selected={selected}
                  onSelect={setSelected}
                  className="h-[55dvh] min-h-72 lg:h-[calc(100dvh-17rem)] lg:min-h-96"
                />
                {picked ? (
                  <div ref={pickedCard} className="mt-3 scroll-mb-24">
                    <CarParkItem carPark={picked.carPark} metres={picked.metres} highlighted />
                  </div>
                ) : (
                  !wide && <p className="mt-3 text-center text-sm text-text-secondary">Tap a “P” to see that car park.</p>
                )}
              </div>
            )}
          </div>

          {current && current.hits.length > 0 && showList && (
            <p className="mt-3 px-1 text-sm text-text-secondary">
              {current.hits.length} {filter === "all" ? "" : `${filter} `}car park{current.hits.length === 1 ? "" : "s"} within{" "}
              {formatDistance(current.radius)} in a straight line.
            </p>
          )}
        </section>
      )}

      <p className="mt-6 px-1 text-xs text-text-secondary">
        Car park details are from{" "}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline hover:text-primary">
          OpenStreetMap contributors
        </a>
        {dataDate && `, updated ${formatDay(dataDate)}`}. Prices and opening hours are often missing and live availability
        isn&apos;t published, so check the signs when you arrive.
      </p>
    </Screen>
  );
}
