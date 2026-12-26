"use client";

/**
 * Single source of truth for the UI: who is signed in, their parking records
 * (from the on-device store) and the sync status with Supabase.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { CarPark, Favourite, Place } from "@/lib/carparks/types";
import { config, type AppMode } from "@/lib/config";
import { LOCAL_USER, moveLocalRecords, removeOldSamples } from "@/lib/data/local";
import { deleteFromDevice, ParkingStore, removeFromDevice, type VehicleDetails } from "@/lib/data/store";
import { SupabaseRemote, type InviteInfo } from "@/lib/data/supabase-remote";
import { isNetworkError, SyncEngine, type SyncState } from "@/lib/data/sync";
import { getSupabase, parseStoredUser, storedLogin } from "@/lib/supabase/client";
import { inviteLink, keepInvite } from "@/lib/invite";
import { DEFAULT_VEHICLE_NAME, parkedSpots, vehicleKey } from "@/lib/vehicles";
import { alertsToCancel, cancelScheduledReminder } from "@/lib/scheduled-reminders";
import { useToast } from "../ui/Toast";
import type { LocalSession, LocalVehicle, ParkingDetails } from "@/lib/types";

export type Account =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "local" }
  /** `admin` may manage other accounts. The server checks again; this only decides what's shown. */
  | { status: "signed-in"; userId: string; email: string | null; admin: boolean };

interface Data {
  userId: string;
  sessions: LocalSession[];
  vehicles: LocalVehicle[];
  favourites: Favourite[];
  recents: Place[];
  pending: number;
}

/** Sharing a vehicle with family. Every step needs a connection. */
export interface Sharing {
  /** A link that lets someone join, for a week. `null` shares the implied "My car". */
  invite: (vehicleId: string | null) => Promise<{ link: string; vehicleId: string }>;
  /** Turns off every invite link for a vehicle. */
  revoke: (vehicleId: string) => Promise<void>;
  removeMember: (vehicleId: string, userId: string) => Promise<void>;
  /** Stops using a vehicle someone else shared with you. */
  leave: (vehicleId: string) => Promise<void>;
  /** null when the invite has expired or been turned off. */
  info: (token: string) => Promise<InviteInfo | null>;
  join: (token: string) => Promise<string>;
}

export interface ParkingContextValue {
  mode: AppMode;
  account: Account;
  /** True once the records for the current account have loaded. */
  ready: boolean;
  loadError: string | null;
  /** Your account's id (a placeholder without accounts). Records by others are shared ones. */
  me: string;
  sessions: LocalSession[];
  /** The current spot of each parked vehicle, newest first. */
  parked: LocalSession[];
  /** The most recent of `parked`, if any. */
  current: LocalSession | null;
  /** Vehicles that have been set up or shared. Often empty: see lib/vehicles. */
  vehicles: LocalVehicle[];
  /** `undefined` adds a vehicle; an id (or `null`, the implied "My car") renames one. */
  saveVehicle: (id: string | null | undefined, details: VehicleDetails) => Promise<LocalVehicle>;
  /** Deletes a vehicle of yours; its history is kept. */
  deleteVehicle: (id: string) => Promise<void>;
  /** null without accounts. */
  sharing: Sharing | null;
  /** Saved car parks, newest first. */
  favourites: Favourite[];
  setFavourite: (carPark: CarPark, saved: boolean, note?: string) => Promise<void>;
  /** Places recently searched for, newest first. Kept on this device only. */
  recents: Place[];
  addRecent: (place: Place) => Promise<void>;
  clearRecents: () => Promise<void>;
  sync: SyncState | null;
  pendingCount: number;
  /** True after following a password-reset email link. */
  recovering: boolean;
  finishRecovery: () => void;
  saveParking: (details: ParkingDetails, photos: Blob[]) => Promise<LocalSession>;
  updateParking: (
    id: string,
    changes: Partial<ParkingDetails>,
    photos?: { add?: Blob[]; remove?: string[] },
  ) => Promise<void>;
  deleteParking: (id: string) => Promise<void>;
  /** "I found my car": the spot is no longer current but stays in history. */
  endParking: (id: string) => Promise<void>;
  /** Undoes "I found my car". */
  resumeParking: (id: string, remindAt: string | null) => Promise<void>;
  loadPhoto: (sessionId: string, photo: { id: string; storagePath: string | null }) => Promise<Blob | null>;
  syncNow: () => Promise<void>;
  /** Deletes every record kept on this device (used when there are no accounts). */
  clearRecords: () => Promise<void>;
  signOut: () => Promise<void>;
  /** Permanently deletes the account, its records and photos, and this device's copy. */
  deleteAccount: () => Promise<void>;
  retry: () => void;
}

