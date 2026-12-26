"use client";

/**
 * The language the app speaks. Chosen in Settings, kept on this device, and
 * used by React screens (useT) and by the plain functions that build text
 * (tNow), such as reminders and share messages.
 */
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { DEFAULT_LOCALE, intlTag, isLocale, LOCALES, type Locale } from "./locales";
import { MESSAGES, type MessageKey } from "./messages";
import { markup, plural, translate, type Vars } from "./translate";

export const LANGUAGE_KEY = "parkfinder:language";

const listeners = new Set<() => void>();
let unsaved: Locale | null = null; // still applies if the browser refuses to save
let cached: Locale | null = null;

export function readLocale(): Locale {
  if (cached) return cached;
  if (unsaved) return unsaved;
  try {
    const value = localStorage.getItem(LANGUAGE_KEY);
    cached = isLocale(value) ? value : DEFAULT_LOCALE;
  } catch {
    cached = DEFAULT_LOCALE;
  }
  return cached;
}

export function setLocale(locale: Locale) {
  try {
    localStorage.setItem(LANGUAGE_KEY, locale);
    unsaved = null;
  } catch {
    unsaved = locale;
  }
  cached = locale;
  applyToPage(locale);
  listeners.forEach((listener) => listener());
}

function applyToPage(locale: Locale) {
  if (typeof document === "undefined") return;
  document.documentElement.lang = LOCALES.find((l) => l.code === locale)?.tag ?? "en";
  document.documentElement.dir = "ltr";
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Changed in another tab.
  const onStorage = () => {
    cached = null;
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** The current language. Starts as English on the server, then switches to the saved one. */
export function useLocale(): Locale {
  return useSyncExternalStore(subscribe, readLocale, () => DEFAULT_LOCALE);
}

/** Keeps <html lang> in step with the chosen language. */
export function useApplyLocale() {
  const locale = useLocale();
  useEffect(() => applyToPage(locale), [locale]);
}

export interface T {
  (key: MessageKey, vars?: Vars): string;
  /** "minute" with n=1 → "1 minute"; with n=5 → "5 minutes". Uses the "<key>.one" and "<key>.other" messages. */
  plural(key: string, n: number, vars?: Vars): string;
  /** A message with emphasis: each [[piece]] is passed to `mark` (for example, to make it bold). */
  rich<V>(key: MessageKey, mark: (text: string) => V): (string | V)[];
  /** The Intl tag for dates in this language (undefined for English, so the phone's own format is used). */
  tag: string | undefined;
  locale: Locale;
}

function makeT(locale: Locale): T {
  const messages = MESSAGES[locale];
  const t = ((key: MessageKey, vars?: Vars) => translate(messages, key, vars)) as T;
  t.plural = (key: string, n: number, vars?: Vars) => plural(messages, key, n, vars);
  t.rich = <V,>(key: MessageKey, mark: (text: string) => V) => markup(messages, key, mark);
  t.tag = intlTag(locale);
  t.locale = locale;
  return t;
}

/** Translation function for React screens. Re-renders when the language changes. */
export function useT(): T {
  const locale = useLocale();
  return useMemo(() => makeT(locale), [locale]);
}

/** Translation for code outside React, such as reminder and share text. Always the current language. */
export function tNow(key: MessageKey, vars?: Vars): string {
  return makeT(readLocale())(key, vars);
}

/** Plural form for code outside React. */
export function pluralNow(key: string, n: number, vars?: Vars): string {
  return makeT(readLocale()).plural(key, n, vars);
}

/** The Intl tag for dates and numbers in the current language. */
export function intlNow(): string | undefined {
  return intlTag(readLocale());
}
