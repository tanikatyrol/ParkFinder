/** One-tap saving: which car a tap parks, and when it must ask first. */
import { describe, expect, it } from "vitest";
import { isEmptySpot, planQuickSave, quickVehicle, whoseSpot } from "@/lib/parking-desk";
import type { LocalSession, LocalVehicle } from "@/lib/types";

const me = "me";
const mum = "mum";
const now = Date.parse("2026-12-24T10:00:00.000Z");

function spot(id: string, changes: Partial<LocalSession> = {}): LocalSession {
  const parkedAt = new Date(now - 3_600_000).toISOString();
  return {
    id,
    userId: me,
    parkingLocation: "",
    floor: "",
    parkingZone: "",
    parkingBay: "",
    notes: "",
    latitude: null,
    longitude: null,
    locationAccuracy: null,
    parkedAt,
    remindAt: null,
    vehicleId: null,
    endedAt: null,
    createdAt: parkedAt,
    updatedAt: parkedAt,
    photos: [],
    state: "synced",
    rev: 1,
    ...changes,
  };
}

function vehicle(id: string, ownerId: string, name: string, changes: Partial<LocalVehicle> = {}): LocalVehicle {
  return {
    id,
    ownerId,
    name,
    plate: "",
    ownerLabel: ownerId === mum ? "mum@example.com" : "me@example.com",
    members: ownerId === mum ? [{ userId: me, label: "Me", joinedAt: new Date(now).toISOString() }] : [],
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    state: "synced",
    rev: 1,
    ...changes,
  };
}

const plan = (sessions: LocalSession[], vehicles: LocalVehicle[], wanted?: string | null) =>
  planQuickSave(sessions, vehicles, me, { wanted, now });

describe("the car a one-tap save parks", () => {
  it("is your own car when you have only one", () => {
    const { vehicle: chosen, choices } = quickVehicle([], [], me);
    expect(chosen.name).toBe("My car");
    expect(chosen.id).toBeNull();
    expect(choices).toHaveLength(1);
  });

  it("is the car you saved on last", () => {
    const cars = [vehicle("car", me, "Myvi"), vehicle("bike", me, "Motorbike", { createdAt: "2026-12-02T00:00:00.000Z" })];
    const sessions = [spot("s1", { vehicleId: "bike" })];
    expect(quickVehicle(sessions, cars, me).vehicle.name).toBe("Motorbike");
  });

  it("is the shared car for someone who has just joined one", () => {
    const cars = [vehicle("family", mum, "Family car")];
    expect(quickVehicle([], cars, me).vehicle.name).toBe("Family car");
  });

  it("is the one chosen on the screen, while it still exists", () => {
    const cars = [vehicle("car", me, "Myvi"), vehicle("bike", me, "Motorbike", { createdAt: "2026-12-02T00:00:00.000Z" })];
    expect(quickVehicle([], cars, me, "bike").vehicle.name).toBe("Motorbike");
    // A car that was deleted meanwhile falls back to the usual one: your first own car.
    expect(quickVehicle([], cars, me, "gone").vehicle.id).toBe("car");
    // Choosing the implied "My car" only works while there is one: with your own cars set up, it's no longer offered.
    expect(quickVehicle([], cars, me, null).vehicle.id).toBe("car");
    expect(quickVehicle([], [vehicle("family", "mum", "Family car")], me, null).vehicle.name).toBe("My car");
  });
});

describe("asking before a one-tap save replaces a spot", () => {
  it("doesn't ask when nothing is parked yet", () => {
    expect(plan([], []).replaces).toBeNull();
  });

  it("doesn't ask when the only spot for that car is already in history", () => {
    expect(plan([spot("old", { endedAt: new Date(now - 60_000).toISOString(), parkingBay: "7" })], []).replaces).toBeNull();
  });

  it("asks when the current spot holds details worth keeping", () => {
    const current = spot("current", { parkingLocation: "Pavilion KL", parkingBay: "128" });
    expect(plan([current], []).replaces?.id).toBe("current");
    expect(plan([current], []).replacesBy).toBeNull();
  });

  it("asks when the current spot has a map position, a photo or a reminder", () => {
    expect(plan([spot("gps", { latitude: 3.15, longitude: 101.71 })], []).replaces?.id).toBe("gps");
    expect(plan([spot("photo", { photos: [{ id: "p", storagePath: null, createdAt: "", state: "synced" }] })], []).replaces?.id).toBe(
      "photo",
    );
    expect(plan([spot("bell", { remindAt: new Date(now + 60_000).toISOString() })], []).replaces?.id).toBe("bell");
  });

  it("doesn't ask twice for the same tap: an empty spot saved a moment ago is replaced quietly", () => {
    const justNow = spot("quiet", { parkedAt: new Date(now - 20_000).toISOString() });
    expect(isEmptySpot(justNow)).toBe(true);
    expect(plan([justNow], []).replaces).toBeNull();
  });

  it("does ask about an empty spot saved long enough ago to have been meant", () => {
    const earlier = spot("earlier", { parkedAt: new Date(now - 10 * 60_000).toISOString() });
    expect(plan([earlier], []).replaces?.id).toBe("earlier");
  });

  it("asks, and names them, when the current spot is someone else's", () => {
    const cars = [vehicle("family", mum, "Family car")];
    const hers = spot("hers", { userId: mum, vehicleId: "family" });
    const result = plan([hers], cars);
    expect(result.replaces?.id).toBe("hers");
    expect(result.replacesBy).toBe("mum");
    expect(whoseSpot(hers, cars, me)).toBe("mum");
    expect(whoseSpot(spot("mine"), [], me)).toBeNull();
  });

  it("only looks at the car that is about to be parked", () => {
    const cars = [vehicle("car", me, "Myvi"), vehicle("bike", me, "Motorbike", { createdAt: "2026-12-02T00:00:00.000Z" })];
    const myviParked = spot("myvi", { vehicleId: "car", parkingBay: "4" });
    expect(plan([myviParked], cars, "bike").replaces).toBeNull();
    expect(plan([myviParked], cars, "car").replaces?.id).toBe("myvi");
  });
});
