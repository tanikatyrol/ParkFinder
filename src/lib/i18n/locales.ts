/** The languages ParkFinder speaks. English is the reference: every other language must have every English key. */
export const LOCALES = [
  { code: "en", name: "English", native: "English", tag: "en-MY" },
  { code: "ms", name: "Malay", native: "Bahasa Melayu", tag: "ms-MY" },
  { code: "zh", name: "Chinese", native: "中文", tag: "zh-CN" },
  { code: "ta", name: "Tamil", native: "தமிழ்", tag: "ta" },
] as const;

export type Locale = (typeof LOCALES)[number]["code"];

export const DEFAULT_LOCALE: Locale = "en";

export function isLocale(value: unknown): value is Locale {
  return LOCALES.some((l) => l.code === value);
}

/** The BCP-47 tag for dates and numbers. English uses the phone's own settings, as before. */
export function intlTag(locale: Locale): string | undefined {
  return locale === "en" ? undefined : LOCALES.find((l) => l.code === locale)?.tag;
}
