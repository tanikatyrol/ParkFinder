// @vitest-environment jsdom
/** Saving a parking spot: what happens when the driver taps faster than the phone works. */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ParkingForm } from "@/components/parking/ParkingForm";
import { SaveView } from "@/components/views/SaveView";
import type { LocalSession, LocalVehicle, ParkingDetails } from "@/lib/types";

const app = vi.hoisted(() => ({
  current: null as LocalSession | null,
  vehicles: [] as LocalVehicle[],
  saveParking: vi.fn(),
  replace: vi.fn(),
  compress: vi.fn(),
}));

vi.mock("@/components/providers/ParkingProvider", () => ({
  useParking: () => ({
    ready: true,
    loadError: null,
    sessions: app.current ? [app.current] : [],
    current: app.current,
    parked: app.current ? [app.current] : [],
    vehicles: app.vehicles,
    me: "demo",
    saveParking: app.saveParking,
    loadPhoto: async () => null,
    retry: () => {},
  }),
}));
vi.mock("@/components/parking/ParkingMap", () => ({ ParkingMap: () => null }));
vi.mock("@/components/parking/KeepSpotsNotice", () => ({ KeepSpotsNotice: () => null }));
vi.mock("@/lib/image", () => ({ compressImage: app.compress }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: app.replace, push: app.replace }),
  useSearchParams: () => new URLSearchParams(),
}));

/** A GPS receiver the test controls. */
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
        for (const ok of watchers.values()) {
          ok({ coords: { latitude: 3.149, longitude: 101.713, accuracy } } as GeolocationPosition);
        }
      });
    },
  };
}

/** Photo compression that finishes only when the test says so. */
function slowPhotos() {
  const waiting: (() => void)[] = [];
  app.compress.mockImplementation(
    (file: Blob) => new Promise<Blob>((resolve) => waiting.push(() => resolve(file))),
  );
  return async () => {
    // Photos are processed one after another, so keep releasing until none are left.
    while (waiting.length) await act(async () => waiting.shift()!());
  };
}

const photos = (count: number) =>
  Array.from({ length: count }, (_, i) => new File(["x"], `photo-${i}.jpg`, { type: "image/jpeg" }));

type Submit = (details: ParkingDetails, photos: { add: Blob[]; remove: string[] }) => Promise<void>;

function renderForm() {
  const onSubmit = vi.fn<Submit>().mockResolvedValue(undefined);
  // As the Save screen does when its address names no vehicle: null, not left out.
  render(<ParkingForm defaultVehicle={null} submitLabel="Save Parking" onSubmit={onSubmit} />);
  return onSubmit;
}

const saveButton = () => screen.getByRole("button", { name: /save parking|saving|adding|getting/i });
const bay = () => screen.getByLabelText("Parking bay number");
const gallery = () => screen.getByTestId<HTMLInputElement>("gallery-input");

beforeEach(() => {
  app.current = null;
  app.vehicles = [];
  app.compress.mockImplementation(async (file: Blob) => file);
  URL.createObjectURL = () => "blob:test";
  URL.revokeObjectURL = () => {};
});

afterEach(() => {
  cleanup();
  // Tests without a fake receiver run on a device that has no GPS at all.
  Reflect.deleteProperty(navigator, "geolocation");
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("GPS", () => {
  it("keeps the first fix when Save is tapped while accuracy is still improving", async () => {
    const gps = fakeGps();
    const onSubmit = renderForm();
    fireEvent.change(bay(), { target: { value: "128" } });
    gps.fix(80);
    fireEvent.click(saveButton());

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ latitude: 3.149, longitude: 101.713, locationAccuracy: 80 });
  });

  it("waits for the first fix when Save is tapped before there is one", async () => {
    const gps = fakeGps();
    const onSubmit = renderForm();
    fireEvent.change(bay(), { target: { value: "128" } });
    fireEvent.click(saveButton());
    expect(onSubmit).not.toHaveBeenCalled();
    gps.fix(40);

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ latitude: 3.149, locationAccuracy: 40 });
  });

  it("does not wait for ever: saves without GPS after five seconds", async () => {
    vi.useFakeTimers();
    fakeGps();
    const onSubmit = renderForm();
    fireEvent.change(bay(), { target: { value: "128" } });
    fireEvent.click(saveButton());

    await act(() => vi.advanceTimersByTimeAsync(4_900));
    expect(onSubmit).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(200));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ latitude: null, parkingBay: "128" });
  });
});

