// @vitest-environment jsdom
/**
 * "I've parked": one tap saves where the car is, then offers a reminder.
 * Run against the real on-device store, so the records it writes are real.
 */
import "fake-indexeddb/auto";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { LocalSession, LocalVehicle, ParkingSession, Vehicle } from "@/lib/types";
import { SyncEngine } from "@/lib/data/sync";
import { FakeRemote } from "./fake-remote";

const app = vi.hoisted(() => ({
  user: "",
  replace: vi.fn(),
  push: vi.fn(),
  requestPermission: vi.fn(),
  showNotification: vi.fn(),
  hideAlerts: false,
  // One store per test user, shared by the test and the screen it renders.
  stores: new Map<string, import("@/lib/data/store").ParkingStore>(),
  created: null as unknown as ((details: unknown) => never) | null,
}));

// A fixed "now", so the reminder times can be checked exactly.
const NOW = Date.parse("2026-12-24T10:00:00.000Z");

vi.mock("@/components/providers/ParkingProvider", async () => {
  const { useState } = await import("react");
  const { ParkingStore } = await import("@/lib/data/store");
  const { parkedSpots } = await import("@/lib/vehicles");
  const storeFor = (user: string) => {
    let store = app.stores.get(user);
    if (!store) {
      store = new ParkingStore({ userId: user, syncing: false, now: () => new Date(NOW) });
      app.stores.set(user, store);
    }
    return store;
  };
  // The provider, as far as one-tap saving is concerned, on a real on-device store.
  return {
    useParking: () => {
      const [data, setData] = useState<{ store: InstanceType<typeof ParkingStore> | null; sessions: LocalSession[]; vehicles: LocalVehicle[] }>({
        store: null,
        sessions: [],
        vehicles: [],
      });
      const [, redraw] = useState(0);
      if (app.user && data.store?.userId !== app.user) {
        const store = storeFor(app.user);
        void Promise.all([store.list(), store.vehicles()]).then(([sessions, vehicles]) => setData({ store, sessions, vehicles }));
      }
      const store = data.store;
      if (!store) return { ready: false };
      const refresh = async () => {
        const [sessions, vehicles] = await Promise.all([store.list(), store.vehicles()]);
        setData({ store, sessions, vehicles });
        redraw((n) => n + 1);
      };
      return {
        ready: true,
        me: store.userId,
        sessions: data.sessions,
        vehicles: data.vehicles,
        parked: parkedSpots(data.sessions, data.vehicles, store.userId),
        current: parkedSpots(data.sessions, data.vehicles, store.userId)[0] ?? null,
        saveParking: async (details: never, photos: Blob[]) => {
          const saved = app.created ? await app.created(details) : await store.create(details, photos);
          await refresh();
          return saved;
        },
        updateParking: async (id: string, changes: never) => {
          await store.update(id, changes);
          await refresh();
        },
        loadPhoto: async () => null,
      };
    },
  };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: app.replace, push: app.push }) }));

// jsdom has no modal <dialog>: give sheets just enough of one to open and close.
beforeAll(() => {
  const proto = HTMLDialogElement.prototype as HTMLDialogElement & { showModal?: () => void; close?: () => void };
  proto.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  // A real browser fires "close" when a dialog is closed; that's how the sheet hears it.
  proto.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});

/** A GPS receiver the test controls. Without a fix it never answers. */
function fakeGps() {
  const watchers = new Map<number, PositionCallback>();
  let next = 0;
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: {
      watchPosition: (ok: PositionCallback) => {
        watchers.set(++next, ok);
        return next;
      },
      clearWatch: (id: number) => watchers.delete(id),
    },
  });
  return {
    fix(accuracy: number) {
      act(() => {
        for (const ok of watchers.values()) ok({ coords: { latitude: 3.149, longitude: 101.713, accuracy } } as GeolocationPosition);
      });
    },
    get watching() {
      return watchers.size;
    },
  };
}

/**
 * Renders the screen on a fresh user's own store. `prepare` fills the store
 * first, the way it already holds records when the app is opened.
 */
