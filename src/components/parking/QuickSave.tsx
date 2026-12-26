"use client";

import { Bell, Camera, Car, Check, CircleCheck, LocateFixed, MapPin } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useLocationCapture } from "@/hooks/useLocationCapture";
import { useNow } from "@/hooks/useNow";
import { useOnline } from "@/hooks/useOnline";
import { downloadIcs } from "@/lib/calendar";
import { formatWhen, sessionTitle, spotSummary } from "@/lib/format";
import { geoErrorMessage } from "@/lib/geo";
import { planQuickSave, type QuickSavePlan } from "@/lib/parking-desk";
import { reminderCalendarEvent } from "@/lib/reminder-event";
import { reminderReach, reminderReachText } from "@/lib/reminder-reach";
import { notify, QUICK_REMINDER_PRESETS, requestNotifications } from "@/lib/reminders";
import { scheduleReminder } from "@/lib/scheduled-reminders";
import type { LocalSession, ParkingDetails } from "@/lib/types";
import { useParking } from "../providers/ParkingProvider";
import { Button } from "../ui/Button";
import { chipClass } from "../ui/ChipSelect";
import { Sheet } from "../ui/Sheet";
import { useToast } from "../ui/Toast";
import { VehicleChips } from "../vehicles/VehicleChips";
import { resolveReminder } from "./ReminderPicker";

/** How long a tap waits for a GPS fix before saving without one. */
const GPS_WAIT_MS = 3_000;

interface Saved {
  session: LocalSession;
  /** The fix it was saved with, if any. */
  gps: boolean;
}

/**
 * One tap, no typing: saves where the car is parked now, with the GPS position,
 * then offers a reminder. The full form stays for photos and details.
 *
 * The GPS starts looking as soon as the screen opens, so the fix is usually
 * ready before the tap. A tap never silently replaces a spot worth keeping.
 */
