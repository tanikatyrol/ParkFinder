/**
 * More than one vehicle, and vehicles shared with family.
 *
 * Until someone adds, renames or shares a vehicle there are no vehicle records:
 * everything belongs to an implied "My car". Records without a vehicle always
 * count as your first one, so older records and older phones keep working.
 */
import type { LocalSession, LocalVehicle } from "./types";

export const DEFAULT_VEHICLE_NAME = "My car";

export interface VehicleChoice {
  /** null stands for "My car" before it has been set up. */
  id: string | null;
  name: string;
  plate: string;
  /** False for a car someone else shares with you. */
  mine: boolean;
  record: LocalVehicle | null;
}

const byAge = (a: LocalVehicle, b: LocalVehicle) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);

/**
 * Where records without a vehicle belong: the first one you set up (it takes
 * your account's id, so two phones can't each create their own), else your oldest.
 */
export function primaryVehicle(vehicles: LocalVehicle[], me: string): LocalVehicle | undefined {
  const mine = vehicles.filter((v) => v.ownerId === me);
  return mine.find((v) => v.id === me) ?? mine.sort(byAge)[0];
}

/** Everything you can park: your vehicles first, then ones shared with you. */
export function vehicleChoices(vehicles: LocalVehicle[], me: string): VehicleChoice[] {
  const choice = (v: LocalVehicle): VehicleChoice => ({
    id: v.id,
    name: v.name,
    plate: v.plate,
    mine: v.ownerId === me,
    record: v,
  });
  const primary = primaryVehicle(vehicles, me);
  const own = vehicles
    .filter((v) => v.ownerId === me)
    .sort((a, b) => Number(b.id === primary?.id) - Number(a.id === primary?.id) || byAge(a, b))
    .map(choice);
  const shared = vehicles.filter((v) => v.ownerId !== me).sort(byAge).map(choice);
  const implied: VehicleChoice = { id: null, name: DEFAULT_VEHICLE_NAME, plate: "", mine: true, record: null };
  return [...(own.length ? own : [implied]), ...shared];
}

/** The id of the vehicle a record counts for (null: the implied "My car"). */
export function vehicleKey(
  session: { vehicleId?: string | null },
  vehicles: LocalVehicle[],
  me: string,
): string | null {
  const id = session.vehicleId;
  if (id && vehicles.some((v) => v.id === id)) return id;
  return primaryVehicle(vehicles, me)?.id ?? null;
}

/** The current spot of each parked vehicle, newest first. `sessions` must be newest first. */
export function parkedSpots(sessions: LocalSession[], vehicles: LocalVehicle[], me: string): LocalSession[] {
  const seen = new Set<string | null>();
  return sessions.filter((session) => {
    if (session.endedAt) return false;
    const key = vehicleKey(session, vehicles, me);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** The vehicle to start a new spot with: the one you saved last. */
export function usualVehicle(sessions: LocalSession[], vehicles: LocalVehicle[], me: string): string | null {
  const choices = vehicleChoices(vehicles, me);
  const last = sessions
    .filter((s) => s.userId === me)
    .reduce<LocalSession | null>((a, b) => (a && a.createdAt > b.createdAt ? a : b), null);
  if (last) return vehicleKey(last, vehicles, me);
  // Someone who has just joined a shared car, with nothing of their own yet.
  // With no shared car either, that's the implied "My car" (never an empty list).
  return (choices.find((c) => !c.mine) ?? choices[0])?.id ?? null;
}

/** Only the person who saved a record, or the owner of its vehicle, may delete it. */
export function canDelete(session: LocalSession, vehicles: LocalVehicle[], me: string): boolean {
  if (session.userId === me) return true;
  return vehicles.some((v) => v.id === session.vehicleId && v.ownerId === me);
}

/** Your own photos, or any photo on a record you're allowed to delete. */
export function canRemovePhoto(
  session: LocalSession,
  photo: { storagePath: string | null },
  vehicles: LocalVehicle[],
  me: string,
): boolean {
  // Not uploaded yet means it was added on this phone.
  return canDelete(session, vehicles, me) || !photo.storagePath || photo.storagePath.startsWith(`${me}/`);
}

/** "mum@example.com" → "mum", short enough to sit in a line of text. */
export function personName(label: string | null | undefined): string {
  return label?.split("@")[0] || "someone";
}

/** Who saved a record, when it wasn't you. */
export function savedBy(session: LocalSession, vehicles: LocalVehicle[], me: string): string | null {
  if (session.userId === me) return null;
  const vehicle = vehicles.find((v) => v.id === session.vehicleId);
  if (!vehicle) return "someone";
  if (vehicle.ownerId === session.userId) return personName(vehicle.ownerLabel);
  return personName(vehicle.members.find((m) => m.userId === session.userId)?.label);
}
