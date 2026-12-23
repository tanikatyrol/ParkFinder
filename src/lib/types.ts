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
  /** Which vehicle is parked. Missing or null means your first one. */
  vehicleId?: string | null;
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
  /** True once the server has had this record. */
  uploaded?: boolean;
  /** What changed since the last upload. Only used for records saved by someone else. */
  changed?: (keyof ParkingDetails | "endedAt")[];
}

/** Someone a vehicle is shared with. */
export interface VehicleMember {
  userId: string;
  /** Their email address. */
  label: string;
  joinedAt: string;
}

export interface Vehicle {
  id: string;
  /** Who added it, and the only one who can rename, share or delete it. */
  ownerId: string;
  name: string;
  plate: string;
  /** The owner's email address, for the people it's shared with. */
  ownerLabel: string | null;
  members: VehicleMember[];
  createdAt: string;
  updatedAt: string;
}

export interface LocalVehicle extends Vehicle {
  state: SyncState;
  rev: number;
}
