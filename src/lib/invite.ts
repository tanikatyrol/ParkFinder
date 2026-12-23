/**
 * Invite links for sharing a vehicle: /join#invite=<secret>. The secret sits
 * after "#", so it is never sent to the web server or written to its logs.
 */
import { useSyncExternalStore } from "react";

const KEY = "parkfinder:invite";
const listeners = new Set<() => void>();
let memory: string | null = null; // if the browser refuses to save

export const inviteLink = (origin: string, code: string) => `${origin}/join#invite=${code}`;

/** Finds the secret in a link, a pasted message, or on its own. */
export function inviteCode(text: string): string | null {
  return text.match(/(?:#invite=|^\s*)([0-9a-f]{64})(?![0-9a-f])/i)?.[1].toLowerCase() ?? null;
}

/**
 * Remembers the invite being answered. Signing up can take someone away to
 * confirm their email, and that brings them back without the link.
 */
export function keepInvite(code: string | null) {
  memory = code;
  try {
    if (code) localStorage.setItem(KEY, code);
    else localStorage.removeItem(KEY);
  } catch {
    // Kept in memory for this visit instead.
  }
  listeners.forEach((listener) => listener());
}

function read(): string | null {
  try {
    return localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The invite waiting to be answered, if any. */
export function useKeptInvite(): string | null {
  return useSyncExternalStore(subscribe, read, () => null);
}
