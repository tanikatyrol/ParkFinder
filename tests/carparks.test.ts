import "fake-indexeddb/auto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cellKey, cellsAround } from "@/lib/carparks/data";
import {
  carParkSubtitle,
  carParkTitle,
  formatDistance,
  hoursText,
  maxStayText,
  priceText,
} from "@/lib/carparks/describe";
import { buildIndex, searchPlaces } from "@/lib/carparks/search";
import type { CarPark, PlaceEntry } from "@/lib/carparks/types";
import { ParkingStore } from "@/lib/data/store";

const carPark = (facts: Partial<CarPark> = {}): CarPark => ({ id: "w1", at: [3.149, 101.713], ...facts });

describe("car park wording", () => {
  it("describes an unnamed car park by what is beside it", () => {
    expect(carParkTitle(carPark({ type: "multi-storey", near: "Lot 10" }))).toBe("Multi-storey car park near Lot 10");
    expect(carParkTitle(carPark({ area: "Bukit Bintang" }))).toBe("Car park, Bukit Bintang");
    expect(carParkSubtitle(carPark({ name: "P1", near: "Lot 10" }))).toBe("Car park · near Lot 10");
  });

  it("never invents a price", () => {
    expect(priceText(carPark())).toBe("Price not recorded");
    expect(priceText(carPark({ fee: "yes" }))).toBe("Paid, price not recorded");
    expect(priceText(carPark({ fee: "no" }))).toBe("Free");
  });

  it("writes recorded prices the local way", () => {
    expect(priceText(carPark({ charge: "5 MYR" }))).toBe("RM5");
    expect(priceText(carPark({ charge: "RM 2.00" }))).toBe("RM2.00");
    expect(priceText(carPark({ charge: "1.06 MYR/hour" }))).toBe("RM1.06/hour");
    expect(priceText(carPark({ charge: "1.20 SGD/hr" }))).toBe("S$1.20/hr");
    expect(priceText(carPark({ charge: "2" }))).toBe("Listed as 2");
  });

  it("puts opening hours into words", () => {
    expect(hoursText(carPark({ hours: "24/7" }))).toBe("Open 24 hours");
    expect(hoursText(carPark({ hours: "Mo-Su 10:00-22:00" }))).toBe("Daily 10:00–22:00");
    expect(hoursText(carPark({ hours: "Mo-Fr 15:00-23:00; Sa, Su 08:00-23:30" }))).toBe(
      "Mon–Fri 15:00–23:00; Sat, Sun 08:00–23:30",
    );
    expect(hoursText(carPark())).toBeNull();
  });

  it("reads bare maximum stays as minutes", () => {
    expect(maxStayText(carPark({ maxstay: "1440" }))).toBe("24 hours");
    expect(maxStayText(carPark({ maxstay: "90" }))).toBe("90 minutes");
    expect(maxStayText(carPark({ maxstay: "0" }))).toBeNull();
  });

  it("rounds distances", () => {
    expect(formatDistance(3)).toBe("10 m");
    expect(formatDistance(238)).toBe("240 m");
    expect(formatDistance(1260)).toBe("1.3 km");
    expect(formatDistance(12_400)).toBe("12 km");
  });
});

describe("place search", () => {
  const entries: PlaceEntry[] = [
    ["Pavilion Kuala Lumpur", "mall", 3.149, 101.713, "Bukit Bintang", "Pavilion"],
    ["Pavilion Tower", "building", 3.15, 101.714],
    ["1 Utama", "mall", 3.15, 101.615, "Bandar Utama", "One Utama"],
    ["KL Sentral", "station", 3.134, 101.686, "Brickfields"],
    ["Mid Valley Megamall", "mall", 3.118, 101.677],
    ["Café Sentral", "building", 1.3, 103.8],
    ["Jalan Alor", "sight", 3.146, 101.708],
    ["Pavilion Bukit Jalil", "mall", 3.051, 101.671],
  ];
  const index = buildIndex(entries);
  const names = (query: string, here: { latitude: number; longitude: number } | null = null) =>
    searchPlaces(index, query, here).map((p) => p.name);

  it("finds places by other names, without spaces or accents", () => {
    expect(names("one utama")).toEqual(["1 Utama"]);
    expect(names("klsentral")).toEqual(["KL Sentral"]);
    expect(names("midvalley")).toEqual(["Mid Valley Megamall"]);
    expect(names("cafe")).toEqual(["Café Sentral"]);
  });

  it("understands the short forms people type", () => {
    expect(names("pavilion kl")[0]).toBe("Pavilion Kuala Lumpur");
    expect(names("jln alor")).toEqual(["Jalan Alor"]);
    expect(names("pavilion bkt jalil")).toEqual(["Pavilion Bukit Jalil"]);
  });

  it("puts big destinations first and needs two letters", () => {
    expect(names("pavilion")[0]).toBe("Pavilion Kuala Lumpur");
    expect(names("sentral")).toEqual(["KL Sentral", "Café Sentral"]);
    expect(names("p")).toEqual([]);
  });
});

