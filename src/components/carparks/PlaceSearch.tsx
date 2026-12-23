"use client";

import {
  BedDouble,
  Building2,
  GraduationCap,
  Hospital,
  Landmark,
  MapPin,
  Plane,
  Search,
  ShoppingBag,
  SquareParking,
  Ticket,
  TrainFront,
  X,
} from "lucide-react";
import { useDeferredValue, useId, useMemo, useState } from "react";
import { loadPlaces, type LatLon } from "@/lib/carparks/data";
import { buildIndex, KIND_LABEL, searchPlaces, type SearchIndex } from "@/lib/carparks/search";
import type { Place, PlaceKind } from "@/lib/carparks/types";

export const PLACE_ICONS: Record<PlaceKind, typeof MapPin> = {
  area: MapPin,
  mall: ShoppingBag,
  station: TrainFront,
  airport: Plane,
  hospital: Hospital,
  campus: GraduationCap,
  sight: Landmark,
  venue: Ticket,
  hotel: BedDouble,
  building: Building2,
  carpark: SquareParking,
};

/** Preparing 35,000 names takes a moment; do it once. */
let prepared: Promise<SearchIndex[]> | null = null;
const loadSearch = () => {
  prepared ??= loadPlaces().then(buildIndex);
  prepared.catch(() => (prepared = null));
  return prepared;
};

/** "Where are you going?" — malls, stations, areas, buildings and named car parks. */
export function PlaceSearch({
  here,
  onPick,
  autoFocus,
}: {
  here: LatLon | null;
  onPick: (place: Place) => void;
  autoFocus?: boolean;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState<SearchIndex[] | null>(null);
  const [failed, setFailed] = useState(false);
  const deferred = useDeferredValue(query);
  const results = useMemo(() => (index ? searchPlaces(index, deferred, here) : []), [index, deferred, here]);
  const open = query.trim().length >= 2;

  // The list of places is only downloaded once someone starts searching.
  const prepare = () => {
    if (index) return;
    setFailed(false);
    loadSearch()
      .then(setIndex)
      .catch(() => setFailed(true));
  };

  const pick = (place: Place) => {
    setQuery("");
    (document.activeElement as HTMLElement | null)?.blur();
    onPick(place);
  };

  return (
    <form
      role="search"
      className="relative"
      onSubmit={(event) => {
        event.preventDefault();
        if (results[0]) pick(results[0]);
      }}
    >
      <label htmlFor={id} className="sr-only">
        Where are you going?
      </label>
      <Search aria-hidden className="pointer-events-none absolute top-6.5 left-4 size-5 -translate-y-1/2 text-primary" />
      <input
        id={id}
        type="text"
        value={query}
        autoFocus={autoFocus}
        onFocus={prepare}
        onChange={(event) => {
          setQuery(event.target.value);
          prepare();
        }}
        onKeyDown={(event) => event.key === "Escape" && setQuery("")}
        placeholder="Where are you going?"
        autoComplete="off"
        enterKeyHint="search"
        className="min-h-13 w-full rounded-2xl bg-card pr-12 pl-12 font-medium text-ellipsis shadow-card ring-1 ring-field transition focus:ring-blue"
      />
      {query && (
        <button
          type="button"
          onClick={() => setQuery("")}
          aria-label="Clear search"
          className="absolute top-6.5 right-1 grid size-11 -translate-y-1/2 place-items-center rounded-xl text-text-secondary transition-colors hover:text-primary"
        >
          <X aria-hidden className="size-5" />
        </button>
      )}

      {open && (
        <div className="absolute inset-x-0 top-full z-30 mt-2 max-h-[min(26rem,60dvh)] animate-rise overflow-y-auto rounded-2xl border border-border bg-card shadow-overlay">
          {failed ? (
            <p role="alert" className="px-4 py-3 text-sm text-text-secondary">
              Couldn&apos;t load the list of places. Check your connection and type again.
            </p>
          ) : !index ? (
            <p role="status" className="shimmer px-4 py-3 text-sm text-text-secondary">
              Loading places…
            </p>
          ) : results.length ? (
            <ul aria-label="Matching places" className="p-1.5">
              {results.map((place) => {
                const Icon = PLACE_ICONS[place.kind];
                return (
                  <li key={`${place.kind}-${place.name}-${place.latitude}`}>
                    <button
                      type="button"
                      onClick={() => pick(place)}
                      className="group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-blue-light focus-visible:bg-blue-light focus-visible:-outline-offset-2"
                    >
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-background text-primary group-hover:bg-card">
                        <Icon aria-hidden className="size-4.5" />
                      </span>
                      <span className="min-w-0">
                        <span className="block font-semibold">{place.name}</span>
                        <span className="block text-sm text-text-secondary">
                          {[KIND_LABEL[place.kind], place.area].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p role="status" className="px-4 py-3 text-sm text-text-secondary">
              No place matches “{query.trim()}”. Try a mall, station or area.
            </p>
          )}
        </div>
      )}
    </form>
  );
}
