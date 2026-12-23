"use client";

import { BellRing, Car, ChevronRight, Download, History, LocateFixed, Plus, Search, Star, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ViewTransition } from "react";
import { useNow } from "@/hooks/useNow";
import { searchFor, searchMemory } from "@/lib/carparks/memory";
import type { Place } from "@/lib/carparks/types";
import { floorCode, formatTime, greetingFor, parkedAgoSentence, sessionTitle } from "@/lib/format";
import { useInstall } from "@/lib/install";
import { keepInvite, useKeptInvite } from "@/lib/invite";
import type { LocalSession } from "@/lib/types";
import { Logo } from "../brand/Logo";
import { Parky } from "../brand/Parky";
import { CarParkItem } from "../carparks/CarParkItem";
import { RecentSearches } from "../carparks/RecentSearches";
import { Screen } from "../layout/Screen";
import { HistoryItem, SessionThumb } from "../parking/HistoryItem";
import { KeepSpotsNotice } from "../parking/KeepSpotsNotice";
import { useParking } from "../providers/ParkingProvider";
import { Button, buttonClass } from "../ui/Button";
import { cardClass } from "../ui/Card";
import { CardSkeleton, ErrorState } from "../ui/States";
import { useVehicles } from "../vehicles/useVehicles";
import { SyncPill } from "./SyncPill";

/** Someone opened an invite link, then signed in or confirmed their email. */
function InviteCard() {
  return (
    <section aria-label="Invitation" className="rounded-card border border-blue/30 bg-blue-light p-4">
      <p className="flex items-center gap-2.5 font-bold">
        <Users aria-hidden className="size-5 shrink-0 text-link" />
        You&apos;re invited to share a car
      </p>
      <div className="mt-3 flex gap-2">
        <Link href="/join" className={buttonClass("primary", "sm", "flex-1")}>
          See the invite
        </Link>
        <Button variant="ghost" size="sm" onClick={() => keepInvite(null)}>
          Not now
        </Button>
      </div>
    </section>
  );
}

/** The parked car, and the way back to it. The whole card opens it. */
function CurrentCard({ session, now }: { session: LocalSession; now: number }) {
  const { several, nameFor, savedBy } = useVehicles();
  const by = savedBy(session);
  const label = [nameFor(session) ?? "Parked now", by && `by ${by}`].filter(Boolean).join(" · ");
  const spot = [
    ["Floor", floorCode(session.floor)],
    ["Bay", session.parkingBay || "–"],
    ["Zone", session.parkingZone || "–"],
  ];
  return (
    <ViewTransition name={`spot-${session.id}`} share="morph" default="none">
      <article className="relative animate-rise overflow-hidden rounded-card bg-navy p-4 text-white shadow-overlay">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1 px-1">
            <p className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-xs font-bold">
              <span aria-hidden className="size-2 shrink-0 animate-pulse rounded-full bg-success" />
              <span className="truncate">{label}</span>
            </p>
            <h2 className="mt-2 line-clamp-2 text-xl leading-snug font-extrabold wrap-break-word">{sessionTitle(session)}</h2>
            <p className="mt-0.5 text-sm text-navy-muted">{parkedAgoSentence(session.parkedAt, now, { own: !by, several })}</p>
          </div>
          {session.photos.length ? (
            <SessionThumb session={session} className="size-20 ring-2 ring-white/20" />
          ) : (
            <Parky mood="guide" className="h-22 w-24 shrink-0" />
          )}
        </div>
        <dl className="mt-3 grid grid-cols-3 gap-2">
          {spot.map(([label, value]) => (
            <div key={label} className="min-w-0 rounded-2xl bg-white/10 px-2 py-2.5 text-center">
              <dt className="text-[0.65rem] font-bold tracking-[0.16em] text-navy-muted uppercase">{label}</dt>
              <dd className={`leading-tight font-extrabold wrap-break-word ${value.length > 4 ? "text-base leading-7" : "text-2xl"}`}>{value}</dd>
            </div>
          ))}
        </dl>
        {session.remindAt && (
          <p className="mt-3 flex items-center gap-2 px-1 text-sm font-semibold">
            <BellRing aria-hidden className="size-4" />
            Reminder at {formatTime(session.remindAt)}
          </p>
        )}
        <Link href={`/find?id=${session.id}`} className="group mt-3 block after:absolute after:inset-0">
          <span className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-primary text-lg font-bold transition-colors group-hover:bg-primary-hover">
            <Car aria-hidden className="size-6" />
            Find My Car
          </span>
        </Link>
      </article>
    </ViewTransition>
  );
}

