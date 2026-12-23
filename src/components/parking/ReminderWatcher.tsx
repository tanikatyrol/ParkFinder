"use client";

import { Car } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { sessionTitle, spotSummary } from "@/lib/format";
import { markReminded, notify, wasReminded } from "@/lib/reminders";
import type { LocalSession } from "@/lib/types";
import { Parky } from "../brand/Parky";
import { useParking } from "../providers/ParkingProvider";
import { Button } from "../ui/Button";
import { Sheet } from "../ui/Sheet";

/** Raises the alert when the current spot's reminder time arrives. */
export function ReminderWatcher() {
  const { current } = useParking();
  const router = useRouter();
  const [due, setDue] = useState<LocalSession | null>(null);

  useEffect(() => {
    if (!current?.remindAt) return;
    const { id, remindAt } = current;
    const at = Date.parse(remindAt);
    const check = () => {
      if (Date.now() < at || wasReminded(id, remindAt)) return;
      markReminded(id, remindAt);
      setDue(current);
      const spot = spotSummary(current);
      void notify("Time to head back to your car", [sessionTitle(current), spot].filter(Boolean).join(" · "));
      navigator.vibrate?.([200, 100, 200]);
    };
    const timer = setTimeout(check, Math.min(Math.max(0, at - Date.now()), 2_000_000_000));
    // Phones pause timers in the background, so check again when reopened.
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [current]);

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
                router.push("/find");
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
