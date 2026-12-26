/** Speaking instead of typing: what a phone hears, and how it becomes a spot. */
import { describe, expect, it } from "vitest";
import { dictationLanguages } from "@/hooks/useVoiceInput";
import { LIMITS } from "@/lib/config";
import { appendDictation, parseDictation, spokenNumber } from "@/lib/dictation";

describe("numbers said aloud", () => {
  it("reads digits one at a time", () => {
    expect(spokenNumber("one two eight")).toBe("128");
    expect(spokenNumber("oh five")).toBe("05");
    expect(spokenNumber("1 2 8")).toBe("128");
  });

  it("reads tens with a unit", () => {
    expect(spokenNumber("twenty one")).toBe("21");
    expect(spokenNumber("forty five")).toBe("45");
    expect(spokenNumber("twenty-one")).toBe("21");
  });

  it("keeps a letter that comes before the number", () => {
    expect(spokenNumber("b 12")).toBe("b12");
    expect(spokenNumber("B twelve")).toBe("b12");
  });

  it("hands back words that aren't a number", () => {
    expect(spokenNumber("hundred")).toBe("hundred");
  });
});

describe("a spoken parking note", () => {
  it("fills in the floor, bay and note", () => {
    expect(parseDictation("floor B2 bay 128 near the lift lobby")).toEqual({
      floor: "B2",
      bay: "128",
      notes: "near the lift lobby",
    });
  });

  it("understands levels, basements and words for numbers", () => {
    expect(parseDictation("I'm on level three, bay one two eight, beside the pillar")).toEqual({
      floor: "Level 3",
      bay: "128",
      notes: "I'm, beside the pillar",
    });
    expect(parseDictation("basement two zone C bay 21")).toEqual({ floor: "B2", zone: "C", bay: "21", notes: "" });
  });

  it("knows the ground floor and the roof", () => {
    expect(parseDictation("ground floor, zone blue, in the Mid Valley car park")).toEqual({
      floor: "Ground Floor",
      zone: "Blue",
      place: "Mid Valley car park",
      notes: "",
    });
    expect(parseDictation("roof, bay forty five")).toEqual({ floor: "Roof", bay: "45", notes: "" });
  });

  it("understands a bay with a letter, a bay number, a lot and a zone said first", () => {
    expect(parseDictation("at Pavilion KL mall, bay B twelve")).toEqual({ place: "Pavilion KL mall", bay: "B12", notes: "" });
    expect(parseDictation("bay number twenty-one, orange zone")).toEqual({ bay: "21", zone: "Orange", notes: "" });
    expect(parseDictation("lot 12")).toEqual({ bay: "12", notes: "" });
    expect(parseDictation("Zone c. Bay 7. Level 4.")).toEqual({ floor: "Level 4", zone: "C", bay: "7", notes: "" });
  });

  it("keeps everything it doesn't understand as the note, so nothing said is lost", () => {
    expect(parseDictation("parked near the lift")).toEqual({ notes: "parked near the lift" });
    expect(parseDictation("second floor bay 5")).toEqual({ bay: "5", notes: "second floor" });
    expect(parseDictation("   ")).toEqual({ notes: "" });
  });
});

describe("dictation settings", () => {
  it("tries the phone's own language first, then English", () => {
    expect(dictationLanguages("ms-MY")).toEqual(["ms-MY", "en-MY", "en-GB", "en-US"]);
    expect(dictationLanguages("zh-CN")).toEqual(["zh-CN", "en-MY", "en-GB", "en-US"]);
  });

  it("doesn't repeat English for an English phone", () => {
    expect(dictationLanguages("en-US")).toEqual(["en-US", "en-MY", "en-GB"]);
    expect(dictationLanguages("en-MY")).toEqual(["en-MY", "en-GB", "en-US"]);
    expect(dictationLanguages("")).toEqual(["en-MY", "en-GB", "en-US"]);
  });

});

describe("dictated words added to a note", () => {
  it("adds them to what is already written, with one space between", () => {
    expect(appendDictation("", "  near the lift ")).toBe("near the lift");
    expect(appendDictation("Beside the pillar", "near the lift")).toBe("Beside the pillar near the lift");
    expect(appendDictation("Beside the pillar  ", "near the lift")).toBe("Beside the pillar near the lift");
  });

  it("changes nothing when nothing was heard", () => {
    expect(appendDictation("Beside the pillar", "   ")).toBe("Beside the pillar");
  });

  it("never goes over the length the database accepts", () => {
    expect(appendDictation("a".repeat(LIMITS.notes), "and more")).toHaveLength(LIMITS.notes);
  });
});
