/**
 * Talks to Supabase Postgres and Storage. Row Level Security limits everything
 * to the signed-in user's records, and those of vehicles shared with them.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { PHOTO_BUCKET } from "../config";
import type { LocalPhoto, LocalSession, ParkingSession, Vehicle } from "../types";
import { RemoteError, type RemoteStore } from "./sync";

export interface SessionRow {
  id: string;
  user_id: string;
  parking_location: string | null;
  floor: string | null;
  parking_zone: string | null;
  parking_bay: string | null;
  notes: string | null;
  latitude: number | null;
  longitude: number | null;
  location_accuracy: number | null;
  parked_at: string;
  ended_at: string | null;
  remind_at: string | null;
  vehicle_id: string | null;
  created_at: string;
  updated_at: string;
  parking_photos?: { id: string; photo_url: string; created_at: string }[];
}

export interface VehicleRow {
  id: string;
  owner_id: string;
  name: string;
  plate: string | null;
  owner_label: string | null;
  created_at: string;
  updated_at: string;
  vehicle_members?: { user_id: string; label: string; joined_at: string }[];
}

/** What a shared car's invite says before you accept it. */
export interface InviteInfo {
  vehicleId: string;
  name: string;
  plate: string;
  ownerLabel: string | null;
  /** You already have access. */
  joined: boolean;
}

/** One folder per uploader: you can only write to your own. */
export const photoPath = (userId: string, sessionId: string, photoId: string) =>
  `${userId}/${sessionId}/${photoId}.jpg`;

// Postgres returns "+00:00" offsets; normalise so ISO strings compare correctly.
const iso = (value: string) => new Date(value).toISOString();
const isoOrNull = (value: string | null) => (value ? iso(value) : null);

export function fromRow(row: SessionRow): ParkingSession {
  return {
    id: row.id,
    userId: row.user_id,
    parkingLocation: row.parking_location ?? "",
    floor: row.floor ?? "",
    parkingZone: row.parking_zone ?? "",
    parkingBay: row.parking_bay ?? "",
    notes: row.notes ?? "",
    latitude: row.latitude,
    longitude: row.longitude,
    locationAccuracy: row.location_accuracy,
    parkedAt: iso(row.parked_at),
    endedAt: isoOrNull(row.ended_at),
    remindAt: isoOrNull(row.remind_at),
    vehicleId: row.vehicle_id ?? null,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    photos: (row.parking_photos ?? [])
      .map((p) => ({ id: p.id, storagePath: p.photo_url, createdAt: iso(p.created_at) }))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  };
}

export function toRow(session: ParkingSession, userId: string): Omit<SessionRow, "parking_photos"> {
  return {
    id: session.id,
    user_id: userId,
    parking_location: session.parkingLocation || null,
    floor: session.floor || null,
    parking_zone: session.parkingZone || null,
    parking_bay: session.parkingBay || null,
    notes: session.notes || null,
    latitude: session.latitude,
    longitude: session.longitude,
    location_accuracy: session.locationAccuracy,
    parked_at: session.parkedAt,
    ended_at: session.endedAt,
    remind_at: session.remindAt,
    vehicle_id: session.vehicleId ?? null,
    created_at: session.createdAt,
    updated_at: session.updatedAt,
  };
}

/** The columns behind each field, for uploading only what changed. */
const COLUMNS: Record<NonNullable<LocalSession["changed"]>[number], (keyof SessionRow)[]> = {
  parkingLocation: ["parking_location"],
  floor: ["floor"],
  parkingZone: ["parking_zone"],
  parkingBay: ["parking_bay"],
  notes: ["notes"],
  latitude: ["latitude"],
  longitude: ["longitude"],
  locationAccuracy: ["location_accuracy"],
  parkedAt: ["parked_at"],
  remindAt: ["remind_at"],
  vehicleId: ["vehicle_id"],
  endedAt: ["ended_at"],
};

export function changedColumns(session: LocalSession): Partial<SessionRow> {
  const row = toRow(session, session.userId);
  const columns = (session.changed ?? []).flatMap((field) => COLUMNS[field]);
  return Object.fromEntries(columns.map((column) => [column, row[column as keyof typeof row]]));
}

