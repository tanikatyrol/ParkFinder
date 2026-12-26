// @vitest-environment jsdom
/** The reminder card and its picker, on a parked spot. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReminderCard } from "@/components/parking/ReminderCard";
import { ReminderPicker, resolveReminder } from "@/components/parking/ReminderPicker";
import type { ParkingSession } from "@/lib/types";

const app = vi.hoisted(() => ({ updateParking: vi.fn(), toast: vi.fn() }));
vi.mock("@/components/providers/ParkingProvider", () => ({
  useParking: () => ({ updateParking: app.updateParking }),
}));
vi.mock("@/components/ui/Toast", () => ({ useToast: () => app.toast }));

const REMIND = "2099-01-01T12:00:00.000Z";
const spot = (remindAt: string | null) =>
  ({
    id: "spot-1",
    parkingLocation: "Pavilion",
    floor: "B2",
    parkingBay: "128",
    notes: "",
    latitude: null,
    longitude: null,
    parkedAt: "2098-12-31T10:00:00.000Z",
    remindAt,
  }) as unknown as ParkingSession;

beforeEach(() => {
  app.updateParking.mockReset().mockResolvedValue(undefined);
  app.toast.mockReset();
  vi.stubGlobal("Notification", { permission: "granted", requestPermission: vi.fn() });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("resolveReminder", () => {
  const NOW = Date.parse("2026-12-24T10:00:00.000Z");

  it("turns a preset into a time from now", () => {
    expect(resolveReminder({ kind: "in", minutes: 30 }, NOW)).toBe("2026-12-24T10:30:00.000Z");
  });

  it("keeps an existing time as it is, and no reminder stays none", () => {
    expect(resolveReminder({ kind: "keep", iso: REMIND }, NOW)).toBe(REMIND);
    expect(resolveReminder({ kind: "none" }, NOW)).toBeNull();
  });

  it("refuses a time in the past, and a time that isn't a time", () => {
    expect(() => resolveReminder({ kind: "at", value: "2020-01-01T10:00" }, NOW)).toThrow(/in the future/);
    expect(() => resolveReminder({ kind: "at", value: "" }, NOW)).toThrow(/Choose a reminder time/);
  });
});

describe("ReminderPicker", () => {
  it("offers presets and reports the one picked", () => {
    const onChange = vi.fn();
    render(<ReminderPicker value={{ kind: "none" }} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "No reminder" }));
    expect(onChange).toHaveBeenCalledWith({ kind: "none" });
    const preset = screen.getAllByRole("button").find((b) => b.getAttribute("aria-pressed") === "false" && b.textContent !== "No reminder" && b.textContent !== "Pick a time");
    fireEvent.click(preset!);
    expect(onChange.mock.calls.at(-1)?.[0]).toMatchObject({ kind: "in" });
  });

  it("asks for a time when 'Pick a time' is chosen", () => {
    const onChange = vi.fn();
    render(<ReminderPicker value={{ kind: "at", value: "2099-01-01T12:00" }} onChange={onChange} />);
    expect(screen.getByLabelText("Reminder date and time")).toBeTruthy();
  });
});

describe("ReminderCard, on your own car", () => {
  it("sets a reminder straight from a preset", async () => {
    render(<ReminderCard session={spot(null)} owner={null} />);
    const preset = screen.getByRole("button", { name: /30 min|30 minutes/i });
    fireEvent.click(preset);
    await vi.waitFor(() => expect(app.updateParking).toHaveBeenCalledTimes(1));
    const [id, changes] = app.updateParking.mock.calls[0];
    expect(id).toBe("spot-1");
    expect(Date.parse(changes.remindAt)).toBeGreaterThan(Date.now());
    await vi.waitFor(() => expect(app.toast.mock.calls.at(-1)?.[0]).toMatch(/Reminder set for/));
  });

  it("removes a reminder that is set", async () => {
    render(<ReminderCard session={spot(REMIND)} owner={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    await vi.waitFor(() => expect(app.updateParking).toHaveBeenCalledWith("spot-1", { remindAt: null }));
    await vi.waitFor(() => expect(app.toast).toHaveBeenCalledWith("Reminder removed"));
  });

  it("offers the calendar file and a Google Calendar link for a set reminder", () => {
    render(<ReminderCard session={spot(REMIND)} owner={null} />);
    expect(screen.getByRole("button", { name: "Add to calendar" })).toBeTruthy();
    const link = screen.getByRole("link", { name: "Google Calendar" });
    expect(link.getAttribute("href")).toContain("calendar.google.com");
  });

  it("says how the alert will reach you", () => {
    vi.stubGlobal("Notification", { permission: "default" });
    render(<ReminderCard session={spot(null)} owner={null} />);
    expect(screen.getByText(/calendar/)).toBeTruthy();
  });
});

describe("ReminderCard, on someone else's car", () => {
  it("names who set it, and doesn't let you change it", () => {
    render(<ReminderCard session={spot(REMIND)} owner="Mum" />);
    expect(screen.getByText("Set by Mum, who saved this spot.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
    expect(screen.getByRole("button", { name: "Add to my calendar" })).toBeTruthy();
  });

  it("shows nothing when there is no reminder to share", () => {
    const { container } = render(<ReminderCard session={spot(null)} owner="Mum" />);
    expect(container.textContent).toBe("");
  });
});
