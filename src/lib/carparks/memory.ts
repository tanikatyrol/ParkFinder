/**
 * The last car park search, kept while the app is open so "Back" returns to
 * it and a car park page can say how far away it is.
 */
import type { Hit, LatLon } from "./data";
import type { CarPark, Place } from "./types";

export type Origin = LatLon & ({ kind: "me" } | { kind: "place"; name: string });
export type Filter = "all" | "saved" | "free" | "covered";

export const originKey = (origin: Origin) => `${origin.kind}:${origin.latitude},${origin.longitude}`;

export const searchMemory: {
  /** The car park list has been opened, so "Back" can return to it. */
  visited: boolean;
  origin: Origin | null;
  /** Results by place and filter, so "Back" shows them at once. */
  results: Record<string, { hits: Hit[]; radius: number }>;
  filter: Filter;
  view: "list" | "map";
  /** How many results were on screen. */
  shown: number;
  /** What Home asked the car park screen to do when it opens. */
  intent: "search" | "near" | "saved" | null;
  /** The car park just tapped, so its page can show it straight away. */
  opened: CarPark | null;
} = { visited: false, origin: null, results: {}, filter: "all", view: "list", shown: 20, intent: null, opened: null };

/** Makes the car park screen show a searched place when it opens. */
export function searchFor(place: Place) {
  searchMemory.origin = { kind: "place", name: place.name, latitude: place.latitude, longitude: place.longitude };
  searchMemory.shown = 20;
  if (searchMemory.filter === "saved") searchMemory.filter = "all";
}
