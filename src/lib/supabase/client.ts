import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config } from "../config";

export const AUTH_STORAGE_KEY = "parkfinder-auth";

let client: SupabaseClient | null = null;

/**
 * Supabase pauses unused free projects (status 540), restricts ones over their
 * allowance (402) and rate-limits (429). None of these says anything about the
 * saved login, but when refreshing it the library would sign the person out,
 * which would hide where they parked. Treat them like having no signal.
 */
export const steadyFetch: typeof fetch = async (input, init) => {
  const response = await fetch(input, init);
  const url = String(input instanceof Request ? input.url : input);
  const busy = response.status === 429 && url.includes("grant_type=refresh_token");
  if (busy || response.status === 540 || response.status === 402) {
    throw new TypeError("Failed to fetch (service unavailable)");
  }
  return response;
};

/**
 * Browser client. The publishable key is safe to expose: Row Level Security in
 * the database decides what each signed-in user can see.
 */
export function getSupabase(): SupabaseClient {
  if (config.mode !== "cloud") throw new Error("Supabase is not configured.");
  client ??= createClient(config.supabaseUrl, config.supabaseKey, {
    global: { fetch: steadyFetch },
    auth: {
      storageKey: AUTH_STORAGE_KEY,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      // Implicit flow lets email links work even when the phone opens them in a
      // different browser (common with mail apps).
      flowType: "implicit",
    },
  });
  return client;
}

/** The saved login as stored by Supabase (a string, so React can compare it). */
export const storedLogin = () => localStorage.getItem(AUTH_STORAGE_KEY);

/**
 * Where Google and confirmation emails should send people back to. The final
 * slash matters: Supabase's allowed address `https://app/**` doesn't match
 * `https://app`, and it then falls back to the Site URL (the live app).
 */
export const homeAddress = () => `${window.location.origin}/`;

/**
 * The user in a saved login. Lets the app show this device's records at once,
 * without waiting for Supabase to refresh an expired token (slow with no signal).
 */
export function parseStoredUser(raw: string | null) {
  try {
    const user = raw
      ? (JSON.parse(raw) as { user?: { id?: string; email?: string; app_metadata?: { role?: string } } }).user
      : undefined;
    return user?.id ? { id: user.id, email: user.email ?? null, app_metadata: { role: user.app_metadata?.role } } : null;
  } catch {
    return null;
  }
}