export function QuickSave({ onSaved, className = "" }: { onSaved?: () => void; className?: string } = {}) {
  const { ready, sessions, vehicles, me, saveParking, updateParking } = useParking();
  const router = useRouter();
  const toast = useToast();
  const now = useNow();
  const online = useOnline();
  const location = useLocationCapture(null, true);
  const gps = useRef(location);
  // Read by a save that is already waiting, so a fix arriving late still counts.
  useEffect(() => {
    gps.current = location;
  }, [location]);
  const [wanted, setWanted] = useState<string | null | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState<QuickSavePlan | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [reminder, setReminder] = useState<{ minutes: number; at: string } | null>(null);
  // Read again once notifications have been asked for, which happens in the background.
  // Changing this re-renders once the notification answer arrives, so the reminder advice is re-read.
  const [, setAsked] = useState(false);
  /** What the latest tap started, so a second tap can't save twice. */
  const running = useRef(false);

  // The shared clock reads the time the first time anything on the page asks for it.
  const plan = ready && now ? planQuickSave(sessions, vehicles, me, { wanted, now }) : null;
  const several = (plan?.choices.length ?? 0) > 1;
  const reach = reminderReach();
  // "My car" is only worth naming when there's more than one vehicle.
  const carName = several && plan ? plan.vehicle.name : null;
  const carWord = carName ?? "your car";

  async function save(vehicleId: string | null) {
    if (running.current) return;
    running.current = true;
    setAsking(null);
    setSaving(true);
    try {
      // Ask for a reminder alert while the tap still counts as a gesture. Nothing waits for the answer.
      void requestNotifications().then(() => setAsked(true));
      const fix = await gps.current.waitForFix(GPS_WAIT_MS);
      const details: ParkingDetails = {
        parkingLocation: "",
        floor: "",
        parkingZone: "",
        parkingBay: "",
        notes: "",
        latitude: fix?.latitude ?? null,
        longitude: fix?.longitude ?? null,
        locationAccuracy: fix?.accuracy ?? null,
        parkedAt: new Date().toISOString(),
        remindAt: null,
        vehicleId,
      };
      const session = await saveParking(details, []);
      // Ask the browser to keep the record even when storage runs low.
      void navigator.storage?.persist?.().catch(() => {});
      setReminder(null);
      setSaved({ session, gps: fix !== null });
    } catch (error) {
      const full = (error as DOMException).name === "QuotaExceededError";
      toast(
        full ? "Your phone's storage is full. Remove some photos and try again." : (error as Error).message,
        "error",
      );
    } finally {
      running.current = false;
      setSaving(false);
    }
  }

  function tap() {
    if (!plan || running.current) return;
    if (plan.replaces) setAsking(plan);
    else void save(plan.vehicle.id);
  }

  async function pickReminder(minutes: number | null) {
    if (!saved) return;
    try {
      if (minutes === null) {
        await updateParking(saved.session.id, { remindAt: null });
        setReminder(null);
        return;
      }
      // Ask the browser for alerts first, while this tap still counts as a gesture.
      const permission = await requestNotifications();
      const at = resolveReminder({ kind: "in", minutes });
      if (!at) return;
      await updateParking(saved.session.id, { remindAt: at });
      setReminder({ minutes, at });
      // A nudge now, so it's plain the reminder is set.
      if (permission === "granted") {
        const spot = spotSummary(saved.session);
        void notify(
          "Reminder set",
          `ParkFinder will remind you at ${formatWhen(at)} to return to your car${spot ? ` (${spot})` : ""}.`,
          `/find?id=${saved.session.id}`,
          `parkfinder-set:${saved.session.id}`,
        );
      }
      void scheduleReminder(saved.session.id, at, "Tap to see where you parked.");
    } catch (error) {
      toast((error as Error).message, "error");
    } finally {
      setAsked(true);
    }
  }

  function close() {
    setSaved(null);
    setReminder(null);
    onSaved?.();
  }

  if (!ready || !plan) return null;

  // Said under the button, so nobody is surprised by what the tap will do.
  const hint = !online
    ? "No signal — it still saves on this phone."
    : location.error === "denied"
      ? "Location is off. You can still save and add the floor and bay."
      : !location.position && !location.error
        ? "Looking for your location…"
        : location.position
          ? "Your location is ready. Add a photo and details afterwards."
          : "Add a photo and details afterwards.";

  return (
    <>
      <section aria-label="Quick save" className={className}>
        <div className="rounded-card bg-navy p-3 shadow-[0_18px_34px_-18px_var(--color-navy)]">
          {several && (
            <div className="mb-3 px-1 pt-1">
              <VehicleChips label="Which vehicle are you parking?" choices={plan.choices} value={plan.vehicle.id} onChange={setWanted} />
            </div>
          )}
          <button
            type="button"
            onClick={tap}
            disabled={saving}
            aria-busy={saving || undefined}
            className="group flex min-h-20 w-full items-center gap-4 rounded-2xl bg-white p-4 text-left text-heading transition duration-200 hover:bg-blue-light active:scale-[0.98] disabled:opacity-80"
          >
            <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-primary text-white transition-transform group-hover:scale-105">
              {saving ? <span aria-hidden className="size-7 animate-spin rounded-full border-3 border-white/40 border-t-white" /> : <MapPin aria-hidden className="size-8" strokeWidth={2.4} />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-2xl leading-tight font-extrabold tracking-tight">
                {saving ? "Saving…" : carName ? `I've parked ${carName}` : "I've parked"}
              </span>
              <span className="block text-sm text-text-secondary">
                {saving ? "Getting your location" : "One tap — no typing needed"}
              </span>
            </span>
          </button>
          <p className="mt-2 flex items-center gap-2 px-1 pb-0.5 text-sm text-navy-muted">
            <LocateFixed aria-hidden className="size-4 shrink-0" />
            {hint}
          </p>
        </div>
      </section>

      {/* Asks before a saved spot makes way for the new one. */}
      <Sheet open={asking !== null} onClose={() => setAsking(null)} title={asking?.replacesBy ? `${asking.replacesBy} already saved a spot` : "Your car is already parked"}>
        {asking?.replaces && (
          <>
            <p className="text-text-secondary">
              {asking.replacesBy ? (
                <>
                  <b className="text-text">{asking.replacesBy}</b> saved a spot for {carWord}. Saving a new one puts theirs in
                  your history.
                </>
              ) : (
                <>
                  {carName ? `${carName} is` : "Your car is"} saved at <b className="text-text">{sessionTitle(asking.replaces)}</b>
                  {spotSummary(asking.replaces) && ` (${spotSummary(asking.replaces)})`}.
                </>
              )}
            </p>
            <p className="mt-2 text-text-secondary">Is it parked somewhere else now?</p>
            <div className="mt-5 grid gap-2.5">
              <Button variant="primary" size="lg" onClick={() => void save(asking.vehicle.id)}>
                <MapPin aria-hidden className="size-6" />
                Yes, save the new spot
              </Button>
              <Button
                variant="soft"
                size="lg"
                onClick={() => {
                  const id = asking.replaces!.id;
                  setAsking(null);
                  router.push(`/find?id=${id}`);
                }}
              >
                <Car aria-hidden className="size-6" />
                No, show me where it is
              </Button>
            </div>
          </>
        )}
      </Sheet>

      <Sheet open={saved !== null} onClose={close} title="Parking saved!">
        {saved && (
          <>
            <div className="flex items-center gap-3 rounded-2xl bg-success/12 px-4 py-3 ring-1 ring-success/25">
              <CircleCheck aria-hidden className="size-8 shrink-0 text-success-ink" />
              <p className="text-lg font-bold">{carName ? `I'll remember where ${carName} is.` : "I'll remember where your car is."}</p>
            </div>
            <p className="mt-3 text-text-secondary">
              {saved.gps
                ? "Your location is saved. Add the floor, bay or a photo and it's even easier to find."
                : location.error === "denied"
                  ? geoErrorMessage.denied
                  : "No GPS signal here (common indoors). Add the floor, bay or a photo so it's easy to find."}
            </p>
            <Button variant="soft" className="mt-3 w-full" onClick={() => router.push(`/edit?id=${saved.session.id}`)}>
              <Camera aria-hidden className="size-5" />
              Add floor, bay or photo
            </Button>

            <fieldset className="mt-5">
              <legend className="mb-2 flex items-center gap-2 font-bold">
                <Bell aria-hidden className="size-5 text-link" />
                Remind me to go back in
              </legend>
              <div className="flex flex-wrap gap-2">
                {QUICK_REMINDER_PRESETS.map((choice) => (
                  <button
                    key={choice.minutes}
                    type="button"
                    aria-pressed={reminder?.minutes === choice.minutes}
                    onClick={() => void pickReminder(choice.minutes)}
                    className={chipClass(reminder?.minutes === choice.minutes)}
                  >
                    {choice.label}
                  </button>
                ))}
                <button type="button" aria-pressed={reminder === null} onClick={() => void pickReminder(null)} className={chipClass(reminder === null)}>
                  No reminder
                </button>
              </div>
              {reminder ? (
                <div role="status" className="mt-3 rounded-2xl bg-blue-light px-4 py-3 ring-1 ring-blue/25">
                  <p className="font-semibold">Reminder set for {formatWhen(reminder.at)}.</p>
                  <p className="text-sm text-text-secondary">{reminderReachText(reach)}</p>
                  {reach !== "closed" && (
                    <Button variant="secondary" size="sm" className="mt-2 w-full" onClick={() => downloadIcs(reminderCalendarEvent(saved.session, reminder.at))}>
                      Add to my calendar
                    </Button>
                  )}
                </div>
              ) : (
                <p className="mt-2 text-sm text-text-secondary">You can change this later under Find My Car.</p>
              )}
            </fieldset>

            <div className="mt-5 grid gap-2.5">
              <Button variant="primary" size="lg" onClick={close}>
                <Check aria-hidden className="size-6" />
                Done
              </Button>
            </div>
          </>
        )}
      </Sheet>
    </>
  );
}
