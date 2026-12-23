import { describe, expect, it } from "vitest";
import { linkError } from "@/lib/auth-errors";
import { buildIcs } from "@/lib/calendar";
import { resolveConfig } from "@/lib/config";
import { floorCode, parkedAgoSentence, spokenDuration, spotSummary } from "@/lib/format";

const MIN = 60_000;

describe("elapsed time", () => {
  it("reads naturally", () => {
    const parked = "2026-12-22T00:00:00.000Z";
    const at = (ms: number) => parkedAgoSentence(parked, Date.parse(parked) + ms);
    expect(at(10_000)).toBe("You parked your car just now.");
    expect(at(1 * MIN)).toBe("You parked your car 1 minute ago.");
    expect(at(135 * MIN)).toBe("You parked your car 2 hours and 15 minutes ago.");
    expect(at(60 * MIN)).toBe("You parked your car 1 hour ago.");
    expect(spokenDuration(27 * 60 * MIN)).toBe("1 day and 3 hours");
    expect(spokenDuration(9 * 24 * 60 * MIN)).toBe("9 days");
  });

  it("doesn't say you parked what someone else saved, or call every vehicle a car", () => {
    const parked = "2026-12-22T00:00:00.000Z";
    const later = Date.parse(parked) + 5 * MIN;
    expect(parkedAgoSentence(parked, later, { own: false, several: true })).toBe("Parked 5 minutes ago.");
    expect(parkedAgoSentence(parked, later, { several: true })).toBe("You parked 5 minutes ago.");
  });
});

describe("floor labels", () => {
  it("shortens common floor names for the big display", () => {
    expect(floorCode("Ground Floor")).toBe("G");
    expect(floorCode("Level 3")).toBe("L3");
    expect(floorCode("b2")).toBe("B2");
    expect(floorCode("Lower Ground")).toBe("LG");
    expect(floorCode("Roof")).toBe("RF");
    expect(floorCode("")).toBe("–");
  });

  it("summarises a spot", () => {
    expect(spotSummary({ floor: "B2", parkingZone: "C", parkingBay: "128" })).toBe("Floor B2 · Zone C · Bay 128");
    expect(spotSummary({ floor: "Level 1", parkingZone: "", parkingBay: "" })).toBe("Level 1");
  });
});

describe("calendar reminder", () => {
  it("creates a valid event with an alarm", () => {
    const ics = buildIcs(
      {
        uid: "abc",
        start: new Date("2026-12-22T10:30:00.000Z"),
        title: "Go back to your car",
        description: "Floor B2, Zone C; Bay 128\nPavilion",
        location: "Pavilion Kuala Lumpur, Bukit Bintang, a very long place name that needs folding",
        latitude: 3.1,
        longitude: 101.7,
      },
      new Date("2026-12-22T08:00:00.000Z"),
    );
    expect(ics).toContain("DTSTART:20261222T103000Z");
    expect(ics).toContain("DESCRIPTION:Floor B2\\, Zone C\\; Bay 128\\nPavilion");
    expect(ics).toContain("BEGIN:VALARM");
    for (const line of ics.split("\r\n")) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
  });
});

describe("configuration", () => {
  const jwt = (role: string) => `x.${Buffer.from(JSON.stringify({ role })).toString("base64url")}.y`;

  it("keeps records on the device without variables", () => {
    expect(resolveConfig(undefined, "").mode).toBe("local");
  });

  it("accepts publishable and legacy anon keys, tidying the URL", () => {
    const cloud = resolveConfig("https://abc.supabase.co/rest/v1/", "sb_publishable_123");
    expect(cloud).toMatchObject({ mode: "cloud", supabaseUrl: "https://abc.supabase.co" });
    expect(resolveConfig("https://abc.supabase.co", jwt("anon")).mode).toBe("cloud");
  });

  it("refuses secret keys and half-finished setups", () => {
    expect(resolveConfig("https://abc.supabase.co", "sb_secret_123").mode).toBe("misconfigured");
    expect(resolveConfig("https://abc.supabase.co", jwt("service_role")).mode).toBe("misconfigured");
    expect(resolveConfig("https://abc.supabase.co", "").problem).toMatch(/PUBLISHABLE/);
    expect(resolveConfig("abc.supabase.co", "sb_publishable_1").mode).toBe("misconfigured");
  });
});

describe("errors from email links and Google", () => {
  it("stays quiet for a normal address", () => {
    expect(linkError("")).toBeNull();
    expect(linkError("#access_token=abc&type=recovery")).toBeNull();
  });

  it("explains an expired or reused link", () => {
    expect(linkError("#error=access_denied&error_code=otp_expired")).toMatch(/expired or was already used/);
  });

  it("never repeats text from the address bar", () => {
    const message = linkError("#error=x&error_code=y&error_description=Call+this+number+now");
    expect(message).toMatch(/email link didn't work/);
    expect(message).not.toMatch(/number/);
  });

  it("puts Google problems down to Google", () => {
    expect(linkError("#error=access_denied")).toMatch(/Google sign-in didn't finish/); // pressed Cancel
    // e.g. a wrong client secret, seen right after leaving for Google
    expect(linkError("#error=server_error&error_code=unexpected_failure", true)).toMatch(/Google/);
    expect(linkError("#error=access_denied&error_code=otp_expired", true)).toMatch(/email link has expired/);
    expect(linkError("#access_token=abc", true)).toBeNull();
  });
});
