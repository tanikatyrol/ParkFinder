// @vitest-environment jsdom
/** The iPhone advice: who sees it, what it says, and "Not now". */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Platform } from "@/lib/install";

const app = vi.hoisted(() => ({
  platform: "ios" as Platform,
  mode: "local",
  ready: true,
  current: null as object | null,
  sessions: [] as object[],
}));

vi.mock("@/components/providers/ParkingProvider", () => ({ useParking: () => app }));
vi.mock("@/lib/install", () => ({ useInstall: () => ({ platform: app.platform }) }));

/** A fresh page load: new in-memory state, same saved data. */
async function open() {
  cleanup();
  vi.resetModules();
  const { KeepSpotsNotice } = await import("@/components/parking/KeepSpotsNotice");
  render(<KeepSpotsNotice />);
}

const notice = () => screen.queryByRole("region", { name: "Keep your saved spots safe" });

beforeEach(() => {
  Object.assign(app, { platform: "ios", mode: "local", ready: true, current: null, sessions: [] });
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("keeping saved spots on iPhone", () => {
  it("asks a new iPhone user to add the app before their first save", async () => {
    await open();
    expect(notice()?.textContent).toContain("Add to Home Screen");
    expect(notice()?.textContent).toContain("before you save your first spot");
  });

  it("warns that a current spot stays behind", async () => {
    const spot = {};
    Object.assign(app, { current: spot, sessions: [spot] });
    await open();
    expect(notice()?.textContent).toContain("after you've found your car");
  });

  it("warns that past spots stay behind", async () => {
    app.sessions = [{}];
    await open();
    expect(notice()?.textContent).toContain("stay in Safari");
  });

  it.each([
    ["the installed app", { platform: "installed" }],
    ["Android", { platform: "android" }],
    ["a computer", { platform: "other" }],
    ["accounts that back spots up", { mode: "cloud" }],
    ["records still loading", { ready: false }],
  ])("stays out of the way for %s", async (_, state) => {
    Object.assign(app, state);
    await open();
    expect(notice()).toBeNull();
  });

  it("stays hidden for 30 days after Not now", async () => {
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(notice()).toBeNull();

    const tapped = Date.now();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(tapped + 29 * 86_400_000);
    await open();
    expect(notice()).toBeNull();

    vi.setSystemTime(tapped + 31 * 86_400_000);
    await open();
    expect(notice()).not.toBeNull();
  });
});
