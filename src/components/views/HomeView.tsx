"use client";

import { BellRing, Car, ChevronRight, CircleHelp, Download, History, LocateFixed, MapPin, MessageCircle, Plus, Search, Star, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ViewTransition } from "react";
import { useNow } from "@/hooks/useNow";
import { searchFor, searchMemory } from "@/lib/carparks/memory";
import type { Place } from "@/lib/carparks/types";
import { floorCode, formatTime, greetingFor, howLongAgo, sessionTitle } from "@/lib/format";
import { useInstall } from "@/lib/install";
import { useT } from "@/lib/i18n/store";
import { keepInvite, useKeptInvite } from "@/lib/invite";
import type { LocalSession } from "@/lib/types";
import { Logo } from "../brand/Logo";
import { Parky } from "../brand/Parky";
import { CarParkItem } from "../carparks/CarParkItem";
import { RecentSearches } from "../carparks/RecentSearches";
import { Screen } from "../layout/Screen";
import { HistoryItem, SessionThumb } from "../parking/HistoryItem";
import { KeepSpotsNotice } from "../parking/KeepSpotsNotice";
import { QuickSave } from "../parking/QuickSave";
import { ReadAloudButton } from "../parking/ReadAloudButton";
import { WhatsAppAction } from "../parking/ShareActions";
import { useParking } from "../providers/ParkingProvider";
import { Button, buttonClass } from "../ui/Button";
import { cardClass } from "../ui/Card";
import { Sheet } from "../ui/Sheet";
import { CardSkeleton, ErrorState } from "../ui/States";
import { useVehicles } from "../vehicles/useVehicles";
import { SyncPill } from "./SyncPill";

/** Someone opened an invite link, then signed in or confirmed their email. */
function InviteCard() {
  const t = useT();
  return (
    <section aria-label={t("home.inviteAria")} className="rounded-card border border-blue/30 bg-blue-light p-4">
      <p className="flex items-center gap-2.5 font-bold">
        <Users aria-hidden className="size-5 shrink-0 text-link" />
        {t("home.inviteTitle")}
      </p>
      <div className="mt-3 flex gap-2">
        <Link href="/join" className={buttonClass("primary", "sm", "flex-1")}>
          {t("home.seeInvite")}
        </Link>
        <Button variant="ghost" size="sm" onClick={() => keepInvite(null)}>
          {t("home.notNow")}
        </Button>
      </div>
    </section>
  );
}

/**
 * The parked car, and the way back to it. Two big buttons, so there's no
 * doubt what to press: find it, or tell the family where it is.
 */
