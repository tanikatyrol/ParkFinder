/**
 * The last car park search, kept while the app is open so "Back" returns to
 * it and a car park page can say how far away it is.
 */
import type { Hit, LatLon } from "./data";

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
} = { visited: false, origin: null, results: {}, filter: "all", view: "list", shown: 20 };
