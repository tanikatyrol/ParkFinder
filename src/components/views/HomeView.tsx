"use client";

import { BellRing, Car, ChevronRight, CircleParking, Download, History, Plus, Search, Settings } from "lucide-react";
import Link from "next/link";
import { useNow } from "@/hooks/useNow";
import { useInstall } from "@/lib/install";
import { formatTime, greetingFor, parkedAgoSentence, sessionTitle } from "@/lib/format";
import type { LocalSession } from "@/lib/types";
import { Logo } from "../brand/Logo";
import { Screen } from "../layout/Screen";
import { HistoryItem, SessionThumb } from "../parking/HistoryItem";
import { KeepSpotsNotice } from "../parking/KeepSpotsNotice";
import { SpotBadges } from "../parking/SpotTiles";
import { useParking } from "../providers/ParkingProvider";
import { Button } from "../ui/Button";
import { CardSkeleton, ErrorState } from "../ui/States";
import { SyncPill } from "./SyncPill";

function BigButton({
  href,
  icon: Icon,
  title,
  subtitle,
  tone,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  title: string;
  subtitle: string;
  tone: "accent" | "plain";
}) {
  const accent = tone === "accent";
  return (
    <Link
      href={href}
      className={`flex min-h-26 items-center gap-4 rounded-[1.75rem] border p-5 transition duration-200 active:scale-[0.98] ${accent ? "border-primary bg-primary text-on-primary hover:bg-primary-hover" : "border-border-subtle bg-card hover:border-primary/60"}`}
    >
      <span className={`grid size-16 shrink-0 place-items-center rounded-2xl ${accent ? "bg-black/10" : "bg-primary/10 text-primary"}`}>
        <Icon aria-hidden className="size-8.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xl font-bold tracking-tight">{title}</span>
        <span className={`block text-sm ${accent ? "text-on-primary" : "text-text-secondary"}`}>{subtitle}</span>
      </span>
      <ChevronRight aria-hidden className={`size-6 shrink-0 ${accent ? "text-on-primary/60" : "text-text-muted"}`} />
    </Link>
  );
}

/** The parked car, and the way back to it. */
function CurrentCard({ session, now }: { session: LocalSession; now: number }) {
  return (
    <Link href="/find" className="group block rounded-[1.75rem] border border-primary/45 bg-card p-4 transition hover:border-border-highlight active:scale-[0.99]">
      <span className="flex items-center gap-4">
        <SessionThumb session={session} className="size-24" />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-lg leading-snug font-bold">{sessionTitle(session)}</span>
          <span className="mt-1.5 block">
            <SpotBadges floor={session.floor} zone={session.parkingZone} bay={session.parkingBay} large />
          </span>
        </span>
      </span>
      <span className="mt-3 block text-[0.95rem] font-medium text-text-secondary">
        {parkedAgoSentence(session.parkedAt, now)}
        {session.remindAt && (
          <span className="mt-1 flex items-center gap-1.5">
            <BellRing aria-hidden className="size-4 text-primary" />
            Reminder at {formatTime(session.remindAt)}
          </span>
        )}
      </span>
      <span className="mt-4 flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-primary text-lg font-bold text-on-primary transition-colors group-hover:bg-primary-hover">
        <Car aria-hidden className="size-6" />
        Find My Car
      </span>
    </Link>
  );
}

function SectionHeading({ children, href }: { children: React.ReactNode; href?: string }) {
  return (
    <div className="mt-8 mb-3 flex items-center justify-between px-1">
      <h2 className="text-lg font-bold tracking-tight">{children}</h2>
      {href && (
        <Link href={href} className="-my-2 -mr-2 inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold text-primary hover:text-primary-light">
          See all
        </Link>
      )}
    </div>
  );
}

export function HomeView() {
  const { ready, current, sessions, loadError, retry } = useParking();
  const now = useNow();
  const { canPrompt, install } = useInstall();
  const recent = sessions.filter((s) => s.id !== current?.id).slice(0, 3);

  return (
    <Screen
      header={
        <header className="flex items-center justify-between gap-3 px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-2">
          <Logo />
          <div className="flex items-center gap-2">
            <SyncPill />
            <Link href="/settings" aria-label="Settings" className="grid size-11 place-items-center rounded-full border border-border bg-card transition-colors hover:border-primary hover:text-primary">
              <Settings aria-hidden className="size-5" />
            </Link>
          </div>
        </header>
      }
    >
      <div className="px-1 pt-4 pb-5">
        <p className="min-h-6 font-medium text-text-secondary">{now ? greetingFor(new Date(now).getHours()) : ""}</p>
        <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight">
          {current ? "Your car is saved. Find it any time." : "Never forget where you parked."}
        </h1>
      </div>

      {loadError && <ErrorState message={loadError} onRetry={retry} />}
      {!sessions.length && <KeepSpotsNotice className="mb-3" />}

      <div className="space-y-3 rail:grid rail:grid-cols-2 rail:items-start rail:gap-3 rail:space-y-0">
        {!ready ? (
          !loadError && <CardSkeleton className="h-52 rail:col-span-2" />
        ) : current ? (
          <div className="rail:row-span-2">
            <h2 className="sr-only">Current parking</h2>
            <CurrentCard session={current} now={now} />
          </div>
        ) : null}
        <BigButton
          href="/save"
          icon={Plus}
          title="Save My Parking"
          subtitle={current ? "Parked somewhere new" : "Takes about 10 seconds"}
          tone={current ? "plain" : "accent"}
        />
        <BigButton href="/parking" icon={Search} title="Find a car park" subtitle="Nearby or at your destination" tone="plain" />
      </div>

      {ready && !current && (
        <p className="mt-3 flex items-center gap-2.5 px-1 text-text-secondary">
          <CircleParking aria-hidden className="size-5 shrink-0" />
          No car parked right now.
        </p>
      )}

      {sessions.length > 0 && <KeepSpotsNotice className="mt-3" />}

      <SectionHeading href={recent.length ? "/history" : undefined}>Recent history</SectionHeading>
      {!ready ? (
        <CardSkeleton />
      ) : recent.length ? (
        <ul className="space-y-3">
          {recent.map((session) => (
            <li key={session.id}>
              <HistoryItem session={session} now={now} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex items-center gap-2.5 px-1 text-text-secondary">
          <History aria-hidden className="size-5 shrink-0" />
          Past parking spots will appear here.
        </p>
      )}

      {canPrompt && (
        <div className="mt-6 flex items-center gap-3 rounded-3xl border border-border-subtle bg-card p-4">
          <Download aria-hidden className="size-6 shrink-0 text-primary" />
          <p className="flex-1 text-sm font-medium">Add ParkFinder to your home screen</p>
          <Button variant="soft" size="sm" onClick={() => void install()}>
            Install
          </Button>
        </div>
      )}
    </Screen>
  );
}
