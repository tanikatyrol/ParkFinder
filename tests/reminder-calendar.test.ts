/** The "Add to calendar" file for a return-to-car reminder. */
import { describe, expect, it } from "vitest";
import { buildIcs } from "@/lib/calendar";
import { reminderCalendarEvent } from "@/lib/reminder-event";

const spot = {
  id: "spot-1",
  parkingLocation: "Pavilion, Level 3",
  floor: "B2",
  parkingZone: "",
  parkingBay: "128",
  notes: "Near the lift, a bit dusty",
  latitude: 3.149,
  longitude: 101.713,
};
const REMIND = "2026-12-24T12:30:00.000Z";

describe("the calendar event for a reminder", () => {
  it("starts at the reminder time and names the car park", () => {
    const event = reminderCalendarEvent(spot, REMIND);
    expect(event.start.toISOString()).toBe(REMIND);
    expect(event.title).toContain("Return to your car");
    expect(event.location).toBe("Pavilion, Level 3");
    expect(event.description).toContain("Parked at Pavilion, Level 3");
  });

  it("gets a new id when the reminder moves, so the calendar keeps both", () => {
    const first = reminderCalendarEvent(spot, REMIND);
    const moved = reminderCalendarEvent(spot, "2026-12-24T13:00:00.000Z");
    expect(first.uid).not.toBe(moved.uid);
    expect(first.uid.startsWith("spot-1-")).toBe(true);
  });
});

describe("the .ics file", () => {
  const ics = buildIcs(reminderCalendarEvent(spot, REMIND), new Date("2026-12-24T10:00:00.000Z"));

  it("is a calendar with one event that has an alarm when it starts", () => {
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("BEGIN:VEVENT");
    expect(ics).toContain("DTSTART:20261224T123000Z");
    expect(ics).toContain("TRIGGER:PT0M");
    expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
  });

  it("includes the place and the map position", () => {
    expect(ics).toContain("LOCATION:Pavilion\\, Level 3");
    expect(ics).toContain("GEO:3.149;101.713");
  });

  it("escapes commas and keeps every line within 75 octets", () => {
    for (const line of ics.split("\r\n")) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
  });

  it("leaves out the map position when the spot has none", () => {
    const plain = buildIcs({ ...reminderCalendarEvent({ ...spot, latitude: null, longitude: null }, REMIND) });
    expect(plain).not.toContain("GEO:");
  });
});
