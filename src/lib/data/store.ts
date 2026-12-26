/**
 * The on-device database (IndexedDB). The UI always reads from here, so saving
 * and finding your car works with no signal. In cloud mode, `sync.ts` copies
 * changes to and from Supabase.
 */
import { deleteDB, openDB, type DBSchema, type IDBPDatabase, type IDBPObjectStore } from "idb";
import type { CarPark, Favourite, Place } from "../carparks/types";
import type {
  LocalPhoto,
  LocalSession,
  LocalVehicle,
  ParkingDetails,
  ParkingSession,
  SyncState,
  Vehicle,
} from "../types";
import { DEFAULT_VEHICLE_NAME, primaryVehicle, vehicleKey } from "../vehicles";
import { createId } from "./ids";

type ChangedField = NonNullable<LocalSession["changed"]>[number];

export interface VehicleDetails {
  name: string;
  plate: string;
}

interface StoredBlob {
  id: string;
  sessionId: string;
  type: string;
  // ArrayBuffers are more reliable than Blobs across mobile browsers.
  data: ArrayBuffer;
}

interface Schema extends DBSchema {
  sessions: { key: string; value: LocalSession };
  photos: { key: string; value: StoredBlob; indexes: { bySession: string } };
  meta: { key: string; value: { key: string; value: unknown } };
}

export interface StoreOptions {
  userId: string;
  /** Cloud mode keeps deletions and edits as "pending" until they reach the server. */
  syncing: boolean;
  now?: () => Date;
}

export const databaseName = (userId: string) => `parkfinder:${userId}`;

const RECENT_SEARCHES = 6;
/** Kept as one list beside the other settings, so phones need no database upgrade. */
const VEHICLES = "vehicles";

const live = (vehicles: LocalVehicle[]) => vehicles.filter((v) => v.state !== "deleted");

/**
 * Signing out: removes this account's records and photos from the phone. Saved
 * car parks aren't backed up anywhere, so they stay for the same account.
 */
export async function removeFromDevice(userId: string) {
  const store = new ParkingStore({ userId, syncing: true });
  await store.forgetRecords();
  const keep = (await store.favourites()).length > 0;
  await store.close();
  // Not awaited: another open tab would hold the deletion until it closes.
  if (!keep) void deleteDB(databaseName(userId));
}

/** The account was deleted: removes everything kept for it, saved car parks too. */
export function deleteFromDevice(userId: string) {
  // Not awaited: another open tab would hold the deletion until it closes.
  void deleteDB(databaseName(userId));
}

async function toStored(id: string, sessionId: string, blob: Blob): Promise<StoredBlob> {
  return { id, sessionId, type: blob.type || "image/jpeg", data: await blob.arrayBuffer() };
}

const byNewest = (a: { parkedAt: string }, b: { parkedAt: string }) => b.parkedAt.localeCompare(a.parkedAt);

export class ParkingStore {
  private db: Promise<IDBPDatabase<Schema>>;
  private listeners = new Set<() => void>();
  private now: () => Date;

  constructor(private options: StoreOptions) {
    this.now = options.now ?? (() => new Date());
    this.db = openDB<Schema>(databaseName(options.userId), 1, {
      upgrade(db) {
        db.createObjectStore("sessions", { keyPath: "id" });
        db.createObjectStore("photos", { keyPath: "id" }).createIndex("bySession", "sessionId");
        db.createObjectStore("meta", { keyPath: "key" });
      },
    });
  }

  get userId() {
    return this.options.userId;
  }