describe("map squares", () => {
  it("covers every square a search circle touches", () => {
    expect(cellKey({ latitude: 3.149, longitude: 101.713 }, 0.25)).toBe("12_406");
    expect(cellsAround({ latitude: 3.149, longitude: 101.713 }, 800, 0.25)).toEqual(["12_406"]);
    // Right beside a corner: four squares.
    expect(cellsAround({ latitude: 3.0001, longitude: 101.7501 }, 800, 0.25).sort()).toEqual(
      ["11_406", "11_407", "12_406", "12_407"],
    );
  });
});

describe("nearby search", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("searches wider until there is a real choice, and reads only the squares it needs", async () => {
    const requested: string[] = [];
    // One car park 100 m away, nine about 1.5 km away, one far off.
    const records = [
      carPark({ id: "w1", at: [3.1499, 101.713] }),
      ...Array.from({ length: 9 }, (_, i) => carPark({ id: `w${i + 2}`, at: [3.1625, 101.713 + i / 10_000] })),
      carPark({ id: "w99", at: [3.2, 101.713] }),
    ];
    vi.stubGlobal("fetch", async (url: string) => {
      requested.push(url);
      return Response.json(
        url === "/data/index.json"
          ? { dataDate: "2026-12-21", cellDegrees: 0.25, parkingCount: 11, cells: { "12_406": 11 } }
          : records,
      );
    });
    const { findNearby, findCarPark } = await import("@/lib/carparks/data");

    const { hits, radius } = await findNearby({ latitude: 3.149, longitude: 101.713 });
    expect(radius).toBe(2000);
    expect(hits.map((h) => h.carPark.id)).toEqual(["w1", "w2", "w3", "w4", "w5", "w6", "w7", "w8", "w9", "w10"]);
    expect(Math.round(hits[0].metres)).toBe(100);
    expect(requested).toEqual(["/data/index.json", "/data/parking/12_406.json"]);

    // Filtering widens the search until there is something to show.
    const far = await findNearby({ latitude: 3.149, longitude: 101.713 }, (c) => c.id === "w99");
    expect(far.radius).toBe(15_000);
    expect(far.hits.map((h) => h.carPark.id)).toEqual(["w99"]);

    expect(await findCarPark("w99", { latitude: 3.2, longitude: 101.713 })).toMatchObject({ id: "w99" });
    expect(await findCarPark("w1", { latitude: 6, longitude: 116 })).toBeNull(); // no data there
  });
});

describe("saved car parks", () => {
  it("keeps a copy and your note until removed", async () => {
    const store = new ParkingStore({ userId: "favourites-test", syncing: false });
    await store.setFavourite(carPark({ id: "w1" }), true);
    await store.setFavourite(carPark({ id: "w2" }), true);
    await store.setFavourite(carPark({ id: "w1" }), true, "RM4 first hour");
    // Editing a note keeps the order; saving again keeps the note.
    await store.setFavourite(carPark({ id: "w1", name: "New name" }), true);
    const saved = await store.favourites();
    expect(saved.map((f) => [f.carPark.id, f.note])).toEqual([
      ["w2", undefined],
      ["w1", "RM4 first hour"],
    ]);
    expect(saved[1].carPark.name).toBe("New name");

    await store.setFavourite(carPark({ id: "w1" }), true, "");
    await store.setFavourite(carPark({ id: "w2" }), false);
    expect((await store.favourites()).map((f) => [f.carPark.id, f.note])).toEqual([["w1", undefined]]);
  });
});
