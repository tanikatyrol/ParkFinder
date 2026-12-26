// @vitest-environment jsdom
/**
 * Alerts the phone raises at a set time (lib/scheduled-reminders), with the
 * browser's notification list stubbed as a small in-memory fake.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { alertsToCancel, cancelScheduledReminder, revealScheduledReminder, scheduleReminder } from "@/lib/scheduled-reminders";

interface Shown {
  title: string;
  body: string;
  tag: string;
  closed: boolean;
  close: () => void;
}

let shown: Shown[];
let worker: {
  showNotification: ReturnType<typeof vi.fn>;
  getNotifications: (filter?: { tag?: string }) => Promise<Shown[]>;
};

const FUTURE = "2099-01-01T12:00:00.000Z";

function install() {
  shown = [];
  worker = {
    showNotification: vi.fn(async (title: string, options: { body: string; tag: string }) => {
      shown.push({ title, body: options.body, tag: options.tag, closed: false, close: () => undefined });
      shown[shown.length - 1].close = () => {
        shown.find((s) => s.title === title && !s.closed)!.closed = true;
      };
    }),
    getNotifications: async (filter) => shown.filter((s) => !s.closed && (!filter?.tag || s.tag === filter.tag)),
  };
  vi.stubGlobal("TimestampTrigger", class {
    timestamp: number;
    constructor(t: number) {
      this.timestamp = t;
    }
  });
  vi.stubGlobal("Notification", { permission: "granted" });
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { getRegistration: async () => worker },
  });
}

beforeEach(install);
afterEach(() => {
  vi.unstubAllGlobals();
  delete (navigator as { serviceWorker?: unknown }).serviceWorker;
});

describe("scheduling a reminder", () => {
  it("raises it at the time, with a link back to the spot", async () => {
    expect(await scheduleReminder("spot-1", FUTURE, "Level 3, bay 128")).toBe("scheduled");
    expect(worker.showNotification).toHaveBeenCalledTimes(1);
    const [title, options] = worker.showNotification.mock.calls[0];
    expect(title).toBe(`parkfinder:return:spot-1:${Date.parse(FUTURE)}`);
    expect(options.body).toBe("Level 3, bay 128");
    expect(options.data.url).toBe("/find?id=spot-1");
    expect(options.showTrigger.timestamp).toBe(Date.parse(FUTURE));
  });

  it("never schedules the same reminder twice", async () => {
    await scheduleReminder("spot-1", FUTURE, "x");
    expect(await scheduleReminder("spot-1", FUTURE, "x")).toBe("already");
    expect(worker.showNotification).toHaveBeenCalledTimes(1);
  });

  it("replaces an old time for the same spot instead of keeping both", async () => {
    await scheduleReminder("spot-1", FUTURE, "x");
    const later = "2099-01-01T13:00:00.000Z";
    expect(await scheduleReminder("spot-1", later, "x")).toBe("scheduled");
    expect(shown.filter((s) => !s.closed).map((s) => s.title)).toEqual([`parkfinder:return:spot-1:${Date.parse(later)}`]);
  });

  it("does nothing for a time already in the past", async () => {
    expect(await scheduleReminder("spot-1", "2000-01-01T00:00:00.000Z", "x")).toBe("unsupported");
    expect(worker.showNotification).not.toHaveBeenCalled();
  });

  it("does nothing when notifications aren't allowed", async () => {
    vi.stubGlobal("Notification", { permission: "default" });
    expect(await scheduleReminder("spot-1", FUTURE, "x")).toBe("unsupported");
  });

  it("does nothing on a browser that can't schedule", async () => {
    vi.stubGlobal("TimestampTrigger", undefined);
    expect(await scheduleReminder("spot-1", FUTURE, "x")).toBe("unsupported");
  });

  it("reports failed when the browser refuses the alert", async () => {
    worker.showNotification.mockRejectedValueOnce(new Error("quota"));
    expect(await scheduleReminder("spot-1", FUTURE, "x")).toBe("failed");
  });
});

describe("cancelling and revealing", () => {
  it("takes a spot's waiting alert off the phone, and leaves other spots alone", async () => {
    await scheduleReminder("spot-1", FUTURE, "a");
    await scheduleReminder("spot-2", FUTURE, "b");
    await cancelScheduledReminder("spot-1");
    expect(shown.find((s) => s.tag.includes("spot-1"))!.closed).toBe(true);
    expect(shown.find((s) => s.tag.includes("spot-2"))!.closed).toBe(false);
  });

  it("swaps a fired alert's internal title for the wording people should read", async () => {
    await scheduleReminder("spot-1", FUTURE, "old wording");
    await revealScheduledReminder("/find?id=spot-1", "new wording");
    // The scheduled alert is closed, and a readable one takes its place.
    expect(shown[0].closed).toBe(true);
    const readable = shown.find((s) => !s.closed);
    expect(readable?.title).toBe("Time to head back to your car");
    expect(readable?.body).toBe("new wording");
  });
});

describe("which alerts an update takes off the phone", () => {
  it("cancels the spot's alert when its reminder is cleared", () => {
    expect(alertsToCancel("spot-1", { remindAt: null }, [])).toEqual(["spot-1"]);
  });

  it("keeps the alert when only the details change, or the reminder is moved", () => {
    expect(alertsToCancel("spot-1", { floor: "B3" }, [])).toEqual([]);
    expect(alertsToCancel("spot-1", { remindAt: FUTURE }, [])).toEqual([]);
  });

  it("also takes off the alerts of spots that were closed by this save", () => {
    expect(alertsToCancel("spot-1", { floor: "B3" }, ["spot-9"])).toEqual(["spot-9"]);
  });
});