function SaveCard({ primary }: { primary: boolean }) {
  return (
    <Link
      href="/save"
      className={`group flex min-h-24 items-center gap-4 rounded-card p-4 transition duration-200 active:scale-[0.98] ${primary ? "bg-primary text-white shadow-[0_18px_34px_-18px_var(--color-blue)] hover:bg-primary-hover" : `${cardClass} hover:border-blue/40 hover:shadow-raised`}`}
    >
      <span
        className={`grid size-14 shrink-0 place-items-center rounded-2xl transition-transform group-hover:scale-105 ${primary ? "bg-white text-primary" : "bg-blue-light text-link"}`}
      >
        <Plus aria-hidden className="size-8" strokeWidth={2.4} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xl font-bold tracking-tight">Save My Parking</span>
        <span className={`block text-sm ${primary ? "" : "text-text-secondary"}`}>
          {primary ? "Takes about 10 seconds" : "Parked somewhere new"}
        </span>
      </span>
      <ChevronRight
        aria-hidden
        className={`size-6 shrink-0 transition-transform group-hover:translate-x-1 ${primary ? "text-white/80" : "text-secondary"}`}
      />
    </Link>
  );
}

function SearchBar({ onClick, className = "" }: { onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-13 w-full items-center gap-3 rounded-2xl bg-card px-4 text-left font-medium text-text-secondary shadow-raised ring-1 ring-field transition hover:ring-blue active:scale-[0.99] ${className}`}
    >
      <Search aria-hidden className="size-5 text-link" />
      Where are you going?
    </button>
  );
}

function QuickActions({ saved, onNear, onSaved }: { saved: number; onNear: () => void; onSaved: () => void }) {
  const tile = `${cardClass} flex min-h-22 flex-col items-center justify-center gap-2 px-2 text-sm font-semibold transition duration-200 hover:border-blue/40 hover:shadow-raised active:scale-95`;
  const icon = "grid size-10 place-items-center rounded-full bg-blue-light text-link";
  return (
    <ul className="grid grid-cols-3 gap-3">
      <li>
        <button type="button" onClick={onNear} className={`${tile} w-full`}>
          <span className={icon}>
            <LocateFixed aria-hidden className="size-5" />
          </span>
          Near me
        </button>
      </li>
      <li>
        <button type="button" onClick={onSaved} className={`${tile} w-full`}>
          <span className={icon}>
            <Star aria-hidden className="size-5" />
          </span>
          Saved{saved ? ` (${saved})` : ""}
        </button>
      </li>
      <li>
        <Link href="/history" className={tile}>
          <span className={icon}>
            <History aria-hidden className="size-5" />
          </span>
          History
        </Link>
      </li>
    </ul>
  );
}

function SectionHeading({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between px-1">
      <h2 className="font-bold tracking-tight">{children}</h2>
      {action}
    </div>
  );
}

const seeAll =
  "-my-2 -mr-2 inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold text-link hover:text-link-hover";

export function HomeView() {
  const { ready, current, parked, sessions, sharing, favourites, recents, clearRecents, account, loadError, retry } =
    useParking();
  const invite = useKeptInvite();
  const now = useNow();
  const router = useRouter();
  const { canPrompt, install } = useInstall();
  const others = parked.slice(1);
  const recent = sessions.filter((s) => !parked.includes(s)).slice(0, 3);

  const openCarParks = (intent: "search" | "near" | "saved") => {
    searchMemory.intent = intent;
    router.push("/parking");
  };
  const searchAgain = (place: Place) => {
    searchFor(place);
    router.push("/parking");
  };

  const greeting = now ? greetingFor(new Date(now).getHours()) : "";
  const headline = !current
    ? "Never forget where you parked."
    : others.length
      ? "Your vehicles are saved. Find them any time."
      : "Your car is saved. Find it any time.";
  const quickActions = (
    <QuickActions saved={favourites.length} onNear={() => openCarParks("near")} onSaved={() => openCarParks("saved")} />
  );

  return (
    <Screen
      width="wide"
      header={
        <header className="flex items-center justify-between gap-3 px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-2 lg:pt-6">
          <span className="lg:invisible">
            <Logo />
          </span>
          <div className="flex items-center gap-2">
            <SyncPill />
            {account.status === "signed-in" && (
              <Link
                href="/settings"
                aria-label="Your account"
                className="grid size-11 place-items-center rounded-full bg-navy text-lg font-bold text-white uppercase ring-2 ring-card transition hover:scale-105"
              >
                {(account.email ?? "P").slice(0, 1)}
              </Link>
            )}
          </div>
        </header>
      }
    >
      {loadError && <ErrorState message={loadError} onRetry={retry} />}

      <div className="pt-1 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:items-start lg:gap-6">
        <div className="space-y-4">
          {invite && sharing && <InviteCard />}
          {current ? (
            <div className="px-1">
              <p className="min-h-6 font-semibold text-text-secondary">{greeting}</p>
              <h1 className="text-2xl leading-tight font-extrabold tracking-tight">{headline}</h1>
            </div>
          ) : (
            <section className="rounded-card border border-blue/15 bg-linear-to-br from-blue-light via-blue-light to-card p-4">
              <div className="flex items-end gap-1">
                <div className="min-w-0 flex-1 self-center px-1">
                  <p className="min-h-6 font-semibold text-text-secondary">{greeting}</p>
                  <h1 className="text-[clamp(1.3rem,6vw,1.65rem)] leading-[1.15] font-extrabold tracking-tight text-heading lg:text-4xl">
                    {headline}
                  </h1>
                </div>
                <Parky mood="welcome" className="-mr-3 -mb-3 h-auto w-[26vw] max-w-36 shrink-0 max-[22rem]:hidden lg:w-48 lg:max-w-48" />
              </div>
              <SearchBar className="relative mt-2" onClick={() => openCarParks("search")} />
            </section>
          )}

          {!sessions.length && <KeepSpotsNotice />}

          {!ready ? (
            !loadError && <CardSkeleton className="h-24" />
          ) : current ? (
            <>
              <CurrentCard session={current} now={now} />
              {others.length > 0 && (
                <ul aria-label="Also parked" className="space-y-3">
                  {others.map((session) => (
                    <li key={session.id}>
                      <HistoryItem session={session} current now={now} />
                    </li>
                  ))}
                </ul>
              )}
              <SearchBar onClick={() => openCarParks("search")} />
              {quickActions}
              <SaveCard primary={false} />
            </>
          ) : (
            <>
              <SaveCard primary />
              {quickActions}
            </>
          )}

          {sessions.length > 0 && <KeepSpotsNotice />}
        </div>

        <div className="mt-7 space-y-6 lg:mt-0">
          <RecentSearches recents={recents} onPick={searchAgain} onClear={() => void clearRecents()} />

          {favourites.length > 0 && (
            <section>
              <SectionHeading
                action={
                  <button type="button" onClick={() => openCarParks("saved")} className={seeAll}>
                    See all
                  </button>
                }
              >
                Saved car parks
              </SectionHeading>
              <ul className="space-y-3">
                {favourites.slice(0, 2).map((f) => (
                  <li key={f.carPark.id}>
                    <CarParkItem carPark={f.carPark} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <SectionHeading
              action={
                recent.length > 0 && (
                  <Link href="/history" className={seeAll}>
                    See all
                  </Link>
                )
              }
            >
              Recent history
            </SectionHeading>
            {!ready ? (
              <CardSkeleton />
            ) : recent.length ? (
              <ul className="space-y-3">
                {recent.map((session, i) => (
                  <li key={session.id} className="stagger" style={{ "--i": i } as React.CSSProperties}>
                    <HistoryItem session={session} now={now} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className={`${cardClass} flex items-center gap-3 p-3 pr-4 text-sm text-text-secondary`}>
                <Parky mood="sleepy" className="h-16 w-18 shrink-0" />
                Past parking spots will appear here.
              </p>
            )}
          </section>

          {canPrompt && (
            <div className={`${cardClass} flex items-center gap-3 p-4`}>
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-blue-light text-link">
                <Download aria-hidden className="size-5" />
              </span>
              <p className="flex-1 text-sm font-semibold">Add ParkFinder to your home screen</p>
              <Button variant="soft" size="sm" onClick={() => void install()}>
                Install
              </Button>
            </div>
          )}
        </div>
      </div>
    </Screen>
  );
}
