/** Telling the family where the car is, and reading it out. */
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { sessionTitle, spokenFloor, spokenSpot } from "@/lib/format";
import { shareParking, shareText, shareWhatsApp, whatsappUrl } from "@/lib/share";
import type { ParkingSession } from "@/lib/types";

const now = Date.parse("2026-12-24T10:00:00.000Z");

function spot(changes: Partial<ParkingSession> = {}): ParkingSession {
  return {
    id: "s1",
    userId: "me",
    parkingLocation: "Pavilion KL",
    floor: "B2",
    parkingZone: "C",
    parkingBay: "128",
    notes: "Near the lift lobby",
    latitude: 3.1491,
    longitude: 101.7133,
    locationAccuracy: 20,
    parkedAt: new Date(now - 25 * 60_000).toISOString(),
    remindAt: null,
    endedAt: null,
    createdAt: new Date(now).toISOString(),
    updatedAt: new Date(now).toISOString(),
    photos: [],
    ...changes,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, "share");
  Reflect.deleteProperty(navigator, "canShare");
});

describe("the message sent to the family", () => {
  it("says where the car is, line by line, with a map link", () => {
    const text = shareText(spot());
    const lines = text.split("\n");
    expect(lines[0]).toBe("🚗 My car is parked at Pavilion KL");
    expect(lines).toContain("Floor B2 · Zone C · Bay 128");
    expect(lines).toContain("Near the lift lobby");
    expect(lines).toContain("Where it is on the map:");
    expect(text).toContain("https://www.google.com/maps/search/?api=1&query=3.149100,101.713300");
    expect(lines.at(-1)).toBe("Sent from ParkFinder");
  });

  it("names the car and its number plate when there are several", () => {
    expect(shareText(spot(), { vehicle: "Myvi", plate: "WXY 1234" }).split("\n")[0]).toBe("🚗 Myvi · WXY 1234 is parked at Pavilion KL");
    expect(shareText(spot(), { vehicle: "Motorbike" }).split("\n")[0]).toBe("🚗 Motorbike is parked at Pavilion KL");
  });

  it("leaves out what isn't known, and never says the map is missing", () => {
    const text = shareText(spot({ parkingLocation: "", floor: "", parkingZone: "", parkingBay: "", notes: "", latitude: null, longitude: null }));
    expect(text.split("\n")[0]).toBe("🚗 My car is parked at My parking spot");
    expect(text).not.toContain("map");
    expect(text).not.toContain("null");
    expect(text).not.toContain("undefined");
  });

  it("is a WhatsApp link with the message already written", () => {
    const url = new URL(whatsappUrl(spot()));
    expect(url.origin + url.pathname).toBe("https://wa.me/");
    expect(url.searchParams.get("text")).toBe(shareText(spot()));
  });

  it("opens WhatsApp in a new tab, without giving it access to this page, when there's no share sheet", async () => {
    Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    await expect(shareWhatsApp(spot())).resolves.toBe("opened");
    expect(open).toHaveBeenCalledWith(whatsappUrl(spot()), "_blank", "noopener");
  });

  it("sends the first photo with the words through the share sheet when the phone can", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", { configurable: true, value: share });
    Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });
    const loadPhoto = vi.fn().mockResolvedValue(new Blob(["x"], { type: "image/jpeg" }));
    const photo = { id: "p1", storagePath: null, createdAt: "", state: "synced" as const };
    await expect(shareWhatsApp(spot({ photos: [photo] }), loadPhoto)).resolves.toBe("shared");
    const sent = share.mock.calls[0][0] as { text: string; files: File[] };
    expect(sent.text).toBe(shareText(spot({ photos: [photo] })));
    expect(sent.files[0].name).toBe("parking.jpg");
  });

  it("does nothing more when the person closes the share sheet", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    Object.defineProperty(navigator, "share", { configurable: true, value: vi.fn().mockRejectedValue(new DOMException("x", "AbortError")) });
    Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });
    await expect(shareWhatsApp(spot())).resolves.toBe("cancelled");
    expect(open).not.toHaveBeenCalled();
  });

  it("opens the share sheet with the words alone when there's no photo", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", { configurable: true, value: share });
    await expect(shareWhatsApp(spot())).resolves.toBe("shared");
    expect(share).toHaveBeenCalledWith({ title: "Where I parked", text: shareText(spot()) });
  });

  it("still sends the words, without a photo, when the photo can't be read", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", { configurable: true, value: share });
    Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });
    const photo = { id: "p1", storagePath: "gone", createdAt: "", state: "synced" as const };
    await expect(shareWhatsApp(spot({ photos: [photo] }), async () => null)).resolves.toBe("shared");
    expect(share).toHaveBeenCalledWith({ title: "Where I parked", text: shareText(spot({ photos: [photo] })) });
    expect(open).not.toHaveBeenCalled();
  });

  it("falls back to the WhatsApp link when the share sheet refuses", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    Object.defineProperty(navigator, "share", { configurable: true, value: vi.fn().mockRejectedValue(new DOMException("no", "NotAllowedError")) });
    await expect(shareWhatsApp(spot())).resolves.toBe("opened");
    expect(open).toHaveBeenCalledWith(whatsappUrl(spot()), "_blank", "noopener");
  });

  it("copies the details when the phone has no share sheet", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    await expect(shareParking(spot())).resolves.toBe("copied");
    expect(writeText).toHaveBeenCalledWith(shareText(spot()));
  });
});

describe("reading a spot aloud", () => {
  it("says where the car is, the floor, bay and zone, in plain sentences", () => {
    const said = spokenSpot(spot(), { now });
    expect(said).toBe(
      "Your car is at Pavilion KL. Floor B 2. Zone C. Bay 128. You parked 25 minutes ago. Note: Near the lift lobby. A map position was saved.",
    );
  });

  it("reads floor codes as separate letter and number", () => {
    expect(spokenFloor("B2")).toBe("B 2");
    expect(spokenFloor("Level 3")).toBe("Level 3");
    expect(spokenFloor("lg")).toBe("LG");
    expect(spokenFloor("  ")).toBe("");
  });

  it("is honest about what wasn't saved", () => {
    const said = spokenSpot(spot({ parkingLocation: "", floor: "", parkingZone: "", parkingBay: "", notes: "", latitude: null, longitude: null }), { now });
    expect(said).toBe("Your car's parking spot is saved. No floor or bay was noted. You parked 25 minutes ago. No map position was saved.");
  });

  it("doesn't claim someone else's spot as your own", () => {
    expect(spokenSpot(spot(), { now, own: false })).toContain("It parked 25 minutes ago.");
  });

  it("says when the reminder is, if it's still to come", () => {
    const later = spokenSpot(spot({ remindAt: new Date(now + 3_600_000).toISOString() }), { now });
    expect(later).toContain("Your reminder is at");
    const past = spokenSpot(spot({ remindAt: new Date(now - 60_000).toISOString() }), { now });
    expect(past).not.toContain("reminder");
  });

  it("names an unnamed spot the same everywhere", () => {
    expect(sessionTitle({ parkingLocation: "  " })).toBe("My parking spot");
  });
});