function CurrentCard({ session, now }: { session: LocalSession; now: number }) {
  const t = useT();
  const { several, nameFor, savedBy } = useVehicles();
  const by = savedBy(session);
  const car = nameFor(session);
  const label = [car ?? t("home.parkedNow"), by && t("home.savedBy", { by })].filter(Boolean).join(" · ");
  const tiles = [
    { label: t("home.floor"), value: floorCode(session.floor), spoken: session.floor },
    { label: t("home.bay"), value: session.parkingBay || "–", spoken: session.parkingBay },
    ...(session.parkingZone ? [{ label: t("home.zone"), value: session.parkingZone, spoken: session.parkingZone }] : []),
  ];
  return (
    <ViewTransition name={`spot-${session.id}`} share="morph" default="none">
      <article className="animate-rise overflow-hidden rounded-card bg-navy p-4 text-white shadow-overlay">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1 px-1">
            <p className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-sm font-bold">
              <span aria-hidden className="size-2 shrink-0 animate-pulse rounded-full bg-success" />
              <span className="truncate">{label}</span>
            </p>
            <h2 className="mt-2 text-2xl leading-snug font-extrabold wrap-break-word">{sessionTitle(session)}</h2>
            <p className="mt-0.5 text-base text-navy-muted">
              {t(by ? "home.parkedOther" : "home.parkedOwn", { ago: howLongAgo(session.parkedAt, now) })}
            </p>
          </div>
          {session.photos.length ? (
            <SessionThumb session={session} className="size-20 ring-2 ring-white/20" />
          ) : (
            <Parky mood="guide" className="h-22 w-24 shrink-0 max-[22rem]:hidden" />
          )}
        </div>
        <dl className={`mt-3 grid gap-2 ${tiles.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
          {tiles.map((tile) => (
            <div key={tile.label} className="min-w-0 rounded-2xl bg-white/10 px-2 py-3 text-center">
              <dt className="text-xs font-bold tracking-[0.14em] text-navy-muted uppercase">{tile.label}</dt>
              <dd className={`leading-tight font-extrabold wrap-break-word ${tile.value.length > 4 ? "text-xl leading-8" : "text-4xl"}`}>
                {tile.value}
              </dd>
            </div>
          ))}
        </dl>
        {session.remindAt && (
          <p className="mt-3 flex items-center gap-2 px-1 font-semibold">
            <BellRing aria-hidden className="size-5 shrink-0" />
            {t("home.reminderAt", { time: formatTime(session.remindAt) })}
          </p>
        )}
        <div className="mt-3 grid gap-2.5">
          <Link href={`/find?id=${session.id}`} className="group block">
            <span className="flex min-h-16 items-center justify-center gap-2.5 rounded-2xl bg-primary text-xl font-extrabold transition-colors group-hover:bg-primary-hover">
              <Car aria-hidden className="size-7" />
              {several && car ? t("home.findCar", { car }) : t("home.findMyCar")}
            </span>
          </Link>
          <div className="grid grid-cols-[1fr_auto] gap-2.5">
            <WhatsAppAction session={session} tone="onNavy" />
            <ReadAloudButton session={session} own={!by} tone="onNavy" />
          </div>
        </div>
      </article>
    </ViewTransition>
  );
}

function SaveCard({ primary }: { primary: boolean }) {
  const t = useT();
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
        <span className="block text-xl font-bold tracking-tight">{t("home.saveWithPhotos")}</span>
        <span className={`block text-sm ${primary ? "" : "text-text-secondary"}`}>
          {t("home.saveDetail")}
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
  const t = useT();
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-13 w-full items-center gap-3 rounded-2xl bg-card px-4 text-left font-medium text-text-secondary shadow-raised ring-1 ring-field transition hover:ring-blue active:scale-[0.99] ${className}`}
    >
      <Search aria-hidden className="size-5 text-link" />
      {t("home.whereGoing")}
    </button>
  );
}