  async close() {
    (await this.db).close();
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit() {
    this.listeners.forEach((listener) => listener());
  }

  private get localState(): SyncState {
    return this.options.syncing ? "pending" : "synced";
  }

  /* ---------- reading ---------- */

  /** Sessions to show in the UI, newest first (deleted ones hidden). */
  async list(): Promise<LocalSession[]> {
    const all = await (await this.db).getAll("sessions");
    return all
      .filter((s) => s.state !== "deleted")
      .map((s) => ({ ...s, photos: s.photos.filter((p) => p.state !== "deleted") }))
      .sort(byNewest);
  }

  async get(id: string): Promise<LocalSession | undefined> {
    return (await this.list()).find((s) => s.id === id);
  }

  /** Every record, including tombstones — used by sync. */
  async dump(): Promise<LocalSession[]> {
    return (await this.db).getAll("sessions");
  }

  async getPhotoBlob(photoId: string): Promise<Blob | null> {
    const stored = await (await this.db).get("photos", photoId);
    return stored ? new Blob([stored.data], { type: stored.type }) : null;
  }

  async pendingCount(): Promise<number> {
    const [all, vehicles] = [await this.dump(), await this.dumpVehicles()];
    return (
      all.filter((s) => s.state !== "synced" || s.photos.some((p) => p.state !== "synced")).length +
      vehicles.filter((v) => v.state !== "synced").length
    );
  }

  /* ---------- writing ---------- */

  async create(details: ParkingDetails, photos: Blob[] = []): Promise<LocalSession> {
    const id = createId();
    const timestamp = this.now().toISOString();
    const newPhotos: LocalPhoto[] = photos.map(() => ({
      id: createId(),
      storagePath: null,
      createdAt: timestamp,
      state: this.localState,
    }));
    const blobs = await Promise.all(photos.map((blob, i) => toStored(newPhotos[i].id, id, blob)));

    const session: LocalSession = {
      ...details,
      id,
      userId: this.options.userId,
      endedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
      photos: newPhotos,
      state: this.localState,
      rev: 1,
    };

    const db = await this.db;
    const tx = db.transaction(["sessions", "photos", "meta"], "readwrite");
    const sessions = tx.objectStore("sessions");
    const vehicles = live(((await tx.objectStore("meta").get(VEHICLES))?.value as LocalVehicle[] | undefined) ?? []);
    const chosen = vehicles.find((v) => v.id === details.vehicleId);
    session.vehicleId = (chosen ?? primaryVehicle(vehicles, this.userId))?.id ?? null;
    this.endedSpots = [];
    const saved = await this.keepOneOpen(sessions, vehicles, session);
    await sessions.put(saved);
    for (const blob of blobs) await tx.objectStore("photos").put(blob);
    await tx.done;
    this.emit();
    return saved;
  }

  /**
   * Each vehicle has one "current" spot: the most recently parked one. Closes
   * the others for this record's vehicle, or returns it closed if it is older.
   */
  /** Spots the last save or edit closed, whose reminders therefore no longer apply. */
  private endedSpots: string[] = [];

  /** The spots closed by the last create or update; reading empties the list. */
  takeClosedSpots(): string[] {
    return this.endedSpots.splice(0);
  }

  private async keepOneOpen(
    sessions: IDBPObjectStore<Schema, ArrayLike<"sessions" | "photos" | "meta">, "sessions", "readwrite">,
    vehicles: LocalVehicle[],
    session: LocalSession,
  ): Promise<LocalSession> {
    const key = vehicleKey(session, vehicles, this.userId);
    let result = session;
    for (const other of await sessions.getAll()) {
      if (other.id === session.id || other.state === "deleted" || other.endedAt) continue;
      if (vehicleKey(other, vehicles, this.userId) !== key) continue;
      if (other.parkedAt <= session.parkedAt) {
        this.endedSpots.push(other.id);
        await sessions.put(this.touch({ ...other, endedAt: session.parkedAt, remindAt: null }, ["endedAt", "remindAt"]));
      } else {
        const closed = { ...result, endedAt: other.parkedAt, remindAt: null };
        // A record that is already on the server needs these changes uploaded too.
        result = session.changed ? this.touch(closed, ["endedAt", "remindAt"]) : closed;
      }
    }
    return result;
  }

  async update(
    id: string,
    changes: Partial<ParkingDetails> & { endedAt?: string | null },
    photoChanges: { add?: Blob[]; remove?: string[] } = {},
  ): Promise<LocalSession> {
    const timestamp = this.now().toISOString();
    const added: LocalPhoto[] = (photoChanges.add ?? []).map(() => ({
      id: createId(),
      storagePath: null,
      createdAt: timestamp,
      state: this.localState,
    }));
    const blobs = await Promise.all((photoChanges.add ?? []).map((blob, i) => toStored(added[i].id, id, blob)));
    const removed = new Set(photoChanges.remove ?? []);

    const db = await this.db;
    const tx = db.transaction(["sessions", "photos", "meta"], "readwrite");
    const current = await tx.objectStore("sessions").get(id);
    if (!current || current.state === "deleted") {
      await tx.done;
      throw new Error("That parking record no longer exists.");
    }
    const photos = current.photos
      .map((p) => (removed.has(p.id) ? { ...p, state: "deleted" as const } : p))
      // Without syncing there is nothing to delete remotely, so drop them now.
      .filter((p) => this.options.syncing || p.state !== "deleted")
      .concat(added);
    // Only what really differs: saving a form mustn't overwrite what someone else has edited since.
    const changed = (Object.keys(changes) as ChangedField[]).filter(
      (field) => (changes[field] ?? null) !== (current[field] ?? null),
    );
    this.endedSpots = [];
    let next = this.touch({ ...current, ...changes, photos }, changed);
    if (changed.includes("vehicleId") && !next.endedAt) {
      // Moved to a vehicle that may already be parked somewhere.
      const row = await tx.objectStore("meta").get(VEHICLES);
      const vehicles = live((row?.value as LocalVehicle[] | undefined) ?? []);
      next = await this.keepOneOpen(tx.objectStore("sessions"), vehicles, next);
    }
    await tx.objectStore("sessions").put(next);
    for (const photoId of removed) await tx.objectStore("photos").delete(photoId);
    for (const blob of blobs) await tx.objectStore("photos").put(blob);
    await tx.done;
    this.emit();
    return next;
  }

  async remove(id: string): Promise<void> {
    const db = await this.db;
    const tx = db.transaction(["sessions", "photos"], "readwrite");
    const current = await tx.objectStore("sessions").get(id);
    if (current) {
      for (const key of await tx.objectStore("photos").index("bySession").getAllKeys(id)) {
        await tx.objectStore("photos").delete(key);
      }
      if (this.options.syncing) {
        // Keep a tombstone so the server copy is deleted too.
        await tx.objectStore("sessions").put({ ...this.touch(current), state: "deleted" });
      } else {
        await tx.objectStore("sessions").delete(id);
      }
    }
    await tx.done;
    this.emit();
  }

  /* ---------- vehicles ---------- */

  /** Vehicles to show, oldest first (deleted ones hidden). */
  async vehicles(): Promise<LocalVehicle[]> {
    return live(await this.dumpVehicles()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  /** Every vehicle, including tombstones — used by sync. */
  async dumpVehicles(): Promise<LocalVehicle[]> {
    const row = await (await this.db).get("meta", VEHICLES);
    return (row?.value as LocalVehicle[] | undefined) ?? [];
  }

  /** Adds a vehicle. The car you already had gets a record of its own first, keeping its history. */
  async addVehicle({ name, plate }: VehicleDetails): Promise<LocalVehicle> {
    return this.editVehicles((vehicles, sessions) => {
      const list = [...vehicles];
      if (!primaryVehicle(live(list), this.userId)) {
        list.push(this.newVehicle(this.firstVehicleId(list), { name: DEFAULT_VEHICLE_NAME, plate: "" }));
      }
      const added = this.newVehicle(createId(), { name, plate });
      list.push(added);
      return { vehicles: list, save: this.strays(list, sessions), result: added };
    });
  }

  /** Renames a vehicle of yours. `null` is the implied "My car", which gets a record now. */
  async updateVehicle(id: string | null, details: VehicleDetails): Promise<LocalVehicle> {
    return this.editVehicles((vehicles, sessions) => {
      const target = id ?? primaryVehicle(live(vehicles), this.userId)?.id;
      if (!target) {
        const first = this.newVehicle(this.firstVehicleId(vehicles), details);
        const list = [...vehicles, first];
        return { vehicles: list, save: this.strays(list, sessions), result: first };
      }
      const current = live(vehicles).find((v) => v.id === target && v.ownerId === this.userId);
      if (!current) throw new Error("That vehicle no longer exists.");
      const next: LocalVehicle = {
        ...current,
        ...details,
        updatedAt: this.now().toISOString(),
        rev: current.rev + 1,
        state: this.localState,
      };
      return { vehicles: vehicles.map((v) => (v === current ? next : v)), result: next };
    });
  }

  /**
   * Deletes a vehicle of yours. Your records stay in your history, with any open
   * spot closed. Records other people saved for it go back to being theirs.
   */
  async removeVehicle(id: string): Promise<void> {
    await this.editVehicles((vehicles, sessions) => {
      const target = vehicles.find((v) => v.id === id && v.ownerId === this.userId);
      if (!target) return { vehicles, result: undefined };
      const list = this.options.syncing
        ? vehicles.map((v) => (v === target ? { ...v, state: "deleted" as const, rev: v.rev + 1 } : v))
        : vehicles.filter((v) => v !== target);
      const vehicleId = primaryVehicle(live(list), this.userId)?.id ?? null;
      const now = this.now().toISOString();
      const save: LocalSession[] = [];
      const drop: string[] = [];
      for (const session of sessions) {
        if (session.state === "deleted" || session.vehicleId !== id) continue;
        if (session.userId !== this.userId) drop.push(session.id);
        else {
          const moved = { ...session, vehicleId, endedAt: session.endedAt ?? now, remindAt: null };
          save.push(this.touch(moved, ["vehicleId", "endedAt", "remindAt"]));
        }
      }
      return { vehicles: list, save, drop, result: undefined };
    });
  }

  /** You've left a shared vehicle: it and its records go from this phone. */
  async dropVehicle(id: string): Promise<void> {
    await this.editVehicles((vehicles, sessions) => ({
      vehicles: vehicles.filter((v) => v.id !== id),
      drop: sessions.filter((s) => s.vehicleId === id).map((s) => s.id),
      result: undefined,
    }));
  }

  /** Applies the server's list of vehicles. Changes still waiting to upload win. */
  async mergeVehicles(remote: Vehicle[]): Promise<void> {
    await this.editVehicles((vehicles, sessions) => {
      const local = new Map(vehicles.map((v) => [v.id, v]));
      const list: LocalVehicle[] = remote.map((server) => {
        const mine = local.get(server.id);
        local.delete(server.id);
        if (mine?.state === "deleted") return mine;
        // Who it's shared with is only ever changed on the server.
        if (mine?.state === "pending") return { ...mine, members: server.members, ownerLabel: server.ownerLabel };
        return { ...server, state: "synced", rev: mine?.rev ?? 1 };
      });

      // Deleted elsewhere, or no longer shared with you.
      const lost = new Map<string, LocalVehicle>();
      for (const orphan of local.values()) {
        if (orphan.state === "pending") list.push(orphan);
        else lost.set(orphan.id, orphan);
      }

      const vehicleId = primaryVehicle(live(list), this.userId)?.id ?? null;
      const save: LocalSession[] = [];
      const drop: string[] = [];
      for (const session of sessions) {
        const gone = session.vehicleId ? lost.get(session.vehicleId) : undefined;
        const unsent = session.state === "pending" || session.photos.some((p) => p.state !== "synced");
        if (!gone || !unsent || session.state === "deleted") continue;
        // Never uploaded, or on your own vehicle: keep it. Otherwise it can't be sent any more.
        const keep = session.userId === this.userId && (!session.uploaded || gone.ownerId === this.userId);
        if (keep) save.push(this.touch({ ...session, vehicleId }, ["vehicleId"]));
        else drop.push(session.id);
      }
      const settled = sessions.filter((s) => !save.some((other) => other.id === s.id) && !drop.includes(s.id));
      return { vehicles: list, save: [...save, ...this.strays(list, settled)], drop, result: undefined };
    });
  }

  /** The first vehicle takes your account's id, unless one with that id is still being deleted. */
  private firstVehicleId(vehicles: LocalVehicle[]) {
    return vehicles.some((v) => v.id === this.userId) ? createId() : this.userId;
  }

  private newVehicle(id: string, details: VehicleDetails): LocalVehicle {
    const timestamp = this.now().toISOString();
    return {
      ...details,
      id,
      ownerId: this.userId,
      ownerLabel: null,
      members: [],
      createdAt: timestamp,
      updatedAt: timestamp,
      state: this.localState,
      rev: 1,
    };
  }

  /** Your records that aren't on a vehicle yet, moved onto your first one. */
  private strays(vehicles: LocalVehicle[], sessions: LocalSession[]): LocalSession[] {
    const vehicleId = primaryVehicle(live(vehicles), this.userId)?.id;
    if (!vehicleId) return [];
    return sessions
      .filter((s) => !s.vehicleId && s.userId === this.userId && s.state !== "deleted")
      .map((s) => this.touch({ ...s, vehicleId }, ["vehicleId"]));
  }

  /** Changes vehicles and parking records together, in one go. */
  private async editVehicles<T>(
    change: (
      vehicles: LocalVehicle[],
      sessions: LocalSession[],
    ) => { vehicles: LocalVehicle[]; save?: LocalSession[]; drop?: string[]; result: T },
  ): Promise<T> {
    const tx = (await this.db).transaction(["meta", "sessions", "photos"], "readwrite");
    const meta = tx.objectStore("meta");
    const sessions = tx.objectStore("sessions");
    const photos = tx.objectStore("photos");
    const row = await meta.get(VEHICLES);
    const next = change((row?.value as LocalVehicle[] | undefined) ?? [], await sessions.getAll());
    await meta.put({ key: VEHICLES, value: next.vehicles });
    for (const session of next.save ?? []) await sessions.put(session);
    for (const id of next.drop ?? []) {
      for (const key of await photos.index("bySession").getAllKeys(id)) await photos.delete(key);
      await sessions.delete(id);
    }
    await tx.done;
    this.emit();
    return next.result;
  }

  /** Marks a vehicle as saved on the server, unless it changed while uploading. */
  async markVehicleSynced(id: string, rev: number) {
    await this.editVehicles((vehicles) => ({
      vehicles: vehicles.map((v) => (v.id === id && v.rev === rev && v.state === "pending" ? { ...v, state: "synced" } : v)),
      result: undefined,
    }));
  }

  async forgetVehicle(id: string) {
    await this.editVehicles((vehicles) => ({ vehicles: vehicles.filter((v) => v.id !== id), result: undefined }));
  }

  /* ---------- saved car parks (kept on this device) ---------- */

  async favourites(): Promise<Favourite[]> {
    const row = await (await this.db).get("meta", "favourites");
    return (row?.value as Favourite[] | undefined) ?? [];
  }

  /** Saves or removes a car park. `note` replaces your note; leave it out to keep it. */
  async setFavourite(carPark: CarPark, saved: boolean, note?: string): Promise<void> {
    const tx = (await this.db).transaction("meta", "readwrite");
    const row = await tx.store.get("favourites");
    const list = (row?.value as Favourite[] | undefined) ?? [];
    const existing = list.find((f) => f.carPark.id === carPark.id);
    let value = list.filter((f) => f !== existing);
    if (saved) {
      const entry: Favourite = { carPark, savedAt: existing?.savedAt ?? this.now().toISOString() };
      const kept = note ?? existing?.note;
      if (kept) entry.note = kept;
      // Editing a note keeps the list in the same order.
      value = existing ? list.map((f) => (f === existing ? entry : f)) : [entry, ...value];
    }
    await tx.store.put({ key: "favourites", value });
    await tx.done;
    this.emit();
  }

  /* ---------- recent searches (kept on this device) ---------- */

  async recentSearches(): Promise<Place[]> {
    const row = await (await this.db).get("meta", "recent-searches");
    return (row?.value as Place[] | undefined) ?? [];
  }

  /** Newest first, without repeats. */
  async addRecentSearch(place: Place): Promise<void> {
    const tx = (await this.db).transaction("meta", "readwrite");
    const row = await tx.store.get("recent-searches");
    const list = (row?.value as Place[] | undefined) ?? [];
    const others = list.filter((p) => p.name !== place.name || p.latitude !== place.latitude);
    await tx.store.put({ key: "recent-searches", value: [place, ...others].slice(0, RECENT_SEARCHES) });
    await tx.done;
    this.emit();
  }

  async clearRecentSearches(): Promise<void> {
    await (await this.db).delete("meta", "recent-searches");
    this.emit();
  }

  /* ---------- records from before this device had an account ---------- */

  /**
   * Copies everything from `source` into this store, to be uploaded like new
   * records. Records already here are left alone, so it's safe to run again.
   */
  async adopt(source: ParkingStore): Promise<number> {
    const db = await this.db;
    let adopted = 0;
    // The first vehicle's id is the account's, so it changes with the account.
    const newId = (id: string) => (id === source.userId ? this.userId : id);
    const have = await this.dumpVehicles();
    const vehicles = (await source.vehicles())
      .filter((v) => !have.some((h) => h.id === newId(v.id)))
      .map((v) => ({ ...v, id: newId(v.id), ownerId: this.userId, state: this.localState, rev: v.rev + 1 }));
    if (vehicles.length) await db.put("meta", { key: VEHICLES, value: [...have, ...vehicles] });
    for (const session of await source.list()) {
      if (await db.get("sessions", session.id)) continue;
      const blobs: StoredBlob[] = [];
      for (const photo of session.photos) {
        const blob = await source.getPhotoBlob(photo.id);
        if (blob) blobs.push(await toStored(photo.id, session.id, blob));
      }
      const tx = db.transaction(["sessions", "photos"], "readwrite");
      for (const blob of blobs) await tx.objectStore("photos").put(blob);
      await tx.objectStore("sessions").put({
        ...session,
        userId: this.options.userId,
        vehicleId: session.vehicleId ? newId(session.vehicleId) : null,
        uploaded: false,
        photos: session.photos
          .filter((p) => blobs.some((b) => b.id === p.id))
          .map((p) => ({ ...p, storagePath: null, state: this.localState })),
        state: this.localState,
        rev: session.rev + 1,
      });
      await tx.done;
      adopted++;
    }
    const mine = await this.favourites();
    const theirs = (await source.favourites()).filter((f) => !mine.some((m) => m.carPark.id === f.carPark.id));
    if (theirs.length) await db.put("meta", { key: "favourites", value: [...mine, ...theirs] });
    this.emit();
    return adopted;
  }

  async forgetRecords(): Promise<void> {
    const tx = (await this.db).transaction(["sessions", "photos", "meta"], "readwrite");
    await Promise.all([
      tx.objectStore("sessions").clear(),
      tx.objectStore("photos").clear(),
      tx.objectStore("meta").delete(VEHICLES),
      tx.done,
    ]);
    this.emit();
  }

  async clearAll(): Promise<void> {
    const db = await this.db;
    const tx = db.transaction(["sessions", "photos", "meta"], "readwrite");
    await Promise.all([
      tx.objectStore("sessions").clear(),
      tx.objectStore("photos").clear(),
      tx.objectStore("meta").clear(),
      tx.done,
    ]);
    this.emit();
  }

  private touch(session: LocalSession, changed: ChangedField[] = []): LocalSession {
    const fieldsChanged = changed.length > 0 && this.options.syncing;
    return {
      ...session,
      updatedAt: this.now().toISOString(),
      rev: session.rev + 1,
      state: fieldsChanged ? "pending" : session.state,
      changed: fieldsChanged ? [...new Set([...(session.changed ?? []), ...changed])] : session.changed,
      syncError: undefined,
    };
  }

  /* ---------- sync bookkeeping ---------- */

  private async patch(id: string, change: (s: LocalSession) => LocalSession | null) {
    const db = await this.db;
    const tx = db.transaction("sessions", "readwrite");
    const current = await tx.store.get(id);
    if (current) {
      const next = change(current);
      if (next) await tx.store.put(next);
      else await tx.store.delete(id);
    }
    await tx.done;
    this.emit();
  }

  /** Marks a session as saved on the server, unless it changed while uploading. */
  async markSessionSynced(id: string, rev: number) {
    await this.patch(id, (s) =>
      s.rev === rev && s.state === "pending"
        ? { ...s, state: "synced", uploaded: true, changed: undefined, syncError: undefined }
        : { ...s, uploaded: true },
    );
  }

  async markPhotoSynced(sessionId: string, photoId: string, storagePath: string) {
    await this.patch(sessionId, (s) => ({
      ...s,
      syncError: undefined,
      photos: s.photos.map((p) =>
        p.id === photoId ? { ...p, storagePath, state: p.state === "deleted" ? "deleted" : "synced" } : p,
      ),
    }));
  }

  async forgetPhoto(sessionId: string, photoId: string) {
    await this.patch(sessionId, (s) => ({ ...s, photos: s.photos.filter((p) => p.id !== photoId) }));
    await (await this.db).delete("photos", photoId);
  }

  async forgetSession(id: string) {
    await this.patch(id, () => null);
  }

  async setSyncError(id: string, message: string) {
    await this.patch(id, (s) => ({ ...s, syncError: message }));
  }

  async cachePhoto(sessionId: string, photoId: string, blob: Blob) {
    const stored = await toStored(photoId, sessionId, blob);
    await (await this.db).put("photos", stored);
  }

  /**
   * Applies the server's list. Local changes that haven't been uploaded yet win;
   * everything already synced follows the server (including remote deletions).
   */
  async mergeRemote(remote: ParkingSession[]): Promise<void> {
    const db = await this.db;
    const tx = db.transaction(["sessions", "photos"], "readwrite");
    const sessions = tx.objectStore("sessions");
    const photos = tx.objectStore("photos");
    const local = new Map((await sessions.getAll()).map((s) => [s.id, s]));

    for (const server of remote) {
      const mine = local.get(server.id);
      local.delete(server.id);
      if (mine?.state === "deleted") continue;

      const known = new Map((mine?.photos ?? []).map((p) => [p.id, p]));
      const serverPhotos: LocalPhoto[] = server.photos.map((p) =>
        known.get(p.id)?.state === "deleted" ? known.get(p.id)! : { ...p, state: "synced" },
      );
      const serverIds = new Set(server.photos.map((p) => p.id));
      // Keep photos still waiting to upload; drop ones deleted on another device.
      const unsynced = (mine?.photos ?? []).filter((p) => !serverIds.has(p.id) && p.state !== "synced");
      for (const p of mine?.photos ?? []) {
        if (p.state === "synced" && !serverIds.has(p.id)) await photos.delete(p.id);
      }
      const mergedPhotos = [...serverPhotos, ...unsynced].sort((a, b) => a.createdAt.localeCompare(b.createdAt));

      if (mine && mine.state === "pending") {
        await sessions.put({ ...mine, photos: mergedPhotos, uploaded: true });
      } else {
        await sessions.put({ ...server, photos: mergedPhotos, state: "synced", uploaded: true, rev: mine?.rev ?? 1 });
      }
    }

    // Anything left that was fully synced has been deleted elsewhere.
    for (const orphan of local.values()) {
      if (orphan.state !== "synced") continue;
      for (const key of await photos.index("bySession").getAllKeys(orphan.id)) await photos.delete(key);
      await sessions.delete(orphan.id);
    }
    await tx.done;
    this.emit();
  }
}
