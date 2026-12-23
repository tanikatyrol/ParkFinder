"use client";

import { Plus, Search } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useId, useState } from "react";
import { useNow } from "@/hooks/useNow";
import { monthHeading, sessionTitle, spotSummary } from "@/lib/format";
import type { LocalSession } from "@/lib/types";
import { PageHeader, Screen } from "../layout/Screen";
import { HistoryItem } from "../parking/HistoryItem";
import { useParking } from "../providers/ParkingProvider";
import { useVehicles } from "../vehicles/useVehicles";
import { VehicleChips } from "../vehicles/VehicleChips";
import { Button, buttonClass } from "../ui/Button";
import { cardClass } from "../ui/Card";
import { inputClass } from "../ui/ChipSelect";
import { CardSkeleton, EmptyState, ErrorState } from "../ui/States";

/** Enough to scroll through; more would mean loading hundreds of photos at once. */
const PAGE = 30;

/** `also`: the vehicle and who saved it, which can be searched for too. */
function matches(session: LocalSession, query: string, also: string) {
  const text = `${sessionTitle(session)} ${spotSummary(session)} ${session.floor} ${session.parkingBay} ${session.notes} ${also}`;
  return query
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.toLowerCase().includes(word));
}

/** Honest totals from your own records. */
function Stats({ sessions, now }: { sessions: LocalSession[]; now: number }) {
  const thisMonth = now ? sessions.filter((s) => monthHeading(s.parkedAt) === monthHeading(new Date(now).toISOString())).length : 0;
  const places = new Map<string, number>();
  for (const { parkingLocation } of sessions) {
    const place = parkingLocation.trim();
    if (place) places.set(place, (places.get(place) ?? 0) + 1);
  }
  const [favourite, visits] = [...places].sort((a, b) => b[1] - a[1])[0] ?? [];
  const tile = `${cardClass} min-w-0 p-3.5`;
  return (
    <dl className="mb-4 grid grid-cols-3 gap-3">
      <div className={tile}>
        <dt className="text-xs font-semibold text-text-secondary">All time</dt>
        <dd className="text-2xl font-extrabold text-heading">{sessions.length}</dd>
      </div>
      <div className={tile}>
        <dt className="text-xs font-semibold text-text-secondary">This month</dt>
        <dd className="text-2xl font-extrabold text-heading">{thisMonth}</dd>
      </div>
      <div className={tile}>
        <dt className="text-xs font-semibold text-text-secondary">Top spot</dt>
        {visits > 1 ? (
          <dd className="pt-1">
            <span className="block truncate text-sm font-bold text-heading">{favourite}</span>
            <span className="block text-xs text-text-secondary">{visits} visits</span>
          </dd>
        ) : (
          <dd className="text-2xl font-extrabold text-heading">–</dd>
        )}
      </div>
    </dl>
  );
}

export function HistoryView() {
  const { ready, parked, sessions, loadError, retry } = useParking();
  const { choices, several, choiceFor, savedBy } = useVehicles();
  const [vehicle, setVehicle] = useState<string | null | undefined>(undefined);
  const now = useNow();
  const searchId = useId();
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  // Typing stays quick while a long list catches up.
  const wanted = useDeferredValue(query.trim());
  // A vehicle that's gone (deleted, or no longer shared) shows everything again.
  const only = several && choices.some((c) => c.id === vehicle) ? vehicle : undefined;
  const chosen = only === undefined ? sessions : sessions.filter((s) => choiceFor(s).id === only);
  const also = (s: LocalSession) => `${choiceFor(s).name} ${choiceFor(s).plate} ${savedBy(s) ?? ""}`;
  const found = wanted ? chosen.filter((s) => matches(s, wanted, also(s))) : chosen;

  const months: { label: string; items: LocalSession[] }[] = [];
  for (const session of found.slice(0, limit)) {
    const label = monthHeading(session.parkedAt);
    if (months.at(-1)?.label !== label) months.push({ label, items: [] });
    months.at(-1)!.items.push(session);
  }

  return (
    <Screen
      header={
        <PageHeader
          title="Parking history"
          subtitle={ready && sessions.length > 0 ? `${sessions.length} saved ${sessions.length === 1 ? "spot" : "spots"}` : undefined}
        />
      }
    >
      {loadError ? (
        <ErrorState message={loadError} onRetry={retry} />
      ) : !ready ? (
        <div className="space-y-3">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : sessions.length === 0 ? (
        <EmptyState
          mood="sleepy"
          title="No parking history yet"
          className="pt-12"
          action={
            <Link href="/save" className={buttonClass("primary", "lg", "w-full")}>
              <Plus aria-hidden className="size-6" />
              Save My Parking
            </Link>
          }
        >
          Every spot you save appears here, so you can look it up again.
        </EmptyState>
      ) : (
        <>
          {several && (
            <div className="mb-4">
              <VehicleChips
                label="Show"
                hideLabel
                all="All"
                choices={choices}
                value={only}
                onChange={(next) => {
                  setVehicle(next);
                  setLimit(PAGE);
                }}
              />
            </div>
          )}
          {sessions.length > 2 && <Stats sessions={chosen} now={now} />}
          {sessions.length > 1 && (
            <div className="relative mb-4">
              <label htmlFor={searchId} className="sr-only">
                Search history
              </label>
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-link" />
              <input
                id={searchId}
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setLimit(PAGE);
                }}
                placeholder="Search place, floor or bay"
                className={`${inputClass} min-h-12 rounded-2xl! pl-12 shadow-card`}
              />
            </div>
          )}
          {months.map((month) => (
            <section key={month.label} className="mb-6">
              <h2 className="mb-2 px-1 text-xs font-bold tracking-[0.14em] text-text-secondary uppercase">{month.label}</h2>
              <ul className="space-y-3">
                {month.items.map((session, i) => (
                  <li key={session.id} className="stagger" style={{ "--i": i } as React.CSSProperties}>
                    <HistoryItem session={session} current={parked.includes(session)} now={now} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {found.length === 0 && wanted && (
            <EmptyState mood="search" title="No matches">
              Nothing matches “{wanted}”. Try a place, floor or bay.
            </EmptyState>
          )}
          {found.length === 0 && !wanted && (
            <EmptyState mood="sleepy" title="Nothing saved for this vehicle yet" />
          )}
          {found.length > limit && (
            <Button variant="secondary" className="w-full" onClick={() => setLimit((n) => n + PAGE)}>
              Show older
            </Button>
          )}
        </>
      )}
    </Screen>
  );
}
