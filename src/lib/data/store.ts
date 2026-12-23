/**
 * The on-device database (IndexedDB). The UI always reads from here, so saving
 * and finding your car works with no signal. In cloud mode, `sync.ts` copies
 * changes to and from Supabase.
 */
import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { CarPark, Favourite, Place } from "../carparks/types";
import type { LocalPhoto, LocalSession, ParkingDetails, ParkingSession, SyncState } from "../types";
import { createId } from "./ids";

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
    const all = await this.dump();
    return all.filter((s) => s.state !== "synced" || s.photos.some((p) => p.state !== "synced")).length;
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
    const tx = db.transaction(["sessions", "photos"], "readwrite");
    const sessions = tx.objectStore("sessions");
    // Only one car spot can be "current": the most recently parked one.
    for (const other of await sessions.getAll()) {
      if (other.state === "deleted" || other.endedAt) continue;
      if (other.parkedAt <= session.parkedAt) {
        await sessions.put(this.touch({ ...other, endedAt: session.parkedAt, remindAt: null }));
      } else {
        session.endedAt = other.parkedAt;
        session.remindAt = null;
      }
    }
    await sessions.put(session);
    for (const blob of blobs) await tx.objectStore("photos").put(blob);
    await tx.done;
    this.emit();
    return session;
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
    const tx = db.transaction(["sessions", "photos"], "readwrite");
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
    const next = this.touch({ ...current, ...changes, photos }, Object.keys(changes).length > 0);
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
    const tx = (await this.db).transaction(["sessions", "photos"], "readwrite");
    await Promise.all([tx.objectStore("sessions").clear(), tx.objectStore("photos").clear(), tx.done]);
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

  private touch(session: LocalSession, fieldsChanged = true): LocalSession {
    return {
      ...session,
      updatedAt: this.now().toISOString(),
      rev: session.rev + 1,
      state: fieldsChanged && this.options.syncing ? "pending" : session.state,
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
      s.rev === rev && s.state === "pending" ? { ...s, state: "synced", syncError: undefined } : s,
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
        await sessions.put({ ...mine, photos: mergedPhotos });
      } else {
        await sessions.put({ ...server, photos: mergedPhotos, state: "synced", rev: mine?.rev ?? 1 });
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
