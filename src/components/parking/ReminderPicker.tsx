"use client";

import { useId } from "react";
import { useNow } from "@/hooks/useNow";
import { formatDateTime, formatTime, toLocalInputValue } from "@/lib/format";
import { REMINDER_PRESETS, requestNotifications } from "@/lib/reminders";
import { chipClass } from "../ui/ChipSelect";

export type ReminderChoice =
  | { kind: "none" }
  | { kind: "in"; minutes: number }
  | { kind: "at"; value: string }
  | { kind: "keep"; iso: string };

/** Turns the choice into a timestamp; throws a friendly message if it's in the past. */
export function resolveReminder(choice: ReminderChoice, now = Date.now()): string | null {
  switch (choice.kind) {
    case "none":
      return null;
    case "keep":
      return choice.iso;
    case "in":
      return new Date(now + choice.minutes * 60_000).toISOString();
    case "at": {
      const time = new Date(choice.value).getTime();
      if (!Number.isFinite(time)) throw new Error("Choose a reminder time.");
      if (time <= now) throw new Error("Choose a reminder time in the future.");
      return new Date(time).toISOString();
    }
  }
}

export function ReminderPicker({
  value,
  onChange,
  keepIso,
}: {
  value: ReminderChoice;
  onChange: (choice: ReminderChoice) => void;
  /** An existing reminder that can be kept unchanged. */
  keepIso?: string | null;
}) {
  const now = useNow();
  const inputId = useId();
  const select = (choice: ReminderChoice) => {
    // Ask while the user is tapping (browsers require a gesture).
    if (choice.kind !== "none") void requestNotifications();
    onChange(choice);
  };

  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold text-text-secondary">Remind me to return</legend>
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={value.kind === "none"} onClick={() => select({ kind: "none" })} className={chipClass(value.kind === "none")}>
          No reminder
        </button>
        {keepIso && (
          <button type="button" aria-pressed={value.kind === "keep"} onClick={() => select({ kind: "keep", iso: keepIso })} className={chipClass(value.kind === "keep")}>
            {now ? formatDateTime(keepIso, now) : formatTime(keepIso)}
          </button>
        )}
        {REMINDER_PRESETS.map((preset) => {
          const selected = value.kind === "in" && value.minutes === preset.minutes;
          return (
            <button key={preset.minutes} type="button" aria-pressed={selected} onClick={() => select({ kind: "in", minutes: preset.minutes })} className={chipClass(selected)}>
              In {preset.label}
            </button>
          );
        })}
        <button
          type="button"
          aria-pressed={value.kind === "at"}
          onClick={() => select({ kind: "at", value: toLocalInputValue(new Date(Date.now() + 3 * 3_600_000).toISOString()) })}
          className={chipClass(value.kind === "at")}
        >
          Pick time
        </button>
      </div>
      {value.kind === "at" && (
        <>
          <label htmlFor={inputId} className="sr-only">
            Reminder date and time
          </label>
          <input
            id={inputId}
            type="datetime-local"
            value={value.value}
            onChange={(event) => onChange({ kind: "at", value: event.target.value })}
            className="mt-2 min-h-12 w-full rounded-xl bg-surface px-4 font-semibold ring-1 ring-border"
          />
        </>
      )}
    </fieldset>
  );
}
