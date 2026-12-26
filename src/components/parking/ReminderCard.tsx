"use client";

import { Bell, BellRing, CalendarPlus } from "lucide-react";
import { useState } from "react";
import { useNow } from "@/hooks/useNow";
import { downloadIcs, googleCalendarUrl } from "@/lib/calendar";
import { formatDateTime, formatWhen, shortDuration } from "@/lib/format";
import { reminderCalendarEvent } from "@/lib/reminder-event";
import { reminderReach, reminderReachText } from "@/lib/reminder-reach";
import type { ParkingSession } from "@/lib/types";
import { useParking } from "../providers/ParkingProvider";
import { Button, buttonClass } from "../ui/Button";
import { Card, CardTitle } from "../ui/Card";
import { useToast } from "../ui/Toast";
import { ReminderPicker, resolveReminder, type ReminderChoice } from "./ReminderPicker";

/** `owner` names whoever saved the spot, when it wasn't you: the alert rings on their phone. */
export function ReminderCard({ session, owner }: { session: ParkingSession; owner: string | null }) {
  const { updateParking } = useParking();
  const toast = useToast();
  const now = useNow();
  const [editing, setEditing] = useState(false);
  const [choice, setChoice] = useState<ReminderChoice>({ kind: "none" });
  const { remindAt } = session;
  // Read again after each change: the first one may have just turned alerts on.
  const [reach, setReach] = useState(() => reminderReach());

  async function save(next: ReminderChoice) {
    try {
      const value = resolveReminder(next);
      await updateParking(session.id, { remindAt: value });
      setEditing(false);
      setChoice({ kind: "none" });
      setReach(reminderReach());
      toast(value ? `Reminder set for ${formatWhen(value)}` : "Reminder removed");
    } catch (error) {
      toast((error as Error).message, "error");
    }
  }

  const remaining = remindAt ? Date.parse(remindAt) - now : 0;

  if (owner !== null) {
    if (!remindAt) return null;
    return (
      <Card>
        <CardTitle icon={BellRing}>Reminder</CardTitle>
        <p className="text-2xl font-extrabold tracking-tight">{formatDateTime(remindAt, now)}</p>
        <p className="mb-4 text-text-secondary">Set by {owner}, who saved this spot.</p>
        <Button variant="soft" className="w-full" onClick={() => downloadIcs(reminderCalendarEvent(session, remindAt))}>
          <CalendarPlus aria-hidden className="size-5" />
          Add to my calendar
        </Button>
      </Card>
    );
  }

  return (
    <Card>
      <CardTitle icon={remindAt ? BellRing : Bell}>Reminder</CardTitle>

      {remindAt && !editing ? (
        <>
          <p className="text-2xl font-extrabold tracking-tight">{formatDateTime(remindAt, now)}</p>
          <p className="mb-4 text-text-secondary">
            {remaining > 0 ? `In ${shortDuration(remaining + 59_000)}` : "It's time to head back to your car."}
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="soft" onClick={() => downloadIcs(reminderCalendarEvent(session, remindAt))}>
              <CalendarPlus aria-hidden className="size-5" />
              Add to calendar
            </Button>
            <a
              href={googleCalendarUrl(reminderCalendarEvent(session, remindAt))}
              target="_blank"
              rel="noreferrer"
              className={buttonClass("soft", "md", "px-2!")}
            >
              Google Calendar
            </a>
            <Button variant="ghost" onClick={() => setEditing(true)}>
              Change
            </Button>
            <Button variant="ghost" onClick={() => void save({ kind: "none" })}>
              Remove
            </Button>
          </div>
        </>
      ) : (
        <>
          <ReminderPicker
            value={choice}
            onChange={(next) => {
              setChoice(next);
              if (next.kind === "in") void save(next);
              if (next.kind === "none" && editing) void save(next);
            }}
          />
          {choice.kind === "at" && (
            <Button variant="soft" className="mt-3 w-full animate-rise" onClick={() => void save(choice)}>
              Set reminder
            </Button>
          )}
        </>
      )}

      <p className="mt-3 text-sm text-text-secondary">{reminderReachText(reach)}</p>
    </Card>
  );
}