export function fromVehicleRow(row: VehicleRow): Vehicle {
  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    plate: row.plate ?? "",
    ownerLabel: row.owner_label,
    members: (row.vehicle_members ?? [])
      .map((m) => ({ userId: m.user_id, label: m.label, joinedAt: iso(m.joined_at) }))
      .sort((a, b) => a.joinedAt.localeCompare(b.joinedAt)),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

interface Failure {
  message: string;
  name?: string;
  status?: number;
  statusCode?: string;
  code?: string;
}

function check(error: Failure | null, status?: number) {
  if (!error) return;
  // Supabase clients report network failures as status 0 or "Unknown" storage errors.
  const network = status === 0 || error.name === "StorageUnknownError";
  let message = error.message;
  if (error.code === "42501") message = "Database permissions are missing — run the SQL setup script in Supabase.";
  if (error.code === "PGRST205" || error.code === "42P01") {
    message = "Database tables not found — run the SQL setup script in Supabase.";
  }
  if (/bucket not found/i.test(message)) message = "Photo storage not found — run the SQL setup script in Supabase.";
  if (error.code === "PGRST202") message = "This isn't set up yet — run the SQL setup scripts in Supabase.";
  throw new RemoteError(message, network);
}

export class SupabaseRemote implements RemoteStore {
  constructor(
    private client: SupabaseClient,
    private userId: string,
  ) {}

  private get bucket() {
    return this.client.storage.from(PHOTO_BUCKET);
  }

  async isReady() {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
    const { data } = await this.client.auth.getSession();
    return data.session?.user.id === this.userId;
  }

  async fetchVehicles() {
    const { data, error, status } = await this.client
      .from("vehicles")
      .select("*, vehicle_members(user_id, label, joined_at)")
      .order("created_at");
    check(error, status);
    return ((data ?? []) as VehicleRow[]).map(fromVehicleRow);
  }

  async upsertVehicle(vehicle: Vehicle) {
    const { error, status } = await this.client.from("vehicles").upsert(
      {
        id: vehicle.id,
        owner_id: this.userId,
        name: vehicle.name,
        plate: vehicle.plate || null,
        created_at: vehicle.createdAt,
        updated_at: vehicle.updatedAt,
      },
      { onConflict: "id" },
    );
    check(error, status);
  }

  async deleteVehicle(id: string) {
    const { error, status } = await this.client.from("vehicles").delete().eq("id", id);
    check(error, status);
  }

  async fetchSessions() {
    const pageSize = 500;
    const sessions: ParkingSession[] = [];
    for (let from = 0; ; from += pageSize) {
      const { data, error, status } = await this.client
        .from("parking_sessions")
        .select("*, parking_photos(id, photo_url, created_at)")
        .order("parked_at", { ascending: false })
        .order("id")
        .range(from, from + pageSize - 1);
      check(error, status);
      sessions.push(...((data ?? []) as SessionRow[]).map(fromRow));
      if (!data || data.length < pageSize) return sessions;
    }
  }

  async upsertSession(session: LocalSession) {
    // Someone else's record on a shared car: send only what you changed, so
    // nothing they've edited since is overwritten. It stays theirs.
    if (session.userId !== this.userId) {
      const columns = changedColumns(session);
      if (!Object.keys(columns).length) return;
      const { error, status } = await this.client.from("parking_sessions").update(columns).eq("id", session.id);
      check(error, status);
      return;
    }
    const { error, status } = await this.client
      .from("parking_sessions")
      .upsert(toRow(session, this.userId), { onConflict: "id" });
    check(error, status);
  }

  async deleteSession(session: ParkingSession) {
    const folder = `${this.userId}/${session.id}`;
    const paths = new Set(
      session.photos.map((p) => p.storagePath ?? photoPath(this.userId, session.id, p.id)),
    );
    // Also remove photos this device never saw: uploaded from another one, or by family.
    const recorded = await this.client.from("parking_photos").select("photo_url").eq("parking_session_id", session.id);
    check(recorded.error, recorded.status);
    recorded.data?.forEach((row) => paths.add((row as { photo_url: string }).photo_url));
    const listed = await this.bucket.list(folder, { limit: 100 });
    check(listed.error);
    listed.data?.forEach((file) => paths.add(`${folder}/${file.name}`));
    if (paths.size) check((await this.bucket.remove([...paths])).error);
    const { error, status } = await this.client.from("parking_sessions").delete().eq("id", session.id);
    check(error, status);
  }

  async addPhoto(sessionId: string, photo: LocalPhoto, blob: Blob) {
    const path = photoPath(this.userId, sessionId, photo.id);
    const upload = await this.bucket.upload(path, blob, {
      contentType: blob.type || "image/jpeg",
      cacheControl: "31536000",
      upsert: false,
    });
    // A retry after a dropped connection finds the file already there: that's fine.
    const failure = upload.error as Failure | null;
    if (failure && failure.statusCode !== "409" && !/already exists|duplicate/i.test(failure.message)) {
      check(failure);
    }
    const { error, status } = await this.client
      .from("parking_photos")
      .upsert(
        { id: photo.id, parking_session_id: sessionId, photo_url: path, created_at: photo.createdAt },
        { onConflict: "id", ignoreDuplicates: true },
      );
    check(error, status);
    return path;
  }

  async deletePhoto(sessionId: string, photo: LocalPhoto) {
    const path = photo.storagePath ?? photoPath(this.userId, sessionId, photo.id);
    check((await this.bucket.remove([path])).error);
    const { error, status } = await this.client.from("parking_photos").delete().eq("id", photo.id);
    check(error, status);
  }

  async downloadPhoto(storagePath: string) {
    const { data, error } = await this.bucket.download(storagePath);
    check(error);
    return data!;
  }

  /* ---------- sharing a vehicle (needs a connection) ---------- */

  /** A new invite token for one of your vehicles, good for a week. */
  async createInvite(vehicleId: string): Promise<string> {
    const { data, error, status } = await this.client.rpc("create_vehicle_invite", { vehicle: vehicleId });
    check(error, status);
    return data as string;
  }

  /** null when the invite has expired or been turned off. */
  async inviteInfo(token: string): Promise<InviteInfo | null> {
    const { data, error, status } = await this.client.rpc("vehicle_invite_info", { token });
    check(error, status);
    const row = (data as { vehicle_id: string; name: string; plate: string | null; owner_label: string | null; joined: boolean }[] | null)?.[0];
    if (!row) return null;
    return { vehicleId: row.vehicle_id, name: row.name, plate: row.plate ?? "", ownerLabel: row.owner_label, joined: row.joined };
  }

  /** Accepts an invite; returns the vehicle's id. */
  async joinVehicle(token: string): Promise<string> {
    const { data, error, status } = await this.client.rpc("join_vehicle", { token });
    check(error, status);
    return data as string;
  }

  /** The owner removes someone, or you leave a shared vehicle. */
  async removeMember(vehicleId: string, userId: string) {
    const { error, status } = await this.client
      .from("vehicle_members")
      .delete()
      .eq("vehicle_id", vehicleId)
      .eq("user_id", userId);
    check(error, status);
  }

  async revokeInvites(vehicleId: string) {
    const { error, status } = await this.client.from("vehicle_invites").delete().eq("vehicle_id", vehicleId);
    check(error, status);
  }

  /** Removes every photo file, then the account itself. Its records go with it. */
  async deleteAccount() {
    // Asked fresh, before anything is removed: the database won't delete an admin.
    const me = await this.client.auth.getUser();
    check(me.error, me.error?.status);
    if (me.data.user?.app_metadata?.role === "admin") throw new RemoteError("Admin accounts can't be deleted.", false);
    const files: string[] = [];
    // Photos family added to your records are in their folders.
    const others = await this.client
      .from("parking_photos")
      .select("photo_url, parking_sessions!inner(user_id)")
      .eq("parking_sessions.user_id", this.userId)
      .not("photo_url", "like", `${this.userId}/%`);
    check(others.error, others.status);
    others.data?.forEach((row) => files.push((row as { photo_url: string }).photo_url));
    // Photos are stored as <user>/<session>/<photo>.jpg. Folders have no id.
    for (const entry of await this.listFolder(this.userId)) {
      const path = `${this.userId}/${entry.name}`;
      if (entry.id) files.push(path);
      else files.push(...(await this.listFolder(path)).map((file) => `${path}/${file.name}`));
    }
    for (let i = 0; i < files.length; i += 100) check((await this.bucket.remove(files.slice(i, i + 100))).error);
    const { error, status } = await this.client.rpc("delete_my_account");
    check(error, status);
  }

  private async listFolder(path: string) {
    const entries: { name: string; id: string | null }[] = [];
    for (;;) {
      const { data, error } = await this.bucket.list(path, { limit: 100, offset: entries.length });
      check(error);
      entries.push(...(data ?? []));
      if (!data || data.length < 100) return entries;
    }
  }
}
