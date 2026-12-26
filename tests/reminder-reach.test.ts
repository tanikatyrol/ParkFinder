// @vitest-environment jsdom
/** How a reminder will reach the person, given what this phone can do. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { reminderReach, reminderReachText } from "@/lib/reminder-reach";

function setNotifications(permission: NotificationPermission | null) {
  if (permission === null) {
    vi.stubGlobal("Notification", undefined);
    return;
  }
  vi.stubGlobal("Notification", { permission });
}

function setScheduling(on: boolean) {
  if (on) {
    vi.stubGlobal("TimestampTrigger", class {});
    Object.defineProperty(navigator, "serviceWorker", { value: {}, configurable: true });
  } else {
    vi.unstubAllGlobals();
    // jsdom has no service worker; remove the stub if one was added.
    delete (navigator as { serviceWorker?: unknown }).serviceWorker;
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  delete (navigator as { serviceWorker?: unknown }).serviceWorker;
});

describe("reminderReach", () => {
  it("says the phone will alert even when closed, when scheduling and permission are both there", () => {
    setScheduling(true);
    setNotifications("granted");
    expect(reminderReach()).toBe("closed");
  });

  it("says alerts come while the app is open, when permission is granted but scheduling isn't", () => {
    setScheduling(false);
    setNotifications("granted");
    expect(reminderReach()).toBe("open");
  });

  it("says the reminder shows in the app when alerts aren't allowed", () => {
    setScheduling(false);
    setNotifications("default");
    expect(reminderReach()).toBe("in-app");
    setNotifications("denied");
    expect(reminderReach()).toBe("in-app");
  });

  it("says this browser can't show alerts when there is no Notification API", () => {
    setScheduling(false);
    setNotifications(null);
    expect(reminderReach()).toBe("none");
  });
});

describe("reminderReachText", () => {
  it("gives a plain sentence for every case, and a calendar hint where alerts can't be relied on", () => {
    expect(reminderReachText("closed")).toMatch(/even with ParkFinder closed/);
    expect(reminderReachText("open")).toMatch(/while ParkFinder is open/);
    expect(reminderReachText("in-app")).toMatch(/calendar/);
    expect(reminderReachText("none")).toMatch(/calendar/);
  });
});