function QuickActions({ saved, onNear, onSaved }: { saved: number; onNear: () => void; onSaved: () => void }) {
  const t = useT();
  const tile = `${cardClass} flex min-h-22 flex-col items-center justify-center gap-2 px-2 text-sm font-semibold transition duration-200 hover:border-blue/40 hover:shadow-raised active:scale-95`;
  const icon = "grid size-10 place-items-center rounded-full bg-blue-light text-link";
  return (
    <ul className="grid grid-cols-3 gap-3">
      <li>
        <button type="button" onClick={onNear} className={`${tile} w-full`}>
          <span className={icon}>
            <LocateFixed aria-hidden className="size-5" />
          </span>
          {t("home.nearMe")}
        </button>
      </li>
      <li>
        <button type="button" onClick={onSaved} className={`${tile} w-full`}>
          <span className={icon}>
            <Star aria-hidden className="size-5" />
          </span>
          {saved ? t("home.savedCount", { n: saved }) : t("home.saved")}
        </button>
      </li>
      <li>
        <Link href="/history" className={tile}>
          <span className={icon}>
            <History aria-hidden className="size-5" />
          </span>
          {t("home.history")}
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

/** Three plain steps, for anyone who isn't sure what to do. */
function HowItWorks({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const steps = [
    { icon: MapPin, title: t("home.step1Title"), text: t("home.step1Text") },
    { icon: Car, title: t("home.step2Title"), text: t("home.step2Text") },
    { icon: MessageCircle, title: t("home.step3Title"), text: t("home.step3Text") },
  ];
  return (
    <Sheet open={open} onClose={onClose} title={t("settings.howTitle")}>
      <ol className="space-y-4">
        {steps.map((step, i) => (
          <li key={step.title} className="flex gap-3.5">
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-blue-light text-link">
              <step.icon aria-hidden className="size-6" />
            </span>
            <span className="min-w-0">
              <span className="block text-lg font-bold">
                {i + 1}. {step.title}
              </span>
              <span className="block text-text-secondary">{step.text}</span>
            </span>
          </li>
        ))}
      </ol>
      <Button variant="primary" size="lg" className="mt-5 w-full" onClick={onClose}>
        {t("home.gotIt")}
      </Button>
    </Sheet>
  );
}

function HelpButton({ onClick }: { onClick: () => void }) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl text-base font-bold text-link transition hover:bg-blue-light active:scale-[0.98]"
    >
      <CircleHelp aria-hidden className="size-5" />
      {t("home.howDoIUse")}
    </button>
  );
}

export function HomeView() {
  const t = useT();
  const { ready, current, parked, sessions, sharing, favourites, recents, clearRecents, account, loadError, retry } =
    useParking();
  const invite = useKeptInvite();
  const now = useNow();
  const router = useRouter();
  const { canPrompt, install } = useInstall();
  const [help, setHelp] = useState(false);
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
    ? t("common.neverForget")
    : others.length
      ? t("home.headlineMany")
      : t("home.headlineOne");
  const quickActions = (
    <QuickActions saved={favourites.length} onNear={() => openCarParks("near")} onSaved={() => openCarParks("saved")} />
  );
  // The greeting sits on its own once a car is parked; before that it shares a card with the headline.
  const hello = (
    <div className="px-1">
      <p className="min-h-6 font-semibold text-text-secondary">{greeting}</p>
      <h1 className="text-2xl leading-tight font-extrabold tracking-tight">{headline}</h1>
    </div>
  );
  const welcome = (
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
    </section>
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
                aria-label={t("home.yourAccount")}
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

          {/* A car is parked: finding it comes first, then saving a new spot. */}
          {!ready ? (
            <>
              {welcome}
              {!loadError && <CardSkeleton className="h-24" />}
            </>
          ) : current ? (
            <>
              {hello}
              <CurrentCard session={current} now={now} />
              {others.length > 0 && (
                <ul aria-label={t("home.alsoParked")} className="space-y-3">
                  {others.map((session) => (
                    <li key={session.id}>
                      <HistoryItem session={session} current now={now} />
                    </li>
                  ))}
                </ul>
              )}
              <QuickSave />
              <SaveCard primary={false} />
            </>
          ) : (
            <>
              {welcome}
              <QuickSave />
              <SaveCard primary={false} />
              <SearchBar onClick={() => openCarParks("search")} />
              {quickActions}
            </>
          )}

          {!sessions.length && ready && <KeepSpotsNotice />}
          <HelpButton onClick={() => setHelp(true)} />
          <HowItWorks open={help} onClose={() => setHelp(false)} />

      {sessions.length > 0 && <KeepSpotsNotice />}
        </div>

        <div className="mt-7 space-y-6 lg:mt-0">
          <RecentSearches recents={recents} onPick={searchAgain} onClear={() => void clearRecents()} />

          {favourites.length > 0 && (
            <section>
              <SectionHeading
                action={
                  <button type="button" onClick={() => openCarParks("saved")} className={seeAll}>
                    {t("home.seeAll")}
                  </button>
                }
              >
                {t("home.savedCarParks")}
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
                    {t("home.seeAll")}
                  </Link>
                )
              }
            >
              {t("home.recentHistory")}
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
                {t("home.pastSpots")}
              </p>
            )}
          </section>

          {canPrompt && (
            <div className={`${cardClass} flex items-center gap-3 p-4`}>
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-blue-light text-link">
                <Download aria-hidden className="size-5" />
              </span>
              <p className="flex-1 text-sm font-semibold">{t("home.addToHome")}</p>
              <Button variant="soft" size="sm" onClick={() => void install()}>
                {t("home.install")}
              </Button>
            </div>
          )}
        </div>
      </div>
    </Screen>
  );
}
