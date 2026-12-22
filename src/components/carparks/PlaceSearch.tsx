"use client";

import { Search, X } from "lucide-react";
import { useDeferredValue, useId, useMemo, useState } from "react";
import { loadPlaces, type LatLon } from "@/lib/carparks/data";
import { buildIndex, KIND_LABEL, searchPlaces, type SearchIndex } from "@/lib/carparks/search";
import type { Place } from "@/lib/carparks/types";

/** Preparing 35,000 names takes a moment; do it once. */
let prepared: Promise<SearchIndex[]> | null = null;
const loadSearch = () => {
  prepared ??= loadPlaces().then(buildIndex);
  prepared.catch(() => (prepared = null));
  return prepared;
};

/** "Where are you going?" — malls, stations, areas, buildings and named car parks. */
export function PlaceSearch({ here, onPick }: { here: LatLon | null; onPick: (place: Place) => void }) {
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
    onPick(place);
  };

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        if (results[0]) pick(results[0]);
      }}
    >
      <label htmlFor={id} className="sr-only">
        Where are you going?
      </label>
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
        <input
          id={id}
          type="text"
          value={query}
          onFocus={prepare}
          onChange={(event) => {
            setQuery(event.target.value);
            prepare();
          }}
          onKeyDown={(event) => event.key === "Escape" && setQuery("")}
          placeholder="Where are you going?"
          autoComplete="off"
          enterKeyHint="search"
          className="min-h-13 w-full rounded-2xl bg-white pr-12 pl-12 font-medium shadow-card placeholder:text-muted"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Clear search"
            className="absolute top-1/2 right-1 grid size-11 -translate-y-1/2 place-items-center text-muted"
          >
            <X aria-hidden className="size-5" />
          </button>
        )}
      </div>

      {open && (
        <div className="mt-2 overflow-hidden rounded-2xl bg-white shadow-card">
          {failed ? (
            <p role="alert" className="px-4 py-3 text-sm text-muted">
              Couldn&apos;t load the list of places. Check your connection and type again.
            </p>
          ) : !index ? (
            <p role="status" className="px-4 py-3 text-sm text-muted">
              Loading places…
            </p>
          ) : results.length ? (
            <ul aria-label="Matching places" className="divide-y divide-line">
              {results.map((place) => (
                <li key={`${place.kind}-${place.name}-${place.latitude}`}>
                  <button type="button" onClick={() => pick(place)} className="block w-full px-4 py-2.5 text-left hover:bg-navy-50">
                    <span className="block font-semibold">{place.name}</span>
                    <span className="block text-sm text-muted">
                      {[KIND_LABEL[place.kind], place.area].filter(Boolean).join(" · ")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p role="status" className="px-4 py-3 text-sm text-muted">
              No place matches “{query.trim()}”. Try a mall, station or area.
            </p>
          )}
        </div>
      )}
    </form>
  );
}
