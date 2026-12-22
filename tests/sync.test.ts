import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { moveLocalRecords } from "@/lib/data/local";
import { ParkingStore, removeFromDevice } from "@/lib/data/store";
import { RemoteError, SyncEngine, type RemoteStore } from "@/lib/data/sync";
import type { LocalPhoto, ParkingDetails, ParkingSession } from "@/lib/types";

/** In-memory stand-in for Supabase with switchable network failures. */
class FakeRemote implements RemoteStore {
  sessions = new Map<string, ParkingSession>();
  files = new Map<string, Blob>();
  ready = true;
  offline = false;
  uploads = 0;
  beforeUpsert?: () => Promise<void>;

  private net() {
    if (this.offline) throw new RemoteError("Failed to fetch", true);
  }
  async isReady() {
    return this.ready;
  }
  async fetchSessions() {
    this.net();
    return [...this.sessions.values()].map((s) => structuredClone(s));
  }
  async upsertSession(session: ParkingSession) {
    this.net();
    await this.beforeUpsert?.();
    const existing = this.sessions.get(session.id);
    this.sessions.set(session.id, { ...session, photos: existing?.photos ?? [] });
  }
  async deleteSession(session: ParkingSession) {
    this.net();
    this.sessions.delete(session.id);
    for (const key of this.files.keys()) if (key.includes(session.id)) this.files.delete(key);
  }
  async addPhoto(sessionId: string, photo: LocalPhoto, blob: Blob) {
    this.net();
    this.uploads++;
    const path = `u/${sessionId}/${photo.id}.jpg`;
    this.files.set(path, blob);
    const session = this.sessions.get(sessionId)!;
    session.photos.push({ id: photo.id, storagePath: path, createdAt: photo.createdAt });
    return path;
  }
  async deletePhoto(sessionId: string, photo: LocalPhoto) {
    this.net();
    this.files.delete(`u/${sessionId}/${photo.id}.jpg`);
    const session = this.sessions.get(sessionId);
    if (session) session.photos = session.photos.filter((p) => p.id !== photo.id);
  }
  async downloadPhoto(path: string) {
    this.net();
    return this.files.get(path)!;
  }
}

const details = (over: Partial<ParkingDetails> = {}): ParkingDetails => ({
  parkingLocation: "Suria KLCC",
  floor: "B2",
  parkingZone: "C",
  parkingBay: "128",
  notes: "",
  latitude: 3.1578,
  longitude: 101.7117,
  locationAccuracy: 15,
  parkedAt: new Date().toISOString(),
  remindAt: null,
  ...over,
});

const photo = (text = "jpeg") => new Blob([text], { type: "image/jpeg" });

let run = 0;
let store: ParkingStore;
let remote: FakeRemote;
let engine: SyncEngine;

beforeEach(() => {
  store = new ParkingStore({ userId: `user-${++run}`, syncing: true });
  remote = new FakeRemote();
  engine = new SyncEngine(store, remote);
});

describe("saving with no signal", () => {
  it("keeps the record and photos on the device, then uploads them later", async () => {
    remote.ready = false;
    const saved = await store.create(details(), [photo()]);
    await engine.sync();
    expect(engine.current.status).toBe("offline");
    expect(await store.pendingCount()).toBe(1);
    expect((await store.get(saved.id))?.floor).toBe("B2");
    expect(await (await store.getPhotoBlob(saved.photos[0].id))?.text()).toBe("jpeg");

    remote.ready = true;
    await engine.sync();
    expect(engine.current.status).toBe("idle");
    expect(await store.pendingCount()).toBe(0);
    expect(remote.sessions.get(saved.id)?.parkingBay).toBe("128");
    expect(remote.files.size).toBe(1);
  });

  it("retries after a dropped connection without duplicating uploads", async () => {
    const saved = await store.create(details(), [photo()]);
    remote.offline = true;
    await engine.sync();
    expect(engine.current.status).toBe("offline");
    expect(await store.pendingCount()).toBe(1);

    remote.offline = false;
    await engine.sync();
    await engine.sync();
    expect(remote.uploads).toBe(1);
    expect(remote.sessions.get(saved.id)?.photos).toHaveLength(1);
  });

  it("does not mark a record synced if it changed during the upload", async () => {
    const saved = await store.create(details());
    remote.beforeUpsert = async () => {
      remote.beforeUpsert = undefined;
      await store.update(saved.id, { notes: "by the lifts" });
    };
    await engine.sync();
    await engine.sync();
    expect(remote.sessions.get(saved.id)?.notes).toBe("by the lifts");
    expect((await store.get(saved.id))?.state).toBe("synced");
  });
});

