import type { Locale } from "./locales";
import * as areas from "./areas";

/** Every message, by language, built from the parts of the app in ./areas. */
type Table = Record<string, string>;

const build = (locale: Locale): Table =>
  Object.assign({}, ...Object.values(areas).map((area) => area[locale] as Table));

export const MESSAGES: Record<Locale, Table> = {
  en: build("en"),
  ms: build("ms"),
  zh: build("zh"),
  ta: build("ta"),
};

/** The keys that exist in English. Calling t() with anything else is a type error. */
export type MessageKey = {
  [K in keyof typeof areas]: keyof (typeof areas)[K]["en"];
}[keyof typeof areas] &
  string;
