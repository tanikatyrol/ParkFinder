/**
 * The decisions behind one-tap saving, kept apart from the screen so they can
 * be tested: which car a tap parks, and whether that would replace a spot
 * that is already saved.
 */
import type { LocalSession, LocalVehicle } from "./types";
import { usualVehicle, vehicleChoices, vehicleKey, type VehicleChoice } from "./vehicles";

export interface QuickSavePlan {
  /** The vehicle a one-tap save parks. */
  vehicle: VehicleChoice;
  /** Every vehicle that can be parked, for choosing another one. */
  choices: VehicleChoice[];
  /** The vehicle's current spot, when replacing it needs asking first. */
  replaces: LocalSession | null;
  /** Whose spot it is, when it isn't yours. */
  replacesBy: string | null;
}

/** Spots saved within this long that say nothing about where the car is, from one tap. */
export const QUIET_SPOT_MS = 2 * 60_000;

/** Nothing but a time: no photo, floor, bay, place, note or map position. */
export const isEmptySpot = (session: LocalSession) =>
  !session.photos.length &&
  !session.parkingLocation.trim() &&
  !session.floor.trim() &&
  !session.parkingZone.trim() &&
  !session.parkingBay.trim() &&
  !session.notes.trim() &&
  session.latitude === null;

/** Spots that are current, one per vehicle (the newest of each), newest first. */
function openSpots(sessions: LocalSession[], vehicles: LocalVehicle[], me: string): Map<string | null, LocalSession> {
  const open = new Map<string | null, LocalSession>();
  // `sessions` is newest first.
  for (const session of sessions) {
    if (session.endedAt) continue;
    const key = vehicleKey(session, vehicles, me);
    if (!open.has(key)) open.set(key, session);
  }
  return open;
}

/**
 * Which vehicle a one-tap save parks without asking: the same one the full
 * form starts on (`usualVehicle`), so the two never disagree — the car you
 * saved last, else a car shared with you if you're a newcomer, else your own.
 * `wanted` is a vehicle chosen on the screen; it is only honoured if it still
 * exists.
 */
export function quickVehicle(
  sessions: LocalSession[],
  vehicles: LocalVehicle[],
  me: string,
  wanted?: string | null,
): { vehicle: VehicleChoice; choices: VehicleChoice[] } {
  const choices = vehicleChoices(vehicles, me);
  const chosen = wanted === undefined ? undefined : choices.find((c) => c.id === wanted);
  const usual = usualVehicle(sessions, vehicles, me);
  const vehicle = chosen ?? choices.find((c) => c.id === usual) ?? choices[0];
  return { vehicle, choices };
}

/** Whose spot this is, when it wasn't you who saved it. */
export function whoseSpot(session: LocalSession, vehicles: LocalVehicle[], me: string): string | null {
  if (session.userId === me) return null;
  const vehicle = vehicles.find((v) => v.id === session.vehicleId);
  if (!vehicle) return "someone";
  if (vehicle.ownerId === session.userId) {
    const label = (vehicle.ownerLabel ?? "").trim();
    return label ? label.split(/[\s@]+/)[0] : "the car's owner";
  }
  const member = vehicle.members.find((m) => m.userId === session.userId);
  const label = member?.label.trim() ?? "";
  return label ? label.split(/[\s@]+/)[0] : "someone";
}

/**
 * What one tap would do for this vehicle. `replaces` is the current spot that
 * would go to history, when the person should be asked first: it holds
 * something worth keeping, or belongs to someone else. A spot that is empty
 * and was saved by the same tap a moment ago is simply replaced.
 */
export function planQuickSave(
  sessions: LocalSession[],
  vehicles: LocalVehicle[],
  me: string,
  { wanted, now }: { wanted?: string | null; now: number },
): QuickSavePlan {
  const { vehicle, choices } = quickVehicle(sessions, vehicles, me, wanted);
  const open = openSpots(sessions, vehicles, me);
  const current = open.get(vehicle.id) ?? null;
  const by = current ? whoseSpot(current, vehicles, me) : null;
  const quiet =
    current !== null &&
    by === null &&
    current.remindAt === null &&
    now - Date.parse(current.parkedAt) < QUIET_SPOT_MS &&
    isEmptySpot(current);
  return { vehicle, choices, replaces: current && !quiet ? current : null, replacesBy: by };
}
