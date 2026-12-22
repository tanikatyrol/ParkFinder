/** Realistic sample records for demo mode (Kuala Lumpur car parks). */
import type { ParkingSession } from "../types";
import type { ParkingStore } from "./store";

interface Sample {
  parkingLocation: string;
  floor: string;
  parkingZone: string;
  parkingBay: string;
  notes: string;
  latitude: number | null;
  longitude: number | null;
  locationAccuracy: number | null;
  /** The current spot is relative to now; past visits happen at a set time of day. */
  minutesAgo?: number;
  daysAgo?: number;
  timeOfDay?: string;
  /** null = still parked. */
  stayedMinutes: number | null;
  photos: string[];
}

export const SAMPLES: Sample[] = [
  {
    parkingLocation: "Pavilion Kuala Lumpur",
    floor: "B2",
    parkingZone: "C",
    parkingBay: "128",
    notes: "Near the lift lobby, beside the pillar with the blue C sign.",
    latitude: 3.14895,
    longitude: 101.71342,
    locationAccuracy: 18,
    minutesAgo: 135,
    stayedMinutes: null,
    photos: ["/sample/pillar-b2.jpg", "/sample/parked-car.jpg"],
  },
  {
    parkingLocation: "Suria KLCC",
    floor: "B3",
    parkingZone: "A",
    parkingBay: "042",
    notes: "Entered from Jalan Ampang.",
    latitude: 3.15785,
    longitude: 101.71175,
    locationAccuracy: 25,
    daysAgo: 2,
    timeOfDay: "19:20",
    stayedMinutes: 170,
    photos: ["/sample/pillar-b3.jpg"],
  },
  {
    parkingLocation: "Mid Valley Megamall",
    floor: "Lower Ground",
    parkingZone: "D",
    parkingBay: "215",
    notes: "",
    latitude: 3.11766,
    longitude: 101.67737,
    locationAccuracy: 40,
    daysAgo: 5,
    timeOfDay: "12:45",
    stayedMinutes: 210,
    photos: ["/sample/bay-215.jpg"],
  },
  {
    parkingLocation: "KLIA Terminal 1",
    floor: "Level 3",
    parkingZone: "B",
    parkingBay: "317",
    notes: "Long-term car park. Walk back via the skybridge at Door 5.",
    latitude: 2.74359,
    longitude: 101.70789,
    locationAccuracy: 12,
    daysAgo: 12,
    timeOfDay: "06:05",
    stayedMinutes: 3 * 24 * 60 + 300,
    photos: ["/sample/rooftop.jpg"],
  },
  {
    parkingLocation: "Sunway Pyramid",
    floor: "Ground Floor",
    parkingZone: "E",
    parkingBay: "77",
    notes: "No GPS signal — next to the car wash.",
    latitude: null,
    longitude: null,
    locationAccuracy: null,
    daysAgo: 20,
    timeOfDay: "14:10",
    stayedMinutes: 150,
    photos: [],
  },
];

async function fetchPhoto(url: string): Promise<Blob | null> {
  try {
    const response = await fetch(url);
    return response.ok ? await response.blob() : null;
  } catch {
    return null;
  }
}

export async function seedSampleData(store: ParkingStore, now = Date.now()) {
  const images = new Map<string, Blob | null>();
  for (const url of new Set(SAMPLES.flatMap((s) => s.photos))) images.set(url, await fetchPhoto(url));

  // Fixed ids make re-running (e.g. after an interrupted first load) harmless.
  for (const [number, sample] of SAMPLES.entries()) {
    const { minutesAgo, daysAgo = 0, timeOfDay = "00:00", stayedMinutes, photos, ...details } = sample;
    const sessionId = `sample-${number + 1}`;
    const parkedAt = new Date(now - (minutesAgo ?? 0) * 60_000);
    if (minutesAgo === undefined) {
      const [hours, minutes] = timeOfDay.split(":").map(Number);
      parkedAt.setDate(parkedAt.getDate() - daysAgo);
      parkedAt.setHours(hours, minutes, 0, 0);
    }
    const blobs = new Map<string, Blob>();
    const photoRecords = photos.flatMap((url, index) => {
      const blob = images.get(url);
      if (!blob) return [];
      const id = `${sessionId}-photo-${index + 1}`;
      blobs.set(id, blob);
      return [{ id, storagePath: null, createdAt: new Date(parkedAt.getTime() + index * 1000).toISOString() }];
    });
    const session: ParkingSession = {
      ...details,
      id: sessionId,
      userId: store.userId,
      parkedAt: parkedAt.toISOString(),
      endedAt: stayedMinutes === null ? null : new Date(parkedAt.getTime() + stayedMinutes * 60_000).toISOString(),
      remindAt: null,
      createdAt: parkedAt.toISOString(),
      updatedAt: parkedAt.toISOString(),
      photos: photoRecords,
    };
    await store.importSession(session, blobs);
  }
}
