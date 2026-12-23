import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { moveLocalRecords } from "@/lib/data/local";
import { ParkingStore } from "@/lib/data/store";
import { changedColumns } from "@/lib/data/supabase-remote";
import { SyncEngine } from "@/lib/data/sync";
import { inviteCode, inviteLink } from "@/lib/invite";
import type { ParkingDetails, ParkingSession, Vehicle } from "@/lib/types";
import { canDelete, canRemovePhoto, parkedSpots, savedBy, usualVehicle, vehicleChoices } from "@/lib/vehicles";
import { FakeRemote } from "./fake-remote";

const details = (over: Partial<ParkingDetails> = {}): ParkingDetails => ({
  parkingLocation: "Suria KLCC",
  floor: "B2",
  parkingZone: "",
  parkingBay: "128",
  notes: "",
  latitude: null,
  longitude: null,
  locationAccuracy: null,
  parkedAt: "2026-12-20T08:00:00.000Z",
  remindAt: null,
  ...over,
});
const at = (day: number) => ({ parkedAt: `2026-12-${day}T08:00:00.000Z` });

let run = 0;
let me: string;
let store: ParkingStore;
let remote: FakeRemote;
let engine: SyncEngine;

beforeEach(() => {
  me = `driver-${++run}`;
  store = new ParkingStore({ userId: me, syncing: true });
  remote = new FakeRemote();
  engine = new SyncEngine(store, remote);
});

const names = async () => (await store.vehicles()).map((v) => v.name).sort();
const spots = async () => parkedSpots(await store.list(), await store.vehicles(), me);
const vehicle = async (name: string) => (await store.vehicles()).find((v) => v.name === name)!;

describe("more than one vehicle", () => {
  it("has no vehicle records until they're needed", async () => {
    await store.create(details());
    await engine.sync();
    expect(await store.vehicles()).toHaveLength(0);
    expect(remote.vehicles.size).toBe(0);
    expect(vehicleChoices([], me)).toEqual([{ id: null, name: "My car", plate: "", mine: true, record: null }]);
  });

  it("gives the car you had a record of its own, with its history, when you add another", async () => {
    const old = await store.create(details());
    await engine.sync();

    await store.addVehicle({ name: "Motorbike", plate: "WXY 1" });
    expect(await names()).toEqual(["Motorbike", "My car"]);
    // Its id is the account's, so another phone doing the same can't make a second "My car".
    expect((await vehicle("My car")).id).toBe(me);
    expect((await store.get(old.id))?.vehicleId).toBe(me);
    expect(await spots()).toHaveLength(1);

    await engine.sync();
    expect([...remote.vehicles.values()].map((v) => v.name).sort()).toEqual(["Motorbike", "My car"]);
    expect(remote.sessions.get(old.id)?.vehicleId).toBe(me);
    expect(await store.pendingCount()).toBe(0);
  });

  it("keeps one current spot for each vehicle", async () => {
    const car = await store.create(details(at(18)));
    const bike = await store.addVehicle({ name: "Motorbike", plate: "" });
    const onBike = await store.create(details({ ...at(19), vehicleId: bike.id }));
    expect((await spots()).map((s) => s.id)).toEqual([onBike.id, car.id]);

    const newCar = await store.create(details({ ...at(20), vehicleId: me }));
    expect((await spots()).map((s) => s.id)).toEqual([newCar.id, onBike.id]);
    expect((await store.get(car.id))?.endedAt).toBe(at(20).parkedAt);
  });

  it("closes the older spot when a record moves to another vehicle", async () => {
    const bike = await store.addVehicle({ name: "Motorbike", plate: "" });
    const first = await store.create(details({ ...at(18), vehicleId: me }));
    const second = await store.create(details({ ...at(19), vehicleId: bike.id }));

    await store.update(second.id, { vehicleId: me });
    expect((await spots()).map((s) => s.id)).toEqual([second.id]);
    expect((await store.get(first.id))?.endedAt).toBe(at(19).parkedAt);
  });

  it("keeps the history when a vehicle is deleted", async () => {
    const bike = await store.addVehicle({ name: "Motorbike", plate: "" });
    const ride = await store.create(details({ vehicleId: bike.id }));
    await engine.sync();

    await store.removeVehicle(bike.id);
    await engine.sync();
    expect(await names()).toEqual(["My car"]);
    expect(remote.vehicles.has(bike.id)).toBe(false);
    expect(await store.get(ride.id)).toMatchObject({ vehicleId: me });
    expect((await store.get(ride.id))?.endedAt).not.toBeNull();
    expect(remote.sessions.get(ride.id)).toMatchObject({ vehicleId: me });
  });

  it("starts a new spot with the vehicle you saved last", async () => {
    const bike = await store.addVehicle({ name: "Motorbike", plate: "" });
    await store.create(details({ vehicleId: bike.id }));
    expect(usualVehicle(await store.list(), await store.vehicles(), me)).toBe(bike.id);
  });

  it("brings vehicles along when accounts are switched on", async () => {
    const before = new ParkingStore({ userId: "demo", syncing: false });
    const old = await before.create(details());
    const bike = await before.addVehicle({ name: "Motorbike", plate: "" });
    await before.close();

    await moveLocalRecords(store);
    await engine.sync();
    expect([...remote.vehicles.keys()].sort()).toEqual([bike.id, me].sort());
    expect(remote.sessions.get(old.id)?.vehicleId).toBe(me);
  });
});