describe("editing and deleting", () => {
  it("only keeps one current parking spot", async () => {
    const first = await store.create(details({ parkedAt: "2026-12-20T08:00:00.000Z" }));
    const second = await store.create(details({ parkedAt: "2026-12-21T08:00:00.000Z" }));
    expect((await store.get(first.id))?.endedAt).toBe("2026-12-21T08:00:00.000Z");
    expect((await store.get(second.id))?.endedAt).toBeNull();

    // Back-dating an older record must not end the newer, current one.
    const older = await store.create(details({ parkedAt: "2026-12-19T08:00:00.000Z" }));
    expect((await store.get(older.id))?.endedAt).not.toBeNull();
    expect((await store.get(second.id))?.endedAt).toBeNull();
  });

  it("deletes the session and its photos on the server", async () => {
    const saved = await store.create(details(), [photo()]);
    await engine.sync();
    await store.remove(saved.id);
    expect(await store.list()).toHaveLength(0);
    await engine.sync();
    expect(remote.sessions.size).toBe(0);
    expect(remote.files.size).toBe(0);
    expect(await store.dump()).toHaveLength(0);
  });

  it("removes and adds individual photos", async () => {
    const saved = await store.create(details(), [photo("one"), photo("two")]);
    await engine.sync();
    await store.update(saved.id, {}, { remove: [saved.photos[0].id], add: [photo("three")] });
    expect((await store.get(saved.id))?.photos).toHaveLength(2);
    await engine.sync();
    const texts = await Promise.all([...remote.files.values()].map((b) => b.text()));
    expect(texts.sort()).toEqual(["three", "two"]);
  });

  it("never uploads a photo removed before it synced", async () => {
    remote.ready = false;
    const saved = await store.create(details(), [photo()]);
    await store.update(saved.id, {}, { remove: [saved.photos[0].id] });
    remote.ready = true;
    await engine.sync();
    expect(remote.uploads).toBe(0);
    expect(await store.pendingCount()).toBe(0);
  });
});

describe("changes from another device", () => {
  it("downloads new records and drops ones deleted elsewhere", async () => {
    const mine = await store.create(details());
    await engine.sync();
    remote.sessions.delete(mine.id);
    const theirs = { ...mine, id: "other-device", photos: [], state: undefined, rev: undefined };
    remote.sessions.set("other-device", theirs as unknown as ParkingSession);
    await engine.sync();
    expect((await store.list()).map((s) => s.id)).toEqual(["other-device"]);
  });

  it("keeps local edits that haven't been uploaded yet", async () => {
    const saved = await store.create(details());
    await engine.sync();
    await store.update(saved.id, { parkingBay: "200" });
    await store.mergeRemote([...remote.sessions.values()]);
    expect((await store.get(saved.id))?.parkingBay).toBe("200");
  });

  it("downloads and caches photos on demand", async () => {
    const saved = await store.create(details(), [photo("cloud")]);
    await engine.sync();
    const fresh = new ParkingStore({ userId: `device-b-${run}`, syncing: true });
    const other = new SyncEngine(fresh, remote);
    await other.sync();
    const [session] = await fresh.list();
    expect(await fresh.getPhotoBlob(session.photos[0].id)).toBeNull();
    const blob = await other.loadPhoto(saved.id, session.photos[0]);
    expect(await blob?.text()).toBe("cloud");
    expect(await fresh.getPhotoBlob(session.photos[0].id)).not.toBeNull();
  });
});

describe("server errors", () => {
  it("reports them without losing the data", async () => {
    await store.create(details());
    remote.upsertSession = async () => {
      throw new RemoteError("Database tables not found — run the SQL setup script in Supabase.");
    };
    await engine.sync();
    expect(engine.current.status).toBe("error");
    expect(engine.current.error).toMatch(/SQL setup/);
    expect(await store.pendingCount()).toBe(1);
  });
});

describe("accounts switched on after using the app without one", () => {
  it("moves the phone's records and saved car parks into the account", async () => {
    const before = new ParkingStore({ userId: "demo", syncing: false });
    const old = await before.create(details(), [photo("from before")]);
    await before.setFavourite({ id: "w1", at: [3.1, 101.7], name: "Office" }, true, "RM5 a day");

    expect(await moveLocalRecords(store)).toBe(1);
    await engine.sync();

    expect(remote.sessions.get(old.id)?.userId).toBe(store.userId);
    expect(remote.sessions.get(old.id)?.photos).toHaveLength(1);
    expect(remote.files.size).toBe(1);
    expect((await store.favourites())[0]).toMatchObject({ note: "RM5 a day" });
    expect(await before.list()).toHaveLength(0);
    await before.close();
    expect(await moveLocalRecords(store)).toBe(0); // nothing left to move
    await new Promise((done) => setTimeout(done, 50)); // deletion finishes after the last close
    expect((await indexedDB.databases()).map((d) => d.name)).not.toContain("parkfinder:demo");
  });
});

describe("signing out", () => {
  it("removes records and photos from the phone but keeps saved car parks", async () => {
    const saved = await store.create(details(), [photo()]);
    await store.setFavourite({ id: "w1", at: [3.1, 101.7] }, true, "RM5");
    await store.close();
    await removeFromDevice(store.userId);
    const again = new ParkingStore({ userId: store.userId, syncing: true });
    expect(await again.list()).toHaveLength(0);
    expect(await again.getPhotoBlob(saved.photos[0].id)).toBeNull();
    expect((await again.favourites())[0]?.note).toBe("RM5");
  });
});
