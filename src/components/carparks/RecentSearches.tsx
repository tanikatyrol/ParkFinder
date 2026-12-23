"use client";

import type { Place } from "@/lib/carparks/types";
import { PLACE_ICONS } from "./PlaceSearch";

/** Places searched for before, one tap to search again. */
export function RecentSearches({
  recents,
  onPick,
  onClear,
}: {
  recents: Place[];
  onPick: (place: Place) => void;
  onClear: () => void;
}) {
  if (!recents.length) return null;
  return (
    <section aria-labelledby="recent-searches">
      <div className="mb-2 flex items-center justify-between px-1">
        <h2 id="recent-searches" className="font-bold tracking-tight">
          Recent searches
        </h2>
        <button
          type="button"
          onClick={onClear}
          aria-label="Clear recent searches"
          className="-my-2 -mr-2 min-h-11 rounded-lg px-2 text-sm font-semibold text-text-secondary transition-colors hover:text-primary"
        >
          Clear
        </button>
      </div>
      <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 scrollbar-none lg:mx-0 lg:flex-wrap lg:px-0">
        {recents.map((place, i) => {
          const Icon = PLACE_ICONS[place.kind];
          return (
            <li key={`${place.name}-${place.latitude}`} className="shrink-0 stagger" style={{ "--i": i } as React.CSSProperties}>
              <button
                type="button"
                onClick={() => onPick(place)}
                className="flex min-h-11 items-center gap-2 rounded-full bg-card px-4 text-sm font-semibold shadow-card ring-1 ring-border transition hover:text-primary hover:ring-blue/50 active:scale-95"
              >
                <Icon aria-hidden className="size-4 text-primary" />
                {place.name}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
