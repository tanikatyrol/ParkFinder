/**
 * Reads the car park files in /data. They are split into map squares, so a
 * phone only downloads the area it is looking at.
 */
import { distanceMeters } from "../geo";
import type { CarPark, DataIndex, PlaceEntry } from "./types";

export interface LatLon {
  latitude: number;
  longitude: number;
}

export interface Hit {
  carPark: CarPark;
  /** Straight-line distance from where the search was made. */
  metres: number;
}

/** Search wider until there's a real choice. */
export const RADII = [800, 2000, 5000, 15000] as const;
const ENOUGH = 8;

const cache = new Map<string, Promise<unknown>>();

function load<T>(path: string): Promise<T> {
  let request = cache.get(path) as Promise<T> | undefined;
  if (!request) {
    request = fetch(`/data/${path}`).then((response) => {
      if (!response.ok) throw new Error(`Car park data ${path}: ${response.status}`);
      return response.json() as Promise<T>;
    });
    cache.set(path, request);
    request.catch(() => cache.delete(path)); // so "Try again" really tries again
  }
  return request;
}

export const loadIndex = () => load<DataIndex>("index.json");
export const loadPlaces = () => load<PlaceEntry[]>("places.json");
const loadCell = (key: string) => load<CarPark[]>(`parking/${key}.json`);

export const cellKey = ({ latitude, longitude }: LatLon, size: number) =>
  `${Math.floor(latitude / size)}_${Math.floor(longitude / size)}`;

/** Every map square that a circle of `radius` metres touches. */
export function cellsAround({ latitude, longitude }: LatLon, radius: number, size: number): string[] {
  const dLat = radius / 111_000;
  const dLon = radius / (111_000 * Math.cos((latitude * Math.PI) / 180));
  const keys: string[] = [];
  for (let row = Math.floor((latitude - dLat) / size); row <= Math.floor((latitude + dLat) / size); row++) {
    for (let column = Math.floor((longitude - dLon) / size); column <= Math.floor((longitude + dLon) / size); column++) {
      keys.push(`${row}_${column}`);
    }
  }
  return keys;
}

export const pointOf = (carPark: CarPark): LatLon => ({ latitude: carPark.at[0], longitude: carPark.at[1] });

/**
 * Car parks around a point, nearest first, and how far the search had to reach.
 * With `wanted` (e.g. free ones only) it widens until there's a choice of those.
 */
export async function findNearby(
  at: LatLon,
  wanted: (carPark: CarPark) => boolean = () => true,
): Promise<{ hits: Hit[]; radius: number }> {
  const index = await loadIndex();
  for (const radius of RADII) {
    const keys = cellsAround(at, radius, index.cellDegrees).filter((key) => key in index.cells);
    const hits = (await Promise.all(keys.map(loadCell)))
      .flat()
      .filter(wanted)
      .map((carPark) => ({ carPark, metres: distanceMeters(at, pointOf(carPark)) }))
      .filter((hit) => hit.metres <= radius)
      .sort((a, b) => a.metres - b.metres);
    if (hits.length >= ENOUGH || radius === RADII[RADII.length - 1]) return { hits, radius };
  }
  return { hits: [], radius: RADII[0] }; // unreachable; keeps TypeScript happy
}

/** One car park by id; its position says which map square to read. */
export async function findCarPark(id: string, at: LatLon): Promise<CarPark | null> {
  const index = await loadIndex();
  const cell = cellKey(at, index.cellDegrees);
  if (!(cell in index.cells)) return null;
  return (await loadCell(cell)).find((carPark) => carPark.id === id) ?? null;
}

export const carParkHref = (carPark: CarPark) => `/carpark?id=${carPark.id}&at=${carPark.at[0]},${carPark.at[1]}`;
