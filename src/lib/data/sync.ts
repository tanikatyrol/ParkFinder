/**
 * Two-way sync between the on-device store and Supabase: upload local changes
 * first, then download the server's view. Every operation is idempotent, so a
 * dropped connection can simply be retried.
 */
import type { LocalPhoto, LocalSession, ParkingSession, Vehicle } from "../types";
import type { ParkingStore } from "./store";

export interface RemoteStore {
  /** False when there's no usable login (e.g. offline with an expired token). */
  isReady(): Promise<boolean>;
  fetchVehicles(): Promise<Vehicle[]>;
  /** Only ever called for your own vehicles. */
  upsertVehicle(vehicle: Vehicle): Promise<void>;
  deleteVehicle(id: string): Promise<void>;
  fetchSessions(): Promise<ParkingSession[]>;
  upsertSession(session: LocalSession): Promise<void>;
  deleteSession(session: ParkingSession): Promise<void>;
  /** Uploads the image and records it; returns the storage path. */
  addPhoto(sessionId: string, photo: LocalPhoto, blob: Blob): Promise<string>;
  deletePhoto(sessionId: string, photo: LocalPhoto): Promise<void>;
  downloadPhoto(storagePath: string): Promise<Blob>;
}

export class RemoteError extends Error {
  constructor(
    message: string,
    public network = false,
  ) {
    super(message);
  }
}

export function isNetworkError(error: unknown): boolean {
  if (error instanceof RemoteError) return error.network;
  const message = error instanceof Error ? error.message : String(error);
  return /failed to fetch|networkerror|load failed|fetch failed|network request failed/i.test(message);
}

export type SyncStatus = "idle" | "syncing" | "offline" | "error";

export interface SyncState {
  status: SyncStatus;
  error: string | null;
  lastSyncedAt: string | null;
}

export class SyncEngine {
  private state: SyncState = { status: "idle", error: null, lastSyncedAt: null };
  private listeners = new Set<(state: SyncState) => void>();
  private running: Promise<void> | null = null;
  private again = false;

  constructor(
    private store: ParkingStore,
    private remote: RemoteStore,
  ) {}

  get current() {
    return this.state;
  }

  subscribe(listener: (state: SyncState) => void) {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private set(state: Partial<SyncState>) {
    this.state = { ...this.state, ...state };
    this.listeners.forEach((listener) => listener(this.state));
  }

  /** Runs one sync pass; calls made while one is running trigger exactly one more. */
  sync(): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = (async () => {
      try {
        do {
          this.again = false;
          await this.withLock(() => this.runOnce());
        } while (this.again && this.state.status === "idle");
      } finally {
        this.running = null;
      }
    })();
    return this.running;
  }

  /** Runs a task while nothing is syncing, in this tab or another. */
  hold<T>(task: () => Promise<T>): Promise<T> {
    return this.withLock(task);
  }

  /** Prevents two open tabs from uploading the same change at once. */
  private withLock<T>(task: () => Promise<T>): Promise<T> {
    const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
    return locks ? (locks.request(`parkfinder-sync:${this.store.userId}`, task) as Promise<T>) : task();
  }

  private async runOnce() {
    try {
      if (!(await this.remote.isReady())) {
        this.set({ status: "offline", error: null });
        return;
      }
      this.set({ status: "syncing", error: null });
      // Vehicles first: records point at them, and the list says what's still shared with you.
      const failures = await this.pushVehicles();
      await this.store.mergeVehicles(await this.remote.fetchVehicles());
      failures.push(...(await this.push()));
      await this.store.mergeRemote(await this.remote.fetchSessions());
      if (failures.length) this.set({ status: "error", error: failures[0] });
      else this.set({ status: "idle", lastSyncedAt: new Date().toISOString() });
    } catch (error) {
      if (isNetworkError(error)) this.set({ status: "offline", error: null });
      else this.set({ status: "error", error: error instanceof Error ? error.message : String(error) });
    }
  }

  private async pushVehicles(): Promise<string[]> {
    const failures: string[] = [];
    for (const vehicle of await this.store.dumpVehicles()) {
      try {
        if (vehicle.state === "deleted") {
          await this.remote.deleteVehicle(vehicle.id);
          await this.store.forgetVehicle(vehicle.id);
        } else if (vehicle.state === "pending") {
          await this.remote.upsertVehicle(vehicle);
          await this.store.markVehicleSynced(vehicle.id, vehicle.rev);
        }
      } catch (error) {
        if (isNetworkError(error)) throw error;
        failures.push(error instanceof Error ? error.message : String(error));
      }
    }
    return failures;
  }

  private async push(): Promise<string[]> {
    const failures: string[] = [];
    const attempt = async (sessionId: string, task: () => Promise<void>) => {
      try {
        await task();
      } catch (error) {
        if (isNetworkError(error)) throw error; // stop and retry later
        const message = error instanceof Error ? error.message : String(error);
        failures.push(message);
        await this.store.setSyncError(sessionId, message);
      }
    };

    const records = await this.store.dump();

    for (const session of records.filter((s) => s.state === "deleted")) {
      await attempt(session.id, async () => {
        await this.remote.deleteSession(session);
        await this.store.forgetSession(session.id);
      });
    }

    for (const session of records.filter((s) => s.state !== "deleted")) {
      await attempt(session.id, async () => {
        if (session.state === "pending") {
          await this.remote.upsertSession(session);
          await this.store.markSessionSynced(session.id, session.rev);
        }
        for (const photo of session.photos) {
          if (photo.state === "pending") {
            const blob = await this.store.getPhotoBlob(photo.id);
            if (!blob) {
              await this.store.forgetPhoto(session.id, photo.id);
              continue;
            }
            const path = await this.remote.addPhoto(session.id, photo, blob);
            await this.store.markPhotoSynced(session.id, photo.id, path);
          } else if (photo.state === "deleted") {
            await this.remote.deletePhoto(session.id, photo);
            await this.store.forgetPhoto(session.id, photo.id);
          }
        }
      });
    }
    return failures;
  }

  /** Returns a photo from the device, downloading (and caching) it if needed. */
  async loadPhoto(sessionId: string, photo: { id: string; storagePath: string | null }): Promise<Blob | null> {
    const cached = await this.store.getPhotoBlob(photo.id);
    if (cached || !photo.storagePath) return cached;
    const blob = await this.remote.downloadPhoto(photo.storagePath);
    await this.store.cachePhoto(sessionId, photo.id, blob);
    return blob;
  }
}
