/** In-memory stand-in for Supabase with switchable network failures. */
import { RemoteError, type RemoteStore } from "@/lib/data/sync";
import type { LocalPhoto, ParkingSession, Vehicle } from "@/lib/types";

export class FakeRemote implements RemoteStore {
  sessions = new Map<string, ParkingSession>();
  vehicles = new Map<string, Vehicle>();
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
  async fetchVehicles() {
    this.net();
    return [...this.vehicles.values()].map((v) => structuredClone(v));
  }
  async upsertVehicle(vehicle: Vehicle) {
    this.net();
    const { id, ownerId, name, plate, createdAt, updatedAt } = vehicle;
    const members = this.vehicles.get(id)?.members ?? [];
    this.vehicles.set(id, { id, ownerId, name, plate, createdAt, updatedAt, members, ownerLabel: "me@example.com" });
  }
  async deleteVehicle(id: string) {
    this.net();
    this.vehicles.delete(id);
    // What the database does: history stays, but nothing remains parked.
    for (const session of this.sessions.values()) {
      if (session.vehicleId !== id) continue;
      session.vehicleId = null;
      session.endedAt ??= new Date().toISOString();
    }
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
