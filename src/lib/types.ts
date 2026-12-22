/**
 * Domain model. Field names are camelCase in the app; `supabase-remote.ts` maps
 * them to the snake_case database columns.
 */

export interface ParkingPhoto {
  id: string;
  /** Object path inside the private Supabase Storage bucket. `null` until uploaded. */
  storagePath: string | null;
  createdAt: string;
}

export interface ParkingDetails {
  /** Place name, e.g. "Pavilion Kuala Lumpur". */
  parkingLocation: string;
  floor: string;
  parkingZone: string;
  parkingBay: string;
  notes: string;
  latitude: number | null;
  longitude: number | null;
  /** GPS accuracy radius in metres, when known. */
  locationAccuracy: number | null;
  parkedAt: string;
  remindAt: string | null;
}

export interface ParkingSession extends ParkingDetails {
  id: string;
  userId: string;
  /** Set when the driver has found the car (or saved a newer spot). */
  endedAt: string | null;
  createdAt: string;
  updatedAt: string;
  photos: ParkingPhoto[];
}

/** How a record relates to the server copy. Without accounts, everything stays "synced". */
export type SyncState = "synced" | "pending" | "deleted";

export interface LocalPhoto extends ParkingPhoto {
  state: SyncState;
}

export interface LocalSession extends Omit<ParkingSession, "photos"> {
  photos: LocalPhoto[];
  state: SyncState;
  /** Bumped on every local change so sync never overwrites newer edits. */
  rev: number;
  syncError?: string;
}
