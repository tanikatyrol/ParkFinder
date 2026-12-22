/**
 * Car parks and searchable places from OpenStreetMap, as written by
 * scripts/parking-data. A missing field means OpenStreetMap doesn't say.
 */
export interface CarPark {
  id: string;
  /** Latitude, longitude. */
  at: [number, number];
  name?: string;
  type?: string;
  fee?: "yes" | "no";
  /** The price as recorded, e.g. "RM4/h". */
  charge?: string;
  /** OpenStreetMap opening_hours, e.g. "24/7" or "Mo-Su 10:00-22:00". */
  hours?: string;
  capacity?: number;
  access?: string;
  height?: string;
  maxstay?: string;
  operator?: string;
  address?: string;
  covered?: boolean;
  parkRide?: boolean;
  /** Accessible (disabled) spaces. */
  disabled?: number;
  /** When the car park was last edited in OpenStreetMap. */
  edited?: string;
  /** A recognisable place beside it, and the neighbourhood. */
  near?: string;
  area?: string;
}

export type PlaceKind =
  | "area"
  | "mall"
  | "station"
  | "airport"
  | "hospital"
  | "campus"
  | "sight"
  | "venue"
  | "hotel"
  | "building"
  | "carpark";

/** name, kind, latitude, longitude, neighbourhood, other names */
export type PlaceEntry = [string, PlaceKind, number, number, string?, string?];

export interface Place {
  name: string;
  kind: PlaceKind;
  latitude: number;
  longitude: number;
  area?: string;
}

export interface DataIndex {
  dataDate: string | null;
  cellDegrees: number;
  parkingCount: number;
  /** Map squares that have car parks, with how many each. */
  cells: Record<string, number>;
}

export interface Favourite {
  /** A copy, so saved car parks show offline and survive data refreshes. */
  carPark: CarPark;
  savedAt: string;
  /** Your own price or tip. */
  note?: string;
}
