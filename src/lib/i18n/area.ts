import type { Locale } from "./locales";

/** One part of the app's text, in every language. English is the reference; see tests/i18n.test.ts. */
export type Area = Record<Locale, Record<string, string>>;
