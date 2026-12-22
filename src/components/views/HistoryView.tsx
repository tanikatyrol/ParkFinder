"use client";

import { History, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useId, useState } from "react";
import { useNow } from "@/hooks/useNow";
import { monthHeading, sessionTitle, spotSummary } from "@/lib/format";
import type { LocalSession } from "@/lib/types";
import { Screen } from "../layout/Screen";
import { HistoryItem } from "../parking/HistoryItem";
import { useParking } from "../providers/ParkingProvider";
import { Button, buttonClass } from "../ui/Button";
import { CardSkeleton, EmptyState, ErrorState } from "../ui/States";

/** Enough to scroll through; more would mean loading hundreds of photos at once. */
const PAGE = 30;

function matches(session: LocalSession, query: string) {
  const text = `${sessionTitle(session)} ${spotSummary(session)} ${session.floor} ${session.parkingBay} ${session.notes}`;
  return query
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.toLowerCase().includes(word));
}

export function HistoryView() {
  const { ready, current, sessions, loadError, retry } = useParking();
  const now = useNow();
  const searchId = useId();
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  // Typing stays quick while a long list catches up.
  const wanted = useDeferredValue(query.trim());
  const found = wanted ? sessions.filter((s) => matches(s, wanted)) : sessions;

  const months: { label: string; items: LocalSession[] }[] = [];
  for (const session of found.slice(0, limit)) {
    const label = monthHeading(session.parkedAt);
    if (months.at(-1)?.label !== label) months.push({ label, items: [] });
    months.at(-1)!.items.push(session);
  }

  return (
    <Screen
      header={
        <header className="px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-3">
          <h1 className="text-3xl font-bold tracking-tight text-navy-900">Parking history</h1>
          {ready && sessions.length > 0 && (
            <p className="text-muted">
              {sessions.length} saved {sessions.length === 1 ? "spot" : "spots"}
            </p>
          )}
        </header>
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
          icon={History}
          title="No parking history yet"
          action={
            <Link href="/save" className={buttonClass("accent", "lg", "w-full")}>
              <Plus aria-hidden className="size-6" />
              Save My Parking
            </Link>
          }
        >
          Every spot you save appears here, so you can look it up again.
        </EmptyState>
      ) : (
        <>
          {sessions.length > 1 && (
            <div className="relative mb-4">
              <label htmlFor={searchId} className="sr-only">
                Search history
              </label>
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
              <input
                id={searchId}
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setLimit(PAGE);
                }}
                placeholder="Search place, floor or bay"
                className="min-h-12 w-full rounded-2xl bg-white pr-4 pl-12 shadow-card placeholder:text-muted"
              />
            </div>
          )}
          {months.map((month) => (
            <section key={month.label} className="mb-6">
              <h2 className="mb-2 px-1 text-sm font-bold tracking-wide text-muted uppercase">{month.label}</h2>
              <ul className="space-y-3">
                {month.items.map((session) => (
                  <li key={session.id}>
                    <HistoryItem session={session} current={session.id === current?.id} now={now} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {found.length === 0 && <p className="py-8 text-center text-muted">Nothing matches “{wanted}”.</p>}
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
