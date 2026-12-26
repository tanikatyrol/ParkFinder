"use client";

import { Camera, Check, Clock, Info, Layers, MapPin, Mic, Square, StickyNote } from "lucide-react";
import { useId, useState } from "react";
import { useLocationCapture } from "@/hooks/useLocationCapture";
import { useNow } from "@/hooks/useNow";
import { usePhotoDrafts } from "@/hooks/usePhotoDrafts";
import { useVoiceInput } from "@/hooks/useVoiceInput";
import { LIMITS } from "@/lib/config";
import { formatDateTime, sessionTitle, toLocalInputValue } from "@/lib/format";
import { appendDictation, parseDictation } from "@/lib/dictation";
import { suggestPlaces } from "@/lib/geo";
import type { LocalSession, ParkingDetails } from "@/lib/types";
import { canRemovePhoto, usualVehicle, vehicleChoices, vehicleKey } from "@/lib/vehicles";
import { useParking } from "../providers/ParkingProvider";
import { Button } from "../ui/Button";
import { Card, CardTitle } from "../ui/Card";
import { ChipSelect, chipClass, inputClass } from "../ui/ChipSelect";
import { useToast } from "../ui/Toast";
import { VehicleChips } from "../vehicles/VehicleChips";
import { LocationCapture } from "./LocationCapture";
import { PhotoPicker } from "./Photos";
import { ReminderPicker, resolveReminder, type ReminderChoice } from "./ReminderPicker";

export const FLOORS = [
  "B4", "B3", "B2", "B1", "LG", "Ground Floor", "Level 1", "Level 2", "Level 3", "Level 4", "Level 5", "Roof",
] as const;
export const ZONES = ["A", "B", "C", "D", "E", "F"] as const;

/** How long Save waits for a first GPS fix before saving without one. */
const GPS_WAIT_MS = 5_000;

const stepLabels = { photos: "Adding photos…", gps: "Getting your location…", saving: "Saving…" };

/** On phone keyboards "Done" sends Enter: close the keyboard instead of saving a half-filled form. */
function keepEnterFromSaving(event: React.KeyboardEvent<HTMLFormElement>) {
  if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
  if (event.target instanceof HTMLInputElement) {
    event.preventDefault();
    event.target.blur();
  }
}

/** What saving does to the spot that's current now. `vehicle` is named when there are several. */
function currentSpotText(spot: string, backDated: boolean, vehicle: string | null) {
  if (vehicle) {
    return backDated
      ? `That's before ${vehicle} was parked at “${spot}”, so this goes into your history. “${spot}” stays its current spot.`
      : `This becomes the current spot for ${vehicle}. “${spot}” stays in your history.`;
  }
  return backDated
    ? `That's before you parked at “${spot}”, so this goes into your history. “${spot}” stays your current spot.`
    : `This becomes your current spot. “${spot}” stays in your history.`;
}

