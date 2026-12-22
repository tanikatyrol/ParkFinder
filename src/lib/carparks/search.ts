/** Destination search, run entirely on the phone over places.json. */
import { distanceMeters } from "../geo";
import type { LatLon } from "./data";
import type { Place, PlaceEntry, PlaceKind } from "./types";

/** Bigger destinations first when names match equally well. */
const KIND_WEIGHT: Record<PlaceKind, number> = {
  mall: 25,
  area: 22,
  station: 20,
  airport: 20,
  sight: 12,
  hospital: 12,
  campus: 12,
  venue: 8,
  carpark: 8,
  hotel: 5,
  building: 3,
};

export const KIND_LABEL: Record<PlaceKind, string> = {
  area: "Area",
  mall: "Mall",
  station: "Station",
  airport: "Airport",
  hospital: "Hospital",
  campus: "Campus",
  sight: "Attraction",
  venue: "Venue",
  hotel: "Hotel",
  building: "Building",
  carpark: "Car park",
};

export const normalise = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

export interface SearchIndex {
  place: Place;
  /** The name and any other names, normalised. */
  keys: string[];
}

/** What people here actually type. */
const SHORT_FORMS: [RegExp, string][] = [
  [/\bkuala lumpur\b/g, "kl"],
  [/\bpetaling jaya\b/g, "pj"],
  [/\bjohor bahru\b/g, "jb"],
  [/\bkota kinabalu\b/g, "kk"],
  [/\bjalan\b/g, "jln"],
  [/\bbukit\b/g, "bkt"],
  [/\bsungai\b/g, "sg"],
  [/\btaman\b/g, "tmn"],
];

const shorten = (key: string) => SHORT_FORMS.reduce((text, [long, short]) => text.replace(long, short), key);

export function buildIndex(entries: PlaceEntry[]): SearchIndex[] {
  return entries.map(([name, kind, latitude, longitude, area, aliases]) => {
    const keys = [name, ...(aliases ? aliases.split("; ") : [])].map(normalise);
    for (const key of [...keys]) {
      const short = shorten(key);
      if (short !== key) keys.push(short);
    }
    return { place: { name, kind, latitude, longitude, area: area || undefined }, keys };
  });
}

function matchScore(key: string, query: string, words: string[], compact: string): number {
  if (key === query) return 100;
  if (key.startsWith(query)) return 70;
  if (words.every((word) => key.startsWith(word) || key.includes(` ${word}`))) return 45;
  // "midvalley" or "klsentral", typed without spaces.
  return compact.length >= 4 && key.replaceAll(" ", "").includes(compact) ? 30 : 0;
}

export function searchPlaces(index: SearchIndex[], query: string, here: LatLon | null = null, limit = 8): Place[] {
  const wanted = normalise(query);
  if (wanted.length < 2) return [];
  const words = wanted.split(" ");
  const compact = wanted.replaceAll(" ", "");
  const found: { place: Place; score: number }[] = [];
  for (const { place, keys } of index) {
    let match = 0;
    for (let i = 0; i < keys.length; i++) {
      // A match on another name counts a little less than on the name itself.
      match = Math.max(match, matchScore(keys[i], wanted, words, compact) * (i ? 0.9 : 1));
    }
    if (!match) continue;
    const away = here ? Math.min(20, distanceMeters(here, place) / 10_000) : 0;
    found.push({ place, score: match + KIND_WEIGHT[place.kind] - away - keys[0].length / 10 });
  }
  return found
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((f) => f.place);
}
