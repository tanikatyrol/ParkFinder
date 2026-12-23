/**
 * The admin dashboard's requests, answered by the admin-users function on
 * Supabase (supabase/functions/admin-users). It checks that whoever is asking
 * is an admin, and it alone holds the secret key.
 */
import type { AdminUser } from "../../supabase/functions/admin-users";
import { getSupabase } from "./supabase/client";

export type { AdminUser };

async function send<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await getSupabase().functions.invoke("admin-users", { body });
  if (!error) return data as T;
  // By name, not `instanceof`: builds without accounts leave the library out.
  if (error.name === "FunctionsFetchError") {
    throw new Error("Couldn't reach the server. Check your internet connection and try again.");
  }
  const response = (error as { context?: Response }).context;
  const reason = await response?.json().then(
    (answer: { error?: string }) => answer.error,
    () => undefined,
  );
  if (reason) throw new Error(reason);
  throw new Error(
    response?.status === 404
      ? "The admin service isn't set up yet. See the README."
      : "The server had a problem. Please try again in a moment.",
  );
}

export const listUsers = async () => (await send<{ users: AdminUser[] }>({ action: "list" })).users;

export const createUser = async (email: string, password: string) =>
  (await send<{ user: AdminUser }>({ action: "create", email, password })).user;

/** Only what's given is changed. */
export const updateUser = async (id: string, changes: { email?: string; password?: string; admin?: boolean }) =>
  (await send<{ user: AdminUser }>({ action: "update", id, ...changes })).user;

export const deleteUser = async (id: string) => {
  await send({ action: "delete", id });
};

/**
 * Keeps this device signed in after you edit your own account: a new password
 * signs every device out, and a new email needs a fresh login to show.
 */
export async function renewOwnLogin(email: string, password?: string): Promise<boolean> {
  const { auth } = getSupabase();
  const { error } = password ? await auth.signInWithPassword({ email, password }) : await auth.refreshSession();
  return !error;
}
