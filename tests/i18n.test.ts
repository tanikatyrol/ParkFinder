import { describe, expect, it } from "vitest";
import * as areas from "../src/lib/i18n/areas";
import { LOCALES } from "../src/lib/i18n/locales";
import { MESSAGES } from "../src/lib/i18n/messages";

/** Every area, flattened: key → text, per language. */
const all = Object.values(areas);
const english = Object.assign({}, ...all.map((area) => area.en)) as Record<string, string>;
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const emphasis = (text: string) => (text.match(/\[\[.+?\]\]/g) ?? []).length;

describe("translations", () => {
  it("has the four languages, with English first", () => {
    expect(LOCALES.map((l) => l.code)).toEqual(["en", "ms", "zh", "ta"]);
  });

  it("gives every language every English key, and no extra keys", () => {
    for (const locale of LOCALES) {
      const keys = Object.keys(MESSAGES[locale.code]).sort();
      expect(keys, locale.code).toEqual(Object.keys(english).sort());
    }
  });

  it("has no empty messages", () => {
    for (const locale of LOCALES) {
      for (const [key, text] of Object.entries(MESSAGES[locale.code])) {
        expect(text.trim(), `${locale.code} ${key}`).not.toBe("");
      }
    }
  });

  it("keeps the same {placeholders} as English in every language", () => {
    for (const locale of LOCALES) {
      for (const [key, text] of Object.entries(MESSAGES[locale.code])) {
        expect(placeholders(text), `${locale.code} ${key}`).toEqual(placeholders(english[key]));
      }
    }
  });

  it("keeps the same [[emphasis]] pieces as English in every language", () => {
    for (const locale of LOCALES) {
      for (const [key, text] of Object.entries(MESSAGES[locale.code])) {
        expect(emphasis(text), `${locale.code} ${key}`).toBe(emphasis(english[key]));
      }
    }
  });

  it("gives every plural both a .one and a .other form", () => {
    for (const locale of LOCALES) {
      const table = MESSAGES[locale.code];
      for (const key of Object.keys(table)) {
        if (key.endsWith(".one")) {
          const base = key.slice(0, -4);
          expect(table[`${base}.other`], `${locale.code} ${base}.other`).toBeDefined();
        }
        if (key.endsWith(".other")) {
          const base = key.slice(0, -6);
          expect(table[`${base}.one`], `${locale.code} ${base}.one`).toBeDefined();
        }
      }
    }
  });
});
