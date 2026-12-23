"use client";

import { Car, Eye, Mail, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { InviteInfo } from "@/lib/data/supabase-remote";
import { keepInvite, useKeptInvite } from "@/lib/invite";
import { personName } from "@/lib/vehicles";
import { Parky } from "../brand/Parky";
import { Screen, TopBar } from "../layout/Screen";
import { useParking } from "../providers/ParkingProvider";
import { Button, buttonClass } from "../ui/Button";
import { cardClass } from "../ui/Card";
import { EmptyState, ErrorState, Spinner } from "../ui/States";
import { useToast } from "../ui/Toast";

export function JoinView() {
  const { ready, sharing } = useParking();
  const code = useKeptInvite();
  const router = useRouter();
  const toast = useToast();
  const [found, setFound] = useState<{ code: string; info?: InviteInfo | null; error?: string }>();
  const [attempt, setAttempt] = useState(0);
  const [joining, setJoining] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!code || !sharing || !ready) return;
    let active = true;
    sharing.info(code).then(
      (info) => {
        if (!active) return;
        setFound({ code, info });
        if (!info) keepInvite(null); // no use keeping a dead link
      },
      (error: Error) => active && setFound({ code, error: error.message }),
    );
    return () => {
      active = false;
    };
  }, [code, sharing, ready, attempt]);

  function leave(to: string) {
    setLeaving(true);
    keepInvite(null);
    router.replace(to);
  }

  async function join(secret: string, name: string) {
    setJoining(true);
    try {
      const vehicleId = await sharing!.join(secret);
      toast(`You can now see ${name}`);
      leave(`/vehicle?id=${vehicleId}`);
    } catch (error) {
      toast((error as Error).message, "error");
      setJoining(false);
    }
  }

  const home = (
    <Link href="/" className={buttonClass("primary", "lg", "w-full")}>
      Go to ParkFinder
    </Link>
  );
  const info = found?.info;

  return (
    <Screen header={<TopBar title="Shared car" />}>
      {!sharing ? (
        <EmptyState mood="confused" title="Sharing isn't available" action={home}>
          Sharing a car needs accounts, which aren&apos;t switched on here.
        </EmptyState>
      ) : leaving ? (
        <Spinner />
      ) : found && info === null && (!code || found.code === code) ? (
        <EmptyState mood="confused" title="This invite no longer works" action={home}>
          It has expired or been turned off. Ask for a new link.
        </EmptyState>
      ) : !code ? (
        <EmptyState
          mood="search"
          title="No invite to show"
          action={
            <Link href="/vehicles" className={buttonClass("primary", "lg", "w-full")}>
              Paste an invite link
            </Link>
          }
        >
          Open the link a family member sent you, or paste it in Vehicles.
        </EmptyState>
      ) : !ready || found?.code !== code ? (
        <Spinner label="Opening your invite…" />
      ) : found.error ? (
        <ErrorState
          message={found.error}
          onRetry={() => {
            setFound(undefined);
            setAttempt((n) => n + 1);
          }}
        />
      ) : info ? (
        <div className="space-y-4 pt-2">
          <section className={`${cardClass} flex flex-col items-center p-6 text-center`}>
            <Parky mood="welcome" className="mb-3 h-32 w-36" />
            <p className="text-text-secondary">
              {info.joined ? "You already have" : `${personName(info.ownerLabel)} invites you to share`}
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight wrap-break-word text-heading">{info.name}</h2>
            {info.plate && <p className="font-bold tracking-wider">{info.plate}</p>}
            {!info.joined && info.ownerLabel && (
              <p className="mt-1 text-sm wrap-break-word text-text-secondary">{info.ownerLabel}</p>
            )}
          </section>

          {info.joined ? (
            <Button variant="primary" size="lg" className="w-full" onClick={() => leave(`/vehicle?id=${info.vehicleId}`)}>
              <Car aria-hidden className="size-6" />
              Open it
            </Button>
          ) : (
            <>
              <ul className={`${cardClass} space-y-3 p-4 text-sm`}>
                {[
                  { icon: Eye, text: "You'll see where this car is parked, including its photos and past spots." },
                  { icon: Plus, text: "You can save spots for it. Your other vehicles and their records stay private." },
                  { icon: Mail, text: "Everyone sharing it can see each other's email address." },
                ].map(({ icon: Icon, text }) => (
                  <li key={text} className="flex gap-3">
                    <Icon aria-hidden className="mt-0.5 size-4.5 shrink-0 text-link" />
                    <span>{text}</span>
                  </li>
                ))}
              </ul>
              <Button variant="primary" size="lg" className="w-full" loading={joining} onClick={() => void join(code, info.name)}>
                Join
              </Button>
              <Button variant="ghost" className="w-full" disabled={joining} onClick={() => leave("/")}>
                Not now
              </Button>
            </>
          )}
        </div>
      ) : null}
    </Screen>
  );
}
