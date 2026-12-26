"use client";

import { Car } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { sessionTitle, spotSummary } from "@/lib/format";
import { markReminded, notify, REMINDER_TITLE, wasReminded } from "@/lib/reminders";
import { canScheduleReminders, revealScheduledReminder, scheduleReminder } from "@/lib/scheduled-reminders";
import type { LocalSession } from "@/lib/types";
import { Parky } from "../brand/Parky";
import { useParking } from "../providers/ParkingProvider";
import { Button } from "../ui/Button";
import { Sheet } from "../ui/Sheet";

/** Raises the alert when the reminder time of a spot you saved arrives. */
export function ReminderWatcher() {
  const { parked, me } = useParking();
  const router = useRouter();
  const [due, setDue] = useState<LocalSession | null>(null);

  useEffect(() => {
    // Family members' reminders ring on their own phones.
    const waiting = parked.filter((s) => s.remindAt && s.userId === me);
    if (!waiting.length) return;
    const wordingOf = (session: LocalSession) =>
      [sessionTitle(session), spotSummary(session)].filter(Boolean).join(" · ") || "Tap to see where you parked.";
    // Where the phone can raise alerts itself, make sure each one is set (also
    // covers reminders that arrived from another phone through sync).
    const scheduled = canScheduleReminders();
    if (scheduled) {
      for (const session of waiting) {
        if (!session.remindAt) continue;
        void scheduleReminder(session.id, session.remindAt, wordingOf(session));
      }
    }
    const check = () => {
      for (const session of waiting) {
        const { id, remindAt } = session;
        if (!remindAt || Date.now() < Date.parse(remindAt) || wasReminded(id, remindAt)) continue;
        markReminded(id, remindAt);
        setDue(session);
        if (scheduled) void revealScheduledReminder(`/find?id=${encodeURIComponent(id)}`, wordingOf(session));
        else void notify(REMINDER_TITLE, wordingOf(session), `/find?id=${id}`);
        navigator.vibrate?.([200, 100, 200]);
      }
    };
    const timers = waiting.map((s) => {
      const wait = Math.min(Math.max(0, Date.parse(s.remindAt!) - Date.now()), 2_000_000_000);
      // A scheduled alert goes up at the time itself, so its title is swapped in straight after.
      if (!scheduled || wait > 60_000) return setTimeout(check, wait);
      return setTimeout(() => setTimeout(check, 2_000), wait);
    });
    // Phones pause timers in the background, so check again when reopened.
    document.addEventListener("visibilitychange", check);
    return () => {
      timers.forEach(clearTimeout);
      document.removeEventListener("visibilitychange", check);
    };
  }, [parked, me]);

  return (
    <Sheet open={due !== null} onClose={() => setDue(null)} title="Time to head back">
      {due && (
        <>
          <Parky mood="guide" className="mx-auto mb-3 h-32 w-36" />
          <p className="mb-5 text-center text-lg text-text-secondary">
            Your reminder for <b className="text-text">{sessionTitle(due)}</b>
            {spotSummary(due) && ` — ${spotSummary(due)}`}.
          </p>
          <div className="grid gap-2.5">
            <Button
              variant="primary"
              size="lg"
              onClick={() => {
                setDue(null);
                router.push(`/find?id=${due.id}`);
              }}
            >
              <Car aria-hidden className="size-6" />
              Find My Car
            </Button>
            <Button variant="ghost" onClick={() => setDue(null)}>
              Dismiss
            </Button>
          </div>
        </>
      )}
    </Sheet>
  );
}