export function ParkingForm({
  initial,
  currentSpots,
  defaultPlace = "",
  defaultVehicle,
  submitLabel,
  onSubmit,
}: {
  /** The record being edited; omit to create a new one. */
  initial?: LocalSession;
  /** When creating: the spots that are current now, one per parked vehicle. */
  currentSpots?: LocalSession[];
  /** When creating: a place name to start with. */
  defaultPlace?: string;
  /** When creating: the vehicle to start with, if it still exists. */
  defaultVehicle?: string | null;
  submitLabel: string;
  onSubmit: (
    details: ParkingDetails,
    photos: { add: Blob[]; remove: string[] },
    result: { gpsMissed: boolean },
  ) => Promise<void>;
}) {
  const { sessions, vehicles, me } = useParking();
  const toast = useToast();
  const now = useNow();
  const ids = { place: useId(), bay: useId(), notes: useId(), time: useId() };

  const [place, setPlace] = useState(initial?.parkingLocation ?? defaultPlace.slice(0, LIMITS.location));
  const [floor, setFloor] = useState(initial?.floor ?? "");
  const [zone, setZone] = useState(initial?.parkingZone ?? "");
  const [bay, setBay] = useState(initial?.parkingBay ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  /** What the last dictation filled in, so the screen can say so. */
  const [heard, setHeard] = useState<string | null>(null);
  // Dictation, for drivers who'd rather speak than type: "floor B2, bay 128"
  // fills those in, and anything else said is added to the notes.
  const voice = useVoiceInput((text) => {
    const said = parseDictation(text);
    const filled: string[] = [];
    if (said.bay) {
      setBay(said.bay.slice(0, LIMITS.bay));
      filled.push(`bay ${said.bay}`);
    }
    if (said.floor) {
      setFloor(said.floor.slice(0, LIMITS.floor));
      filled.push(`floor ${said.floor}`);
    }
    if (said.zone) {
      setZone(said.zone.slice(0, LIMITS.zone));
      filled.push(`zone ${said.zone}`);
    }
    if (said.place) {
      setPlace(said.place.slice(0, LIMITS.location));
      filled.push(said.place);
    }
    if (said.notes) {
      setNotes((current) => appendDictation(current, said.notes));
      filled.push("a note");
    }
    setHeard(filled.length ? `Heard: ${filled.join(", ")}` : null);
  });
  const location = useLocationCapture(
    initial && initial.latitude !== null && initial.longitude !== null
      ? { latitude: initial.latitude, longitude: initial.longitude, accuracy: initial.locationAccuracy }
      : null,
    !initial,
  );
  /** null means "now" for a new record, or unchanged when editing. */
  const [parkedAt, setParkedAt] = useState<string | null>(null);
  const keepIso = initial?.remindAt ?? null;
  const [reminder, setReminder] = useState<ReminderChoice>(
    keepIso ? { kind: "keep", iso: keepIso } : { kind: "none" },
  );
  const choices = vehicleChoices(vehicles, me);
  // A record someone else saved on a shared car stays theirs: its vehicle and reminder aren't yours to change.
  const own = !initial || initial.userId === me;
  const [startVehicle] = useState(() => {
    if (initial) return vehicleKey(initial, vehicles, me);
    // null here means "none asked for", not the implied "My car" (whose id is also null).
    const asked = defaultVehicle ? choices.find((c) => c.id === defaultVehicle) : undefined;
    return asked ? asked.id : usualVehicle(sessions, vehicles, me);
  });
  const [picked, setPicked] = useState<string | null>(startVehicle);
  // The list can change while the form is open (a car stops being shared, or gets its first record).
  const vehicle = choices.find((c) => c.id === picked) ?? choices[0];
  const currentSpot = currentSpots?.find((s) => vehicleKey(s, vehicles, me) === vehicle.id);
  const [removed, setRemoved] = useState<string[]>([]);
  const [step, setStep] = useState<keyof typeof stepLabels | null>(null);

  const existing = (initial?.photos ?? []).filter((p) => !removed.includes(p.id));
  const photos = usePhotoDrafts(existing.length);
  const suggestions = suggestPlaces(
    sessions.filter((s) => s.id !== initial?.id),
    location.position,
  ).filter((s) => s.name !== place);
  // A time before the current spot's means this record goes straight to history.
  const backDated = Boolean(currentSpot && parkedAt && new Date(parkedAt) < new Date(currentSpot.parkedAt));
  const canRemind = own && !initial?.endedAt && !backDated;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (step) return;
    try {
      const time = parkedAt ? new Date(parkedAt) : null;
      if (time && !Number.isFinite(time.getTime())) throw new Error("Choose when you parked.");
      if (time && time.getTime() > Date.now() + 60_000) throw new Error("The parking time can't be in the future.");
      if (time && initial?.endedAt && time > new Date(initial.endedAt)) {
        throw new Error(`That's after you left this spot (${formatDateTime(initial.endedAt)}).`);
      }
      const remindAt = canRemind ? resolveReminder(reminder) : own ? null : (initial?.remindAt ?? null);

      setStep(photos.processing ? "photos" : "saving");
      const added = await photos.whenReady();
      const waitingForGps = location.locating && !location.position;
      if (waitingForGps) setStep("gps");
      const position = await location.waitForFix(GPS_WAIT_MS);

      const hasSomething =
        existing.length + added.length > 0 || position || [floor, zone, bay, place, notes].some((v) => v.trim());
      if (!hasSomething) {
        setStep(null);
        toast("Add a photo, floor, bay or location first, so you can find your car.", "error");
        return;
      }
      const details: ParkingDetails = {
        parkingLocation: place.trim(),
        floor: floor.trim(),
        parkingZone: zone.trim(),
        parkingBay: bay.trim(),
        notes: notes.trim(),
        latitude: position?.latitude ?? null,
        longitude: position?.longitude ?? null,
        locationAccuracy: position?.accuracy ?? null,
        parkedAt: time?.toISOString() ?? initial?.parkedAt ?? new Date().toISOString(),
        remindAt,
        ...(initial && (!own || picked === startVehicle) ? {} : { vehicleId: vehicle.id }),
      };
      setStep("saving");
      await onSubmit(details, { add: added, remove: removed }, { gpsMissed: waitingForGps && !position });
    } catch (error) {
      setStep(null);
      const full = (error as DOMException).name === "QuotaExceededError";
      toast(
        full ? "Your phone's storage is full. Remove some photos and try again." : (error as Error).message,
        "error",
      );
    }
  }

  return (
    <form onSubmit={submit} onKeyDown={keepEnterFromSaving} noValidate className="space-y-4 pt-2">
      {own && choices.length > 1 && (
        <Card>
          <VehicleChips
            label="Which vehicle?"
            choices={choices}
            value={vehicle.id}
            onChange={(id) => setPicked(id ?? null)}
          />
        </Card>
      )}
      {currentSpot && (
        <p role="status" className="flex gap-2.5 rounded-2xl bg-blue-light px-4 py-3 text-sm ring-1 ring-blue/25">
          <Info aria-hidden className="mt-0.5 size-4.5 shrink-0 text-link" />
          {currentSpotText(sessionTitle(currentSpot), backDated, choices.length > 1 ? vehicle.name : null)}
        </p>
      )}
      <div inert={step !== null} className="space-y-4">
      <Card>
        <CardTitle icon={Camera}>Photos</CardTitle>
        <p className="-mt-1 mb-3 text-sm text-text-secondary">The floor sign or a landmark works well.</p>
        <PhotoPicker
          sessionId={initial?.id}
          existing={existing}
          drafts={photos.drafts}
          processing={photos.processing}
          onAdd={(files) => void photos.add(files)}
          onRemoveDraft={photos.remove}
          onRemoveExisting={(id) => setRemoved((list) => [...list, id])}
          canRemove={(photo) => Boolean(initial && canRemovePhoto(initial, photo, vehicles, me))}
        />
      </Card>

      <Card className="space-y-5">
        <CardTitle icon={Layers}>Where is your car?</CardTitle>
        <div>
          <label htmlFor={ids.bay} className="mb-2 block text-sm font-semibold text-text-secondary">
            Parking bay number
          </label>
          <input
            id={ids.bay}
            value={bay}
            onChange={(event) => setBay(event.target.value)}
            placeholder="e.g. 128"
            maxLength={LIMITS.bay}
            autoCapitalize="characters"
            autoComplete="off"
            enterKeyHint="done"
            className={`${inputClass} h-20 text-center text-4xl! font-extrabold tracking-wider text-heading placeholder:text-2xl placeholder:font-semibold placeholder:tracking-normal`}
          />
        </div>
        <ChipSelect label="Floor" options={FLOORS} value={floor} onChange={setFloor} placeholder="e.g. P3 or Level 6" maxLength={LIMITS.floor} />
        <ChipSelect label="Zone / section" options={ZONES} value={zone} onChange={setZone} placeholder="e.g. Blue, G or North" maxLength={LIMITS.zone} />
      </Card>

      <Card>
        <CardTitle icon={MapPin}>Location</CardTitle>
        <LocationCapture location={location} />
        <label htmlFor={ids.place} className="mt-4 mb-2 block text-sm font-semibold text-text-secondary">
          Place name <span className="font-normal">(type it if there&apos;s no GPS)</span>
        </label>
        <input
          id={ids.place}
          value={place}
          onChange={(event) => setPlace(event.target.value)}
          placeholder="e.g. Pavilion KL, office tower B"
          maxLength={LIMITS.location}
          autoComplete="off"
          enterKeyHint="done"
          className={`${inputClass} min-h-12 font-medium`}
        />
        {suggestions.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2" aria-label="Places you've parked before">
            {suggestions.map((s) => (
              <button key={s.name} type="button" onClick={() => setPlace(s.name)} className={`${chipClass(false)} text-sm`}>
                {s.nearby && <MapPin aria-hidden className="mr-1 inline size-3.5" />}
                {s.name}
              </button>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <CardTitle icon={StickyNote}>Notes</CardTitle>
        <label htmlFor={ids.notes} className="sr-only">
          Notes
        </label>
        <textarea
          id={ids.notes}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="e.g. Near the lift lobby, beside the pay machine"
          rows={3}
          maxLength={LIMITS.notes}
          className={`${inputClass} resize-y py-3`}
        />
        {voice.supported && (
          <div className="mt-3">
            <Button
              variant={voice.listening ? "danger" : "soft"}
              className="w-full"
              onClick={() => {
                setHeard(null);
                if (voice.listening) voice.stop();
                else voice.start();
              }}
            >
              {voice.listening ? <Square aria-hidden className="size-5" /> : <Mic aria-hidden className="size-5" />}
              {voice.listening ? "Stop listening" : "Speak instead of typing"}
            </Button>
            <p className="mt-2 text-sm text-text-secondary">
              Try saying “floor B2, bay 128, near the lift lobby”.
            </p>
          </div>
        )}
        {voice.listening && (
          <p role="status" className="mt-2 flex items-center gap-2 font-semibold text-error-ink">
            <span aria-hidden className="size-2 shrink-0 animate-pulse rounded-full bg-error" />
            Listening… {voice.interim || "speak now"}
          </p>
        )}
        {!voice.listening && heard && (
          <p role="status" className="mt-2 font-semibold text-success-ink">
            {heard}
          </p>
        )}
        {voice.error && (
          <p role="alert" className="mt-2 text-sm font-semibold text-error-ink">
            {voice.error}
          </p>
        )}
      </Card>

      <Card className="space-y-4">
        <CardTitle icon={Clock}>Time{canRemind ? " & reminder" : ""}</CardTitle>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-text-secondary">Parked at</p>
            <p className="font-semibold">
              {parkedAt ? "Custom time" : initial ? formatDateTime(initial.parkedAt, now || undefined) : "Now"}
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              setParkedAt(parkedAt ? null : toLocalInputValue(initial?.parkedAt ?? new Date().toISOString()))
            }
          >
            {parkedAt ? "Reset" : "Change"}
          </Button>
        </div>
        {parkedAt !== null && (
          <>
            <label htmlFor={ids.time} className="sr-only">
              Parked date and time
            </label>
            <input
              id={ids.time}
              type="datetime-local"
              value={parkedAt}
              onChange={(event) => setParkedAt(event.target.value)}
              className={`${inputClass} min-h-12 font-semibold`}
            />
          </>
        )}
        {canRemind && <ReminderPicker value={reminder} onChange={setReminder} keepIso={keepIso} />}
      </Card>
      </div>

      <div className="sticky bottom-[calc(-1*env(safe-area-inset-bottom))] z-10 -mx-4 bg-linear-to-t from-background via-background/95 to-transparent px-4 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))] [@media(max-height:32rem)]:static">
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={step !== null}>
          {!step && <Check aria-hidden className="size-6" />}
          {step ? stepLabels[step] : submitLabel}
        </Button>
      </div>
    </form>
  );
}
