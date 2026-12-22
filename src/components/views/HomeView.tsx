"use client";

import { BellRing, Car, ChevronRight, CircleParking, Download, History, Plus, Settings, Sparkles } from "lucide-react";
import Link from "next/link";
import { useNow } from "@/hooks/useNow";
import { useInstall } from "@/lib/install";
import { formatTime, greetingFor, parkedAgoSentence, sessionTitle } from "@/lib/format";
import { Logo } from "../brand/Logo";
import { Screen } from "../layout/Screen";
import { HistoryItem, SessionThumb } from "../parking/HistoryItem";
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
  tone: "navy" | "accent";
}) {
  return (
    <Link
      href={href}
      className={`flex min-h-26 items-center gap-4 rounded-[1.75rem] p-5 text-white transition duration-200 active:scale-[0.98] ${tone === "navy" ? "bg-navy-900 shadow-lift" : "bg-accent shadow-accent"}`}
    >
      <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-white/15">
        <Icon aria-hidden className="size-8.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-2xl font-bold tracking-tight">{title}</span>
        <span className="block text-sm text-white/90">{subtitle}</span>
      </span>
      <ChevronRight aria-hidden className="size-6 shrink-0 text-white/60" />
    </Link>
  );
}

function SectionHeading({ children, href }: { children: React.ReactNode; href?: string }) {
  return (
    <div className="mt-8 mb-3 flex items-center justify-between px-1">
      <h2 className="text-lg font-bold tracking-tight">{children}</h2>
      {href && (
        <Link href={href} className="-m-2 rounded-lg p-2 text-sm font-semibold text-accent">
          See all
        </Link>
      )}
    </div>
  );
}

export function HomeView() {
  const { ready, current, sessions, mode, loadError, retry } = useParking();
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
            <Link href="/settings" aria-label="Settings" className="grid size-11 place-items-center rounded-full bg-white shadow-card">
              <Settings aria-hidden className="size-5" />
            </Link>
          </div>
        </header>
      }
    >
      <div className="px-1 pt-4 pb-5">
        <p className="min-h-6 font-medium text-muted">{now ? greetingFor(new Date(now).getHours()) : ""}</p>
        <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight text-navy-900">
          {current ? "Your car is saved. Find it any time." : "Never forget where you parked."}
        </h1>
      </div>

      <div className="space-y-3">
        <BigButton href="/find" icon={Car} title="Find My Car" subtitle="Photos, floor, bay and map" tone="navy" />
        <BigButton href="/save" icon={Plus} title="Save My Parking" subtitle="Takes about 10 seconds" tone="accent" />
      </div>

      {loadError && <ErrorState message={loadError} onRetry={retry} />}

      <SectionHeading>Current parking</SectionHeading>
      {!ready ? (
        <CardSkeleton />
      ) : current ? (
        <Link href="/find" className="block rounded-3xl bg-white p-4 shadow-card transition active:scale-[0.99]">
          <span className="flex items-center gap-4">
            <SessionThumb session={current} className="size-24" />
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 text-lg leading-snug font-bold">{sessionTitle(current)}</span>
              <span className="mt-1.5 block">
                <SpotBadges floor={current.floor} zone={current.parkingZone} bay={current.parkingBay} large />
              </span>
            </span>
            <ChevronRight aria-hidden className="size-5 shrink-0 text-navy-300" />
          </span>
          <span className="mt-3 block border-t border-line pt-3 text-[0.95rem] font-medium text-muted">
            {parkedAgoSentence(current.parkedAt, now)}
            {current.remindAt && (
              <span className="mt-1 flex items-center gap-1.5 text-accent-600">
                <BellRing aria-hidden className="size-4" />
                Reminder at {formatTime(current.remindAt)}
              </span>
            )}
          </span>
        </Link>
      ) : (
        <div className="flex items-center gap-4 rounded-3xl border-2 border-dashed border-navy-100 p-5">
          <CircleParking aria-hidden className="size-10 shrink-0 text-navy-300" />
          <p className="text-muted">
            <span className="block font-semibold text-ink">No car parked right now</span>
            Tap <b>Save My Parking</b> when you arrive.
          </p>
        </div>
      )}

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
        <p className="flex items-center gap-2.5 px-1 text-muted">
          <History aria-hidden className="size-5 shrink-0" />
          Past parking spots will appear here.
        </p>
      )}

      {canPrompt && (
        <div className="mt-6 flex items-center gap-3 rounded-3xl bg-white p-4 shadow-card">
          <Download aria-hidden className="size-6 shrink-0 text-accent" />
          <p className="flex-1 text-sm font-medium">Add ParkFinder to your home screen</p>
          <Button size="sm" onClick={() => void install()}>
            Install
          </Button>
        </div>
      )}

      {mode === "demo" && (
        <p className="mt-6 flex gap-2.5 rounded-2xl bg-accent-50 px-4 py-3 text-sm text-navy-700">
          <Sparkles aria-hidden className="mt-0.5 size-4.5 shrink-0 text-accent" />
          Demo mode: these are sample records stored only on this device. Accounts turn on once Supabase is connected.
        </p>
      )}
    </Screen>
  );
}
