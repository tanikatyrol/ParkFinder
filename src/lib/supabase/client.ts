import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config } from "../config";

export const AUTH_STORAGE_KEY = "parkfinder-auth";

let client: SupabaseClient | null = null;

/**
 * Browser client. The publishable key is safe to expose: Row Level Security in
 * the database decides what each signed-in user can see.
 */
export function getSupabase(): SupabaseClient {
  if (config.mode !== "cloud") throw new Error("Supabase is not configured.");
  client ??= createClient(config.supabaseUrl, config.supabaseKey, {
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
 * The user in a saved login. Lets the app show this device's records at once,
 * without waiting for Supabase to refresh an expired token (slow with no signal).
 */
export function parseStoredUser(raw: string | null): { id: string; email: string | null } | null {
  try {
    const user = raw ? (JSON.parse(raw) as { user?: { id?: string; email?: string } }).user : undefined;
    return user?.id ? { id: user.id, email: user.email ?? null } : null;
  } catch {
    return null;
  }
}
