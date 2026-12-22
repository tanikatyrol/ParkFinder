import { seedSampleData } from "./sample-data";
import { ParkingStore } from "./store";

export const DEMO_USER = "demo";

let seeding: Promise<void> | null = null;

/** Loads the sample records once per device (safe to call repeatedly). */
export function ensureDemoData(): Promise<void> {
  seeding ??= (async () => {
    // A private connection, so closing the app's store can't interrupt seeding.
    const store = new ParkingStore({ userId: DEMO_USER, syncing: false });
    try {
      if (await store.getMeta("seeded")) return;
      await seedSampleData(store);
      await store.setMeta("seeded", true);
    } finally {
      await store.close();
    }
  })().finally(() => {
    seeding = null;
  });
  return seeding;
}
