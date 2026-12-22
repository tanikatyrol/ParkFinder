// @vitest-environment jsdom
/** Saving a parking spot: what happens when the driver taps faster than the phone works. */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ParkingForm } from "@/components/parking/ParkingForm";
import { SaveView } from "@/components/views/SaveView";
import type { LocalSession, ParkingDetails } from "@/lib/types";

const app = vi.hoisted(() => ({
  current: null as LocalSession | null,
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
    saveParking: app.saveParking,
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
  render(<ParkingForm submitLabel="Save Parking" onSubmit={onSubmit} />);
  return onSubmit;
}

const saveButton = () => screen.getByRole("button", { name: /save parking|saving|adding|getting/i });
const bay = () => screen.getByLabelText("Parking bay number");
const gallery = () => screen.getByTestId<HTMLInputElement>("gallery-input");

beforeEach(() => {
  app.current = null;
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
