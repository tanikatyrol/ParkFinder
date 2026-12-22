/** Records kept on this device only, when accounts aren't set up. */
import { deleteDB } from "idb";
import { ParkingStore, databaseName } from "./store";

/** Names the on-device database. Don't change it: people already have records saved under it. */
export const LOCAL_USER = "demo";

/**
 * Accounts were switched on after this phone had been used without one: move
 * those records into the account that signs in. Returns how many there were.
 */
export async function moveLocalRecords(account: ParkingStore): Promise<number> {
  const name = databaseName(LOCAL_USER);
  // Nothing was ever saved without an account (not every browser can say).
  const existing = await indexedDB.databases?.();
  if (existing && !existing.some((db) => db.name === name)) return 0;

  const local = new ParkingStore({ userId: LOCAL_USER, syncing: false });
  try {
    await removeOldSamples(local);
    const moved = await account.adopt(local);
    // Only once everything is safely in the account's store.
    await local.clearAll();
    // Not awaited: it waits for the connection below to close.
    void deleteDB(name);
    return moved;
  } finally {
    await local.close();
  }
}

/** The first release added example records ("sample-1"…). Remove them from phones that have them. */
export async function removeOldSamples(store: ParkingStore) {
  for (const session of await store.list()) {
    if (session.id.startsWith("sample-")) await store.remove(session.id);
  }
}
