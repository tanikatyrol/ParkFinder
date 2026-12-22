/** Records kept on this device only, when accounts aren't set up. */
import type { ParkingStore } from "./store";

/** Names the on-device database. Don't change it: people already have records saved under it. */
export const LOCAL_USER = "demo";

/** The first release added example records ("sample-1"…). Remove them from phones that have them. */
export async function removeOldSamples(store: ParkingStore) {
  for (const session of await store.list()) {
    if (session.id.startsWith("sample-")) await store.remove(session.id);
  }
}