/** Mum's car, shared with `me`, with her spot on it. */
function sharedCar() {
  const car: Vehicle = {
    id: `car-${run}`,
    ownerId: "mum",
    name: "Family car",
    plate: "VAB 1234",
    ownerLabel: "mum@example.com",
    members: [{ userId: me, label: "kid@example.com", joinedAt: at(1).parkedAt }],
    createdAt: at(1).parkedAt,
    updatedAt: at(1).parkedAt,
  };
  const spot: ParkingSession = {
    ...details({ ...at(18), remindAt: "2026-12-18T12:00:00.000Z", vehicleId: car.id }),
    id: `mums-${run}`,
    userId: "mum",
    endedAt: null,
    createdAt: at(18).parkedAt,
    updatedAt: at(18).parkedAt,
    photos: [],
  };
  remote.vehicles.set(car.id, car);
  remote.sessions.set(spot.id, spot);
  return { car, spot };
}

describe("a shared family car", () => {
  it("shows the car and its current spot", async () => {
    const { car, spot } = sharedCar();
    await engine.sync();
    const vehicles = await store.vehicles();
    expect(vehicleChoices(vehicles, me).map((c) => [c.name, c.mine])).toEqual([
      ["My car", true],
      ["Family car", false],
    ]);
    expect((await spots()).map((s) => s.id)).toEqual([spot.id]);
    expect(savedBy((await store.list())[0], vehicles, me)).toBe("mum");
    expect(usualVehicle(await store.list(), vehicles, me)).toBe(car.id);
  });

  it("only sends what changed on someone else's record", async () => {
    const { spot } = sharedCar();
    await engine.sync();

    // "I found my car": her spot closes, and only those columns are uploaded.
    await store.update(spot.id, { endedAt: at(19).parkedAt, remindAt: null });
    const [record] = await store.list();
    expect(record.changed).toEqual(["endedAt", "remindAt"]);
    expect(changedColumns(record)).toEqual({ ended_at: at(19).parkedAt, remind_at: null });
  });

  it("doesn't count unchanged fields in a saved form as edits", async () => {
    const { spot } = sharedCar();
    await engine.sync();
    const { parkingLocation, floor, parkingZone, parkingBay, latitude, longitude, locationAccuracy, parkedAt, remindAt } = spot;

    await store.update(spot.id, {
      parkingLocation,
      floor,
      parkingZone,
      parkingBay,
      latitude,
      longitude,
      locationAccuracy,
      parkedAt,
      remindAt,
      notes: "Near the lifts",
    });
    expect((await store.list())[0].changed).toEqual(["notes"]);
  });

  it("closes the other person's spot when you park the car somewhere new", async () => {
    const { car, spot } = sharedCar();
    await engine.sync();
    const mine = await store.create(details({ ...at(20), vehicleId: car.id }));
    expect((await spots()).map((s) => s.id)).toEqual([mine.id]);

    await engine.sync();
    expect(remote.sessions.get(spot.id)).toMatchObject({ userId: "mum", endedAt: at(20).parkedAt });
    expect(remote.sessions.get(mine.id)).toMatchObject({ userId: me, vehicleId: car.id });
  });

  it("lets only the author or the owner delete, and protects others' photos", async () => {
    const { car, spot } = sharedCar();
    await engine.sync();
    const vehicles = await store.vehicles();
    const [hers] = await store.list();
    expect(canDelete(hers, vehicles, me)).toBe(false);
    expect(canDelete(hers, vehicles, "mum")).toBe(true);
    expect(canRemovePhoto(hers, { storagePath: `mum/${spot.id}/1.jpg` }, vehicles, me)).toBe(false);
    expect(canRemovePhoto(hers, { storagePath: `${me}/${spot.id}/2.jpg` }, vehicles, me)).toBe(true);
    const own = await store.create(details({ ...at(20), vehicleId: car.id }));
    expect(canDelete(own, vehicles, "mum")).toBe(true); // her car
    expect(canDelete(own, vehicles, "dad")).toBe(false);
  });

  it("takes the car and its records off the phone once you're removed", async () => {
    const { car } = sharedCar();
    const own = await store.create(details(at(10)));
    await engine.sync();
    remote.vehicles.delete(car.id);
    remote.sessions.clear(); // the server no longer shows them to you
    remote.sessions.set(own.id, { ...(await store.get(own.id))! });

    await engine.sync();
    expect(await store.vehicles()).toHaveLength(0);
    expect((await store.list()).map((s) => s.id)).toEqual([own.id]);
  });

  it("doesn't try to upload a new photo to a record you've lost access to", async () => {
    const { car, spot } = sharedCar();
    await engine.sync();
    remote.offline = true;
    await store.update(spot.id, {}, { add: [new Blob(["jpeg"], { type: "image/jpeg" })] });
    remote.offline = false;
    remote.vehicles.delete(car.id);
    remote.sessions.clear();

    await engine.sync();
    expect(remote.uploads).toBe(0);
    expect(await store.list()).toHaveLength(0);
    expect(engine.current.status).toBe("idle");
  });

  it("keeps a spot you hadn't uploaded yet when you're removed", async () => {
    const { car } = sharedCar();
    await engine.sync();
    remote.offline = true;
    const mine = await store.create(details({ ...at(20), vehicleId: car.id }));
    remote.offline = false;
    remote.vehicles.delete(car.id);
    remote.sessions.clear();

    await engine.sync();
    // It becomes your own car's record; her closed spot (an edit you can no longer send) is dropped.
    expect((await store.list()).map((s) => [s.id, s.vehicleId])).toEqual([[mine.id, null]]);
    expect(remote.sessions.has(mine.id)).toBe(true);
    expect(engine.current.status).toBe("idle");
  });
});

describe("invite links", () => {
  const code = "ab12".repeat(16);

  it("finds the secret in a link or a pasted message", () => {
    const link = inviteLink("https://parkfinder.example", code);
    expect(link).toBe(`https://parkfinder.example/join#invite=${code}`);
    expect(inviteCode(link)).toBe(code);
    expect(inviteCode(`Join my car: ${link} 🙂`)).toBe(code);
    expect(inviteCode(`  ${code.toUpperCase()}`)).toBe(code);
  });

  it("ignores anything else", () => {
    for (const text of ["", "hello", "https://x.my/#access_token=abc", `#invite=${code}ff`, "#invite=1234"]) {
      expect(inviteCode(text)).toBeNull();
    }
  });
});