const ParkingContext = createContext<ParkingContextValue | null>(null);

export function useParking(): ParkingContextValue {
  const value = useContext(ParkingContext);
  if (!value) throw new Error("useParking must be used inside <ParkingProvider>");
  return value;
}

interface Services {
  store: ParkingStore;
  engine: SyncEngine | null;
  refresh: () => Promise<void>;
}

const NO_SESSIONS: LocalSession[] = [];
const NO_VEHICLES: LocalVehicle[] = [];
const NO_FAVOURITES: Favourite[] = [];
const NO_RECENTS: Place[] = [];
const noSubscription = () => () => {};
const savedLogin = () => (config.mode === "cloud" ? storedLogin() : null);

const signedIn = (user: { id: string; email?: string | null; app_metadata?: object }) => ({
  status: "signed-in" as const,
  userId: user.id,
  email: user.email ?? null,
  admin: (user.app_metadata as { role?: unknown } | undefined)?.role === "admin",
});

export function ParkingProvider({ children }: { children: React.ReactNode }) {
  const toast = useToast();
  const [auth, setAccount] = useState<Account>(
    config.mode === "local" ? { status: "local" } : { status: "loading" },
  );
  // Until Supabase answers, trust the login saved on this device.
  const saved = useSyncExternalStore(noSubscription, savedLogin, () => null);
  const account = useMemo<Account>(() => {
    const user = auth.status === "loading" ? parseStoredUser(saved) : null;
    return user ? signedIn(user) : auth;
  }, [auth, saved]);
  const [data, setData] = useState<Data | null>(null);
  const [sync, setSync] = useState<SyncState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [recovering, setRecovering] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const services = useRef<Services | null>(null);

  const userId =
    account.status === "signed-in" ? account.userId : account.status === "local" ? LOCAL_USER : null;

  // Follow Supabase sign-in / sign-out.
  useEffect(() => {
    if (config.mode !== "cloud") return;
    const { data: listener } = getSupabase().auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      const user = session?.user;
      if (user) {
        const next = signedIn(user);
        setAccount((previous) =>
          previous.status === "signed-in" &&
          previous.userId === next.userId &&
          previous.email === next.email &&
          previous.admin === next.admin
            ? previous
            : next,
        );
      } else if (event === "INITIAL_SESSION") {
        // Offline with an expired token the stored login is kept but not
        // returned: keep showing this device's records instead of signing out.
        const stored = parseStoredUser(storedLogin());
        setAccount(stored ? signedIn(stored) : { status: "signed-out" });
      } else if (event === "SIGNED_OUT") {
        setAccount({ status: "signed-out" });
      }
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  // Open this user's on-device database and keep it in sync.
  useEffect(() => {
    if (!userId) return;
    const local = userId === LOCAL_USER;
    const store = new ParkingStore({ userId, syncing: !local });
    const engine = local ? null : new SyncEngine(store, new SupabaseRemote(getSupabase(), userId));
    let active = true;

    const refresh = async () => {
      const [sessions, vehicles, favourites, recents, pending] = await Promise.all([
        store.list(),
        store.vehicles(),
        store.favourites(),
        store.recentSearches(),
        store.pendingCount(),
      ]);
      if (active) setData({ userId, sessions, vehicles, favourites, recents, pending });
    };
    services.current = { store, engine, refresh };

    const offStore = store.subscribe(() => void refresh().catch(() => {}));
    const offSync = engine?.subscribe((state) => active && setSync(state));
    const onWake = () => {
      if (document.visibilityState !== "visible") return;
      void refresh().catch(() => {}); // pick up changes made in another tab
      void engine?.sync();
    };
    window.addEventListener("online", onWake);
    document.addEventListener("visibilitychange", onWake);
    const interval = engine ? setInterval(() => void engine.sync(), 60_000) : undefined;

    (async () => {
      try {
        if (local) await removeOldSamples(store);
        await refresh();
        if (active) setLoadError(null);
        if (!local) {
          // A failure here leaves the records where they were, to try again next time.
          const moved = await moveLocalRecords(store).catch((error) => console.error(error));
          if (moved) toast(`${moved} parking record${moved === 1 ? "" : "s"} from this phone moved into your account`);
        }
        await engine?.sync();
      } catch (error) {
        console.error(error);
        if (active) {
          setLoadError(
            "Couldn't open storage on this device. Private browsing can block it — try a normal tab.",
          );
        }
      }
    })();

    return () => {
      active = false;
      offStore();
      offSync?.();
      window.removeEventListener("online", onWake);
      document.removeEventListener("visibilitychange", onWake);
      clearInterval(interval);
      services.current = null;
      setSync(null);
      void store.close();
    };
  }, [userId, attempt, toast]);

  const need = useCallback(() => {
    if (!services.current) throw new Error("Still loading — please try again in a moment.");
    return services.current;
  }, []);

  /** Takes the phone's scheduled alerts off spots that no longer need one (see lib/scheduled-reminders). */
  // Awaited before the list refreshes, so a reminder that is re-set straight away is never cancelled after it's scheduled.
  const dropAlerts = useCallback(async (ids: string[]) => {
    await Promise.all(ids.map((id) => cancelScheduledReminder(id)));
  }, []);

  const saveParking = useCallback<ParkingContextValue["saveParking"]>(
    async (details, photos) => {
      const { store, engine, refresh } = need();
      const session = await store.create(details, photos);
      await dropAlerts(store.takeClosedSpots());
      await refresh();
      void engine?.sync();
      return session;
    },
    [need, dropAlerts],
  );

  const updateParking = useCallback<ParkingContextValue["updateParking"]>(
    async (id, changes, photos) => {
      const { store, engine, refresh } = need();
      await store.update(id, changes, photos);
      await dropAlerts(alertsToCancel(id, changes, store.takeClosedSpots()));
      await refresh();
      void engine?.sync();
    },
    [need, dropAlerts],
  );

  const deleteParking = useCallback(
    async (id: string) => {
      const { store, engine, refresh } = need();
      await store.remove(id);
      await dropAlerts([id]);
      await refresh();
      void engine?.sync();
    },
    [need, dropAlerts],
  );

  const endParking = useCallback(
    async (id: string) => {
      const { store, engine, refresh } = need();
      const endedAt = new Date().toISOString();
      const [sessions, vehicles] = [await store.list(), await store.vehicles()];
      const found = sessions.find((s) => s.id === id);
      const key = found && vehicleKey(found, vehicles, store.userId);
      // Also close any older open spot of the same vehicle (e.g. one saved on another phone).
      const open = sessions.filter((s) => !s.endedAt && s.id !== id && vehicleKey(s, vehicles, store.userId) === key);
      for (const session of [{ id }, ...open]) await store.update(session.id, { endedAt, remindAt: null });
      await dropAlerts([id, ...open.map((s) => s.id)]);
      await refresh();
      void engine?.sync();
    },
    [need, dropAlerts],
  );

  const resumeParking = useCallback(
    async (id: string, remindAt: string | null) => {
      const { store, engine, refresh } = need();
      await store.update(id, { endedAt: null, remindAt });
      await refresh();
      void engine?.sync();
    },
    [need],
  );

  const saveVehicle = useCallback<ParkingContextValue["saveVehicle"]>(
    async (id, details) => {
      const { store, engine, refresh } = need();
      const vehicle = id === undefined ? await store.addVehicle(details) : await store.updateVehicle(id, details);
      await refresh();
      void engine?.sync();
      return vehicle;
    },
    [need],
  );

  const deleteVehicle = useCallback(
    async (id: string) => {
      const { store, engine, refresh } = need();
      await store.removeVehicle(id);
      await refresh();
      void engine?.sync();
    },
    [need],
  );

  const sharing = useMemo<Sharing | null>(() => {
    if (config.mode !== "cloud") return null;
    async function online<T>(task: (remote: SupabaseRemote) => Promise<T>) {
      const { store } = need();
      try {
        return await task(new SupabaseRemote(getSupabase(), store.userId));
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        throw new Error("Couldn't reach the server. Check your connection and try again.");
      }
    }
    /** Uploads what's waiting, then downloads what the server now allows. */
    const refreshAll = async () => {
      const { engine, refresh } = need();
      await engine?.sync();
      await refresh();
    };
    return {
      invite: async (vehicleId) => {
        const { store } = need();
        const id = vehicleId ?? (await store.updateVehicle(null, { name: DEFAULT_VEHICLE_NAME, plate: "" })).id;
        // The server has to know about the vehicle (and its history) before anyone can join it.
        await refreshAll();
        const saved = (await store.dumpVehicles()).find((v) => v.id === id);
        if (saved?.state !== "synced") {
          throw new Error("Couldn't upload this vehicle yet. Check your connection and try again.");
        }
        const token = await online((remote) => remote.createInvite(id));
        return { link: inviteLink(window.location.origin, token), vehicleId: id };
      },
      revoke: (vehicleId) => online((remote) => remote.revokeInvites(vehicleId)),
      removeMember: async (vehicleId, userId) => {
        await online((remote) => remote.removeMember(vehicleId, userId));
        await refreshAll();
      },
      leave: async (vehicleId) => {
        const { store } = need();
        await online((remote) => remote.removeMember(vehicleId, store.userId));
        await store.dropVehicle(vehicleId);
        await refreshAll();
      },
      info: (token) => online((remote) => remote.inviteInfo(token)),
      join: async (token) => {
        const vehicleId = await online((remote) => remote.joinVehicle(token));
        await refreshAll();
        return vehicleId;
      },
    };
  }, [need]);

  const setFavourite = useCallback(
    async (carPark: CarPark, saved: boolean, note?: string) => {
      const { store, refresh } = need();
      await store.setFavourite(carPark, saved, note);
      await refresh();
    },
    [need],
  );

  const addRecent = useCallback(
    async (place: Place) => {
      const { store, refresh } = need();
      await store.addRecentSearch(place);
      await refresh();
    },
    [need],
  );

  const clearRecents = useCallback(async () => {
    const { store, refresh } = need();
    await store.clearRecentSearches();
    await refresh();
  }, [need]);

  const loadPhoto = useCallback<ParkingContextValue["loadPhoto"]>(async (sessionId, photo) => {
    const current = services.current;
    if (!current) return null;
    return current.engine ? current.engine.loadPhoto(sessionId, photo) : current.store.getPhotoBlob(photo.id);
  }, []);

  const syncNow = useCallback(async () => {
    await services.current?.engine?.sync();
  }, []);

  const clearRecords = useCallback(async () => {
    const { store, refresh } = need();
    await store.clearAll();
    await refresh();
  }, [need]);

  const signOut = useCallback(async () => {
    const { store, engine } = need();
    // Last chance to upload, but never hang on a weak signal.
    await Promise.race([engine?.sync().catch(() => {}), new Promise((done) => setTimeout(done, 8000))]);
    // Count before signing out, which closes the store.
    const unsent = await store.pendingCount();
    // "local" signs out this device even when offline.
    await getSupabase().auth.signOut({ scope: "local" });
    // Searches aren't worth keeping, and say where someone has been looking.
    await store.clearRecentSearches().catch(() => {});
    keepInvite(null); // an unanswered invite was for this person
    // Don't leave one person's photos behind on a shared phone, unless this is the only copy.
    await store.close();
    if (!unsent) await removeFromDevice(store.userId);
    setData(null);
  }, [need]);

  const deleteAccount = useCallback(async () => {
    const { store, engine } = need();
    const remote = new SupabaseRemote(getSupabase(), store.userId);
    const erase = () => remote.deleteAccount();
    try {
      // With syncing held, nothing can upload a photo after they've been removed.
      await (engine ? engine.hold(erase) : erase());
    } catch (error) {
      if (!isNetworkError(error)) throw error;
      throw new Error("Couldn't reach the server. Check your connection and try again.");
    }
    await getSupabase().auth.signOut({ scope: "local" });
    keepInvite(null);
    await store.close();
    deleteFromDevice(store.userId);
    setData(null);
  }, [need]);

  const retry = useCallback(() => {
    setLoadError(null);
    setAttempt((value) => value + 1);
  }, []);
  const finishRecovery = useCallback(() => setRecovering(false), []);

  const mine = data && data.userId === userId ? data : null;
  const value = useMemo<ParkingContextValue>(() => {
    const sessions = mine?.sessions ?? NO_SESSIONS;
    const vehicles = mine?.vehicles ?? NO_VEHICLES;
    const me = userId ?? "";
    const parked = parkedSpots(sessions, vehicles, me);
    return {
      mode: config.mode,
      account,
      ready: Boolean(mine),
      loadError,
      me,
      sessions,
      parked,
      current: parked[0] ?? null,
      vehicles,
      saveVehicle,
      deleteVehicle,
      sharing,
      favourites: mine?.favourites ?? NO_FAVOURITES,
      setFavourite,
      recents: mine?.recents ?? NO_RECENTS,
      addRecent,
      clearRecents,
      resumeParking,
      sync,
      pendingCount: mine?.pending ?? 0,
      recovering,
      finishRecovery,
      saveParking,
      updateParking,
      deleteParking,
      endParking,
      loadPhoto,
      syncNow,
      clearRecords,
      signOut,
      deleteAccount,
      retry,
    };
  }, [
    mine,
    userId,
    saveVehicle,
    deleteVehicle,
    sharing,
    account,
    loadError,
    sync,
    recovering,
    finishRecovery,
    saveParking,
    updateParking,
    deleteParking,
    endParking,
    resumeParking,
    setFavourite,
    addRecent,
    clearRecents,
    loadPhoto,
    syncNow,
    clearRecords,
    signOut,
    deleteAccount,
    retry,
  ]);

  return <ParkingContext.Provider value={value}>{children}</ParkingContext.Provider>;
}