describe("photos", () => {
  it("waits for photos that are still being processed before saving", async () => {
    const finish = slowPhotos();
    const onSubmit = renderForm();
    await userEvent.upload(gallery(), photos(2));
    fireEvent.click(saveButton());
    expect(onSubmit).not.toHaveBeenCalled();
    await finish();

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][1].add).toHaveLength(2);
  });

  it("counts photos still being processed towards the limit of ten", async () => {
    const finish = slowPhotos();
    renderForm();
    await userEvent.upload(gallery(), photos(8));
    await userEvent.upload(gallery(), photos(5));
    await finish();

    await waitFor(() => expect(screen.getAllByRole("button", { name: "Remove photo" })).toHaveLength(10));
    expect(app.compress).toHaveBeenCalledTimes(10);
  });
});

describe("keyboard", () => {
  it("does not save when Done or Enter is pressed in a text field", async () => {
    const onSubmit = renderForm();
    await userEvent.type(bay(), "12{Enter}");
    expect(bay()).toHaveProperty("value", "12");
    await userEvent.type(screen.getByLabelText(/place name/i), "Mid Valley{Enter}");
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe("a parking time before the current spot", () => {
  const current: LocalSession = {
    id: "current",
    userId: "demo",
    parkingLocation: "Suria KLCC",
    floor: "B2",
    parkingZone: "",
    parkingBay: "7",
    notes: "",
    latitude: null,
    longitude: null,
    locationAccuracy: null,
    parkedAt: new Date(Date.now() - 3_600_000).toISOString(),
    remindAt: null,
    endedAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    photos: [],
    state: "synced",
    rev: 1,
  };

  it("says it goes to history and opens the record that was saved", async () => {
    app.current = current;
    app.saveParking.mockImplementation(async (details: ParkingDetails) => ({
      ...current,
      ...details,
      id: "older",
      endedAt: current.parkedAt,
    }));
    render(<SaveView />);
    screen.getByText(/this becomes your current spot/i);

    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    fireEvent.change(screen.getByLabelText("Parked date and time"), { target: { value: "2020-01-05T09:30" } });
    expect(screen.queryByText(/this becomes your current spot/i)).toBeNull();
    screen.getByText(/stays your current spot/i);
    expect(screen.queryByText("Remind me to return")).toBeNull();

    fireEvent.change(bay(), { target: { value: "128" } });
    fireEvent.click(saveButton());
    await waitFor(() => expect(app.replace).toHaveBeenCalledWith("/session?id=older"));
  });
});

describe("more than one vehicle", () => {
  const vehicle = (id: string, name: string, ownerId = "demo"): LocalVehicle => ({
    id,
    ownerId,
    name,
    plate: "",
    ownerLabel: ownerId === "demo" ? null : "mum@example.com",
    members: [],
    createdAt: id === "demo" ? "2026-01-01T00:00:00.000Z" : "2026-02-01T00:00:00.000Z",
    updatedAt: "2026-02-01T00:00:00.000Z",
    state: "synced",
    rev: 1,
  });
  const spot: LocalSession = {
    id: "spot",
    userId: "mum",
    vehicleId: "family",
    parkingLocation: "Suria KLCC",
    floor: "B2",
    parkingZone: "",
    parkingBay: "7",
    notes: "",
    latitude: null,
    longitude: null,
    locationAccuracy: null,
    parkedAt: new Date(Date.now() - 3_600_000).toISOString(),
    remindAt: new Date(Date.now() + 3_600_000).toISOString(),
    endedAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    photos: [{ id: "p", storagePath: "mum/spot/p.jpg", createdAt: new Date().toISOString(), state: "synced" }],
    state: "synced",
    rev: 1,
  };

  it("saves the spot for the vehicle you choose", async () => {
    app.vehicles = [vehicle("demo", "My car"), vehicle("bike", "Motorbike")];
    const onSubmit = renderForm();
    expect(screen.getByRole("button", { name: "My car" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Motorbike" }));
    fireEvent.change(bay(), { target: { value: "3" } });
    fireEvent.click(saveButton());

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ vehicleId: "bike", parkingBay: "3" });
  });

  it("starts a newcomer on the car shared with them, not on an empty one of their own", async () => {
    app.vehicles = [vehicle("family", "Family car", "mum")];
    const onSubmit = renderForm();
    expect(screen.getByRole("button", { name: "Family car" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.change(bay(), { target: { value: "3" } });
    fireEvent.click(saveButton());

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ vehicleId: "family" });
  });

  it("leaves a family member's vehicle, reminder and photos alone when you edit their record", async () => {
    app.vehicles = [vehicle("family", "Family car", "mum")];
    const onSubmit = vi.fn<Submit>().mockResolvedValue(undefined);
    render(<ParkingForm initial={spot} submitLabel="Save changes" onSubmit={onSubmit} />);
    expect(screen.queryByText("Which vehicle?")).toBeNull();
    expect(screen.queryByText("Remind me to return")).toBeNull();
    expect(screen.getByRole("list", { name: "Photos" }).children).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Remove photo" })).toBeNull();

    fireEvent.change(bay(), { target: { value: "9" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ parkingBay: "9", remindAt: spot.remindAt });
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty("vehicleId");
  });
});