async function open(prepare?: (store: import("@/lib/data/store").ParkingStore) => Promise<unknown>) {
  const [{ QuickSave }, { ParkingStore }, { ToastProvider }] = await Promise.all([
    import("@/components/parking/QuickSave"),
    import("@/lib/data/store"),
    import("@/components/ui/Toast"),
  ]);
  const store = new ParkingStore({ userId: `tap-${Math.random().toString(36).slice(2)}`, syncing: false, now: () => new Date(NOW) });
  if (prepare) await prepare(store);
  app.user = store.userId;
  app.stores.set(store.userId, store);
  render(
    <ToastProvider>
      <QuickSave />
    </ToastProvider>,
  );
  await screen.findByRole("button", { name: /I've parked/ });
  return store;
}

const tapButton = (name: RegExp = /I've parked/) => screen.getByRole("button", { name });
const savedSheet = () => screen.findByRole("dialog", { name: "Parking saved!" });
const user = () => userEvent.setup();

beforeEach(() => {
  // Only the date is fixed: IndexedDB's own bookkeeping runs on real timers.
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  app.replace.mockReset();
  app.push.mockReset();
  app.created = null;
  app.hideAlerts = false;
  app.requestPermission.mockReset().mockResolvedValue("granted");
  app.showNotification.mockReset().mockResolvedValue(undefined);
  Reflect.deleteProperty(navigator, "geolocation");
  localStorage.clear();
});

afterEach(async () => {
  cleanup();
  for (const store of app.stores.values()) await store.close().catch(() => {});
  app.stores.clear();
  vi.useRealTimers();
  Reflect.deleteProperty(navigator, "geolocation");
  Reflect.deleteProperty(navigator, "serviceWorker");
  Reflect.deleteProperty(window, "Notification");
  Reflect.deleteProperty(window, "TimestampTrigger");
});

describe("one tap saves where the car is", () => {
  it("says what it does in plain words, before anything is saved", async () => {
    fakeGps();
    await open();
    expect(tapButton()).toHaveProperty("disabled", false);
    expect(screen.getByText("One tap — no typing needed")).toBeTruthy();
    expect(screen.getByText("Looking for your location…")).toBeTruthy();
  });

  it("says so when this browser can't give a location at all", async () => {
    await open();
    expect(screen.getByText("Add a photo and details afterwards.")).toBeTruthy();
  });

  it("saves the GPS position with one tap and nothing typed", async () => {
    const gps = fakeGps();
    const store = await open();
    // The GPS has been looking since the screen opened.
    expect(gps.watching).toBe(1);
    gps.fix(30);
    fireEvent.click(tapButton());

    const sheet = await savedSheet();
    expect(within(sheet).getByText("I'll remember where your car is.")).toBeTruthy();
    expect(within(sheet).getByText(/Your location is saved/)).toBeTruthy();
    const [saved] = await store.list();
    expect(saved).toMatchObject({ latitude: 3.149, longitude: 101.713, locationAccuracy: 30, endedAt: null, userId: app.user });
    expect(saved.parkedAt).toBe(new Date(NOW).toISOString());
  });

  it("doesn't wait for ever: saves without GPS after three seconds, and says so", async () => {
    fakeGps();
    const store = await open();
    fireEvent.click(tapButton());
    expect(screen.getByText("Saving…")).toBeTruthy();
    // Three seconds later, with no fix, it saves anyway.
    const sheet = await screen.findByRole("dialog", { name: "Parking saved!" }, { timeout: 5_000 });
    expect(within(sheet).getByText(/No GPS signal here \(common indoors\)/)).toBeTruthy();
    const [saved] = await store.list();
    expect(saved).toMatchObject({ latitude: null, longitude: null });
  });

  it("never saves twice when tapped several times in a row", async () => {
    const gps = fakeGps();
    const store = await open();
    gps.fix(90);
    const button = tapButton();
    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.click(button);
    await savedSheet();
    expect(await store.list()).toHaveLength(1);
  });

  it("opens the saved spot's form with Add floor, bay or photo", async () => {
    const gps = fakeGps();
    const store = await open();
    gps.fix(30);
    fireEvent.click(tapButton());
    const sheet = await savedSheet();
    const [saved] = await store.list();
    await user().click(within(sheet).getByRole("button", { name: /Add floor, bay or photo/ }));
    expect(app.push).toHaveBeenCalledWith(`/edit?id=${saved.id}`);
  });

  it("tells the person, instead of failing silently, when saving goes wrong", async () => {
    const gps = fakeGps();
    const store = await open();
    app.created = () => Promise.reject(new Error("Still loading — please try again in a moment.")) as never;
    gps.fix(30);
    fireEvent.click(tapButton());
    expect(await screen.findByText("Still loading — please try again in a moment.")).toBeTruthy();
    expect(await store.list()).toHaveLength(0);
    expect(screen.queryByText("Parking saved!")).toBeNull();
  });
});

describe("asking before a saved spot makes way", () => {
  const earlier = (userId: string, changes: Partial<LocalSession> = {}): LocalSession => ({
    id: "earlier",
    userId,
    parkingLocation: "Pavilion KL",
    floor: "B2",
    parkingZone: "",
    parkingBay: "128",
    notes: "",
    latitude: null,
    longitude: null,
    locationAccuracy: null,
    parkedAt: new Date(NOW - 3_600_000).toISOString(),
    remindAt: null,
    vehicleId: null,
    endedAt: null,
    createdAt: new Date(NOW - 3_600_000).toISOString(),
    updatedAt: new Date(NOW - 3_600_000).toISOString(),
    photos: [],
    state: "synced",
    rev: 1,
    ...changes,
  });

  it("asks before replacing a spot worth keeping, and keeps it unless told otherwise", async () => {
    const gps = fakeGps();
    const store = await open((s) => s.create(earlier(s.userId)));
    const earlierId = (await store.list())[0].id;
    gps.fix(30);
    fireEvent.click(tapButton());

    const ask = await screen.findByRole("dialog", { name: "Your car is already parked" });
    expect(within(ask).getByText("Pavilion KL")).toBeTruthy();
    expect(within(ask).getByText(/is saved at/)).toBeTruthy();
    fireEvent.click(within(ask).getByRole("button", { name: /No, show me where it is/ }));
    expect(app.push).toHaveBeenCalledWith(`/find?id=${earlierId}`);
    expect((await store.list()).map((s) => s.id)).toEqual([earlierId]);
  });

  it("saves the new spot when told yes, and the old one goes to history", async () => {
    const gps = fakeGps();
    const store = await open((s) => s.create(earlier(s.userId)));
    const earlierId = (await store.list())[0].id;
    gps.fix(30);
    fireEvent.click(tapButton());
    const ask = await screen.findByRole("dialog", { name: "Your car is already parked" });
    fireEvent.click(within(ask).getByRole("button", { name: /Yes, save the new spot/ }));

    await savedSheet();
    const all = await store.list();
    expect(all).toHaveLength(2);
    expect(all.find((s) => s.id === earlierId)?.endedAt).toBe(new Date(NOW).toISOString());
    expect(all.filter((s) => !s.endedAt)).toHaveLength(1);
  });

  it("doesn't ask about an empty spot the same tap saved a moment ago", async () => {
    const gps = fakeGps();
    await open((s) => s.create(earlier(s.userId, { id: "quiet", parkingLocation: "", floor: "", parkingBay: "", parkedAt: new Date(NOW - 20_000).toISOString() })));
    gps.fix(30);
    fireEvent.click(tapButton());
    expect(await savedSheet()).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Your car is already parked" })).toBeNull();
  });

  it("says who saved the spot when it's a family member's car, and parks that car only when chosen", async () => {
    const gps = fakeGps();
    // Mum's car, shared with me, and her open spot on it: they reach my phone through sync.
    const shared = (userId: string) => {
      const car: Vehicle = {
        id: "family",
        ownerId: "mum",
        name: "Family car",
        plate: "VAB 1234",
        ownerLabel: "mum@example.com",
        members: [{ userId, label: "kid@example.com", joinedAt: new Date(NOW - 86_400_000).toISOString() }],
        createdAt: new Date(NOW - 86_400_000).toISOString(),
        updatedAt: new Date(NOW - 86_400_000).toISOString(),
      };
      const hers: ParkingSession = { ...earlier("mum", { id: "hers", vehicleId: car.id }), updatedAt: new Date(NOW - 3_600_000).toISOString() };
      const remote = new FakeRemote();
      remote.vehicles.set(car.id, car);
      remote.sessions.set(hers.id, hers);
      return remote;
    };
    let remote: FakeRemote | null = null;
    const store = await open(async (s) => {
      remote = shared(s.userId);
      await new SyncEngine(s, remote).sync();
    });

    // I've only just joined, so the shared car is what "I've parked" means for me.
    expect(tapButton(/I've parked Family car/)).toBeTruthy();
    gps.fix(30);
    fireEvent.click(tapButton(/I've parked Family car/));

    const ask = await screen.findByRole("dialog", { name: "mum already saved a spot" });
    expect(within(ask).getByText(/saved a spot for Family car/)).toBeTruthy();
    // Her record is hers: asking changes nothing, and nothing was saved in its place.
    expect((await store.list()).map((s) => [s.id, s.endedAt, s.userId])).toEqual([["hers", null, "mum"]]);
    expect(remote!.sessions.get("hers")?.endedAt).toBeNull();
  });

  it("lets someone with more than one car say which one, and names it on the button", async () => {
    const gps = fakeGps();
    const store = await open(async (s) => {
      await s.addVehicle({ name: "Myvi", plate: "WXY 1" });
      await s.addVehicle({ name: "Motorbike", plate: "" });
    });
    expect(await screen.findByRole("button", { name: /I've parked My car/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Motorbike" }));
    expect(tapButton(/I've parked Motorbike/)).toBeTruthy();
    gps.fix(30);
    fireEvent.click(tapButton(/I've parked Motorbike/));
    await savedSheet();
    const all = await store.list();
    expect(all).toHaveLength(1);
    const bike = (await store.vehicles()).find((v) => v.name === "Motorbike")!;
    expect(all[0].vehicleId).toBe(bike.id);
    expect(screen.getByText("I'll remember where Motorbike is.")).toBeTruthy();
  });

  it("doesn't ask when the car you're parking isn't the one that's parked", async () => {
    const gps = fakeGps();
    const store = await open(async (s) => {
      const myvi = await s.addVehicle({ name: "Myvi", plate: "WXY 1" });
      await s.addVehicle({ name: "Motorbike", plate: "" });
      await s.create(earlier(s.userId, { id: "myvi", vehicleId: myvi.id }));
    });
    await screen.findByRole("button", { name: /I've parked Myvi/ });
    fireEvent.click(screen.getByRole("button", { name: "Motorbike" }));
    gps.fix(30);
    fireEvent.click(tapButton(/I've parked Motorbike/));
    expect(await savedSheet()).toBeTruthy();
    expect(await store.list()).toHaveLength(2);
  });
});

describe("a reminder after the tap", () => {
  /** A spot already saved with one tap, with the sheet that follows it open. */
  async function saved() {
    const gps = fakeGps();
    const store = await open();
    gps.fix(30);
    fireEvent.click(tapButton());
    return { store, sheet: await savedSheet() };
  }

  it("offers 1, 2 or 3 hours and no reminder, and nothing is set until one is tapped", async () => {
    const { store, sheet } = await saved();
    for (const name of ["1 hour", "2 hours", "3 hours", "No reminder"]) {
      expect(within(sheet).getByRole("button", { name })).toBeTruthy();
    }
    expect(within(sheet).getByRole("button", { name: "No reminder" }).getAttribute("aria-pressed")).toBe("true");
    expect((await store.list())[0].remindAt).toBeNull();
  });

  it("sets the reminder on the saved spot and says exactly when it is", async () => {
    const { store, sheet } = await saved();
    fireEvent.click(within(sheet).getByRole("button", { name: "2 hours" }));

    await waitFor(async () => expect((await store.list())[0].remindAt).toBe(new Date(NOW + 2 * 3_600_000).toISOString()));
    expect(await within(sheet).findByText(/^Reminder set for /)).toBeTruthy();
    expect(within(sheet).getByText("This browser can't show alerts. Add the reminder to your calendar to be sure.")).toBeTruthy();
    expect(within(sheet).getByRole("button", { name: "2 hours" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("can take the reminder off again", async () => {
    const { store, sheet } = await saved();
    fireEvent.click(within(sheet).getByRole("button", { name: "1 hour" }));
    await waitFor(async () => expect((await store.list())[0].remindAt).not.toBeNull());
    fireEvent.click(within(sheet).getByRole("button", { name: "No reminder" }));
    await waitFor(async () => expect((await store.list())[0].remindAt).toBeNull());
    expect(within(sheet).queryByText(/^Reminder set for /)).toBeNull();
  });

  it("asks to show notifications while the tap still counts, and confirms with one once allowed", async () => {
    fakeGps();
    const { sheet } = await saved();
    // The browser has notifications, and hasn't asked yet. Saying yes works.
    const notifications: { title: string }[] = [];
    class FakeNotification {
      static permission: NotificationPermission = "default";
      static requestPermission = async (): Promise<NotificationPermission> => {
        FakeNotification.permission = "granted";
        return "granted";
      };
      constructor(title: string) {
        notifications.push({ title });
      }
    }
    Object.defineProperty(window, "Notification", { configurable: true, value: FakeNotification });
    fireEvent.click(within(sheet).getByRole("button", { name: "1 hour" }));

    await waitFor(() => expect(notifications.map((n) => n.title)).toEqual(["Reminder set"]));
    expect(await within(sheet).findByText("You'll get an alert while ParkFinder is open or in the background.")).toBeTruthy();
  });

  it("asks the phone itself to raise the alert where it can, so it rings with the app closed", async () => {
    class FakeTrigger {
      constructor(public timestamp: number) {}
    }
    Object.defineProperty(window, "TimestampTrigger", { configurable: true, value: FakeTrigger });
    Object.defineProperty(window, "Notification", {
      configurable: true,
      value: class {
        static permission = "granted";
        static requestPermission = app.requestPermission;
      },
    });
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: {
        getRegistration: async () => ({ showNotification: app.showNotification, getNotifications: async () => [] }),
      },
    });
    const { store, sheet } = await saved();
    fireEvent.click(within(sheet).getByRole("button", { name: "3 hours" }));

    const [spot] = await store.list();
    const at = NOW + 3 * 3_600_000;
    // The first call confirms the reminder; the second asks the phone to raise it later.
    const scheduledCall = () => app.showNotification.mock.calls.find(([title]) => String(title).startsWith("parkfinder:return:"));
    await waitFor(() => expect(scheduledCall()).toBeTruthy());
    expect(scheduledCall()).toEqual([
      `parkfinder:return:${spot.id}:${at}`,
      expect.objectContaining({ body: "Tap to see where you parked.", showTrigger: expect.objectContaining({ timestamp: at }) }),
    ]);
    expect(await within(sheet).findByText("Your phone will alert you at that time, even with ParkFinder closed.")).toBeTruthy();
    // No calendar nudge needed: the phone has it.
    expect(within(sheet).queryByRole("button", { name: "Add to my calendar" })).toBeNull();
  });

  it("doesn't schedule the same alert twice", async () => {
    class FakeTrigger {
      constructor(public timestamp: number) {}
    }
    Object.defineProperty(window, "TimestampTrigger", { configurable: true, value: FakeTrigger });
    Object.defineProperty(window, "Notification", {
      configurable: true,
      value: class {
        static permission = "granted";
        static requestPermission = app.requestPermission;
      },
    });
    const shown: { title: string; close: () => void }[] = [];
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: { getRegistration: async () => ({ showNotification: app.showNotification, getNotifications: async () => shown }) },
    });
    const { store, sheet } = await saved();
    fireEvent.click(within(sheet).getByRole("button", { name: "3 hours" }));
    const [spot] = await store.list();
    const at = NOW + 3 * 3_600_000;
    const scheduledCalls = () => app.showNotification.mock.calls.filter(([title]) => String(title).startsWith("parkfinder:return:"));
    await waitFor(() => expect(scheduledCalls()).toHaveLength(1));
    // The same alert is already waiting on the phone: a second request changes nothing.
    shown.push({ title: `parkfinder:return:${spot.id}:${at}`, close: vi.fn() });
    const { scheduleReminder } = await import("@/lib/scheduled-reminders");
    expect(await scheduleReminder(spot.id, new Date(at).toISOString(), "x")).toBe("already");
    expect(scheduledCalls()).toHaveLength(1);
  });

  it("offers the phone's calendar when the browser can only remind while it's open", async () => {
    const { sheet } = await saved();
    fireEvent.click(within(sheet).getByRole("button", { name: "1 hour" }));
    expect(await within(sheet).findByRole("button", { name: "Add to my calendar" })).toBeTruthy();
  });

  it("closes with Done without going elsewhere, so the car card on the home screen shows the new spot", async () => {
    const { sheet } = await saved();
    fireEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    // The sheet's contents are only rendered while it's open.
    await waitFor(() => expect(screen.queryByRole("button", { name: "Done" })).toBeNull());
    expect(sheet.hasAttribute("open")).toBe(false);
    expect(app.push).not.toHaveBeenCalled();
  });
});
