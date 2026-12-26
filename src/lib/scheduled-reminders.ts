"use client";

/**
 * Reminders that ring while ParkFinder is closed, on this device alone.
 *
 * On Android, Chrome can be told "show this notification at that time" (the
 * Notification Triggers API) and the phone's own alarm raises it, with no
 * server involved. Everywhere else these calls quietly report that the browser
 * can't do it, and the app falls back to reminding while it's open, or the
 * phone's calendar (lib/calendar.ts).
 */
import { notify, notificationState, reminderTag, REMINDER_TITLE } from "./reminders";

type Trigger = { timestamp: number };

interface TriggerWindow {
  TimestampTrigger?: new (timestamp: number) => Trigger;
}

type TimedOptions = NotificationOptions & { showTrigger?: Trigger };

/** The internal title of a scheduled alert; ends with its time, so it's recognised exactly. */
const PREFIX = "parkfinder:return:";

const triggerFor = () => (typeof window === "undefined" ? undefined : (window as TriggerWindow).TimestampTrigger);

/** Whether this browser can raise a notification at a set time. */
export const canScheduleReminders = () => Boolean(triggerFor() && typeof navigator !== "undefined" && "serviceWorker" in navigator);

export type SchedulingResult = "scheduled" | "already" | "unsupported" | "failed";

const tagFor = (sessionId: string) => reminderTag(`/find?id=${encodeURIComponent(sessionId)}`);

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!canScheduleReminders()) return null;
  try {
    return (await navigator.serviceWorker.getRegistration()) ?? null;
  } catch {
    return null;
  }
}

async function waiting(worker: ServiceWorkerRegistration, tag: string): Promise<Notification[]> {
  try {
    return (await worker.getNotifications?.({ tag })) ?? [];
  } catch {
    return [];
  }
}

/**
 * Asks the phone to show the reminder at `remindAt`. The same reminder is
 * never scheduled twice, and one that already rang is not repeated.
 */
export async function scheduleReminder(sessionId: string, remindAt: string, body: string): Promise<SchedulingResult> {
  const Trigger = triggerFor();
  if (!Trigger || notificationState() !== "granted") return "unsupported";
  const when = Date.parse(remindAt);
  if (!Number.isFinite(when) || when <= Date.now()) return "unsupported";
  const worker = await registration();
  if (!worker) return "unsupported";
  const tag = tagFor(sessionId);
  const title = `${PREFIX}${sessionId}:${when}`;
  try {
    const existing = await waiting(worker, tag);
    if (existing.some((shown) => shown.title === title)) return "already";
    // Anything else waiting for this spot is out of date.
    for (const shown of existing) shown.close();
    await worker.showNotification(title, {
      body,
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      tag,
      data: { url: `/find?id=${encodeURIComponent(sessionId)}` },
      showTrigger: new Trigger(when),
    } as TimedOptions);
    return "scheduled";
  } catch {
    return "failed";
  }
}

/**
 * Which spots' waiting alerts an update should take off the phone. A spot whose
 * reminder was cleared loses it. A moved reminder is replaced by the next
 * schedule, which closes the old alert itself, so it isn't cancelled first.
 */
export function alertsToCancel(sessionId: string, changes: Record<string, unknown>, closedSpots: string[]): string[] {
  const cleared = "remindAt" in changes && !changes.remindAt;
  return [...(cleared ? [sessionId] : []), ...closedSpots];
}

/** Takes a spot's waiting reminder off the phone (it was changed or removed). */
export async function cancelScheduledReminder(sessionId: string) {
  const worker = await registration();
  if (!worker) return;
  try {
    for (const shown of await waiting(worker, tagFor(sessionId))) shown.close();
  } catch {
    // Nothing waiting, or the browser can't list them.
  }
}

/**
 * Swaps a fired scheduled alert's internal title for the one people should
 * read. `body` is the wording to use (kept in step with the spot); without it,
 * the alert's own text is kept. Shows nothing twice.
 */
export async function revealScheduledReminder(url: string, body?: string) {
  const worker = await registration();
  if (!worker) return;
  try {
    const [shown] = await waiting(worker, reminderTag(url));
    if (!shown?.title.startsWith(PREFIX)) return;
    const text = body || shown.body;
    shown.close();
    await notify(REMINDER_TITLE, text, url);
  } catch {
    // The scheduled alert stays on screen with its own wording.
  }
}
