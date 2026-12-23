/**
 * ParkFinder admin: list, add, edit and delete accounts.
 *
 * Runs on Supabase as an Edge Function, where the secret key is available, so
 * the app never holds it. Every request must come from a signed-in admin: an
 * account whose app_metadata.role is "admin", checked against the server's
 * current record rather than what the login token says. Nothing here gives or
 * takes away that role: the project's owner sets it in Supabase's SQL Editor.
 *
 * Deploy with the platform's own token check left on, its default:
 *   supabase functions deploy admin-users
 */
import { createClient, type AdminUserAttributes, type SupabaseClient, type User } from "npm:@supabase/supabase-js@2";
// Every header the app's Supabase library sends, so the browser lets it call this.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

/** One account, as the dashboard shows it. */
export interface AdminUser {
  id: string;
  email: string;
  admin: boolean;
  /** False until someone who signed up has opened the confirmation email. */
  confirmed: boolean;
  createdAt: string;
  lastSignInAt: string | null;
}

const PHOTO_BUCKET = "parking-photos";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** A request we say no to, with a message the person can act on. */
class Refused extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: corsHeaders });
const isAdmin = (user: User) => user.app_metadata?.role === "admin";

const toAdminUser = (user: User): AdminUser => ({
  id: user.id,
  email: user.email ?? "",
  admin: isAdmin(user),
  confirmed: Boolean(user.email_confirmed_at),
  createdAt: user.created_at,
  lastSignInAt: user.last_sign_in_at ?? null,
});

type Result = { data: unknown; error: { message: string; status?: number; code?: string } | null };

/** The data from a Supabase call, or the reason it failed. */
function check<R extends Result>({ data, error }: R) {
  if (!error) return data as Extract<R, { error: null }>["data"];
  if (error.code === "email_exists" || /already been registered/i.test(error.message)) {
    throw new Refused("An account with this email already exists.", 409);
  }
  if (error.status && error.status >= 400 && error.status < 500) throw new Refused(error.message, error.status);
  throw error;
}

function userId(value: unknown): string {
  const id = typeof value === "string" ? value.toLowerCase() : "";
  // Checked strictly: the id is also the name of the photo folder to delete.
  if (!UUID.test(id)) throw new Refused("That isn't a user.");
  return id;
}

function emailAddress(value: unknown): string {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Refused("Enter a valid email address.");
  }
  return email;
}

function newPassword(value: unknown): string {
  if (typeof value !== "string" || value.length < 6) throw new Refused("The password needs at least 6 characters.");
  if (new TextEncoder().encode(value).length > 72) throw new Refused("The password can be 72 characters at most.");
  return value;
}

/** The caller's user id, if they're a signed-in admin. */
async function requireAdmin(request: Request, admin: SupabaseClient): Promise<string> {
  const token = request.headers.get("Authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) throw new Refused("Please sign in.", 401);
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) throw new Refused("Please sign in again.", 401);
  if (!isAdmin(data.user)) throw new Refused("Only admins can manage users.", 403);
  return data.user.id;
}

async function listUsers(admin: SupabaseClient) {
  const users: User[] = [];
  for (let page = 1; ; page++) {
    const data = check(await admin.auth.admin.listUsers({ page, perPage: 1000 }));
    users.push(...data.users);
    if (data.users.length < 1000) return { users: users.map(toAdminUser) };
  }
}

/** The account is ready to use at once: no confirmation email. */
async function createAccount(admin: SupabaseClient, body: Record<string, unknown>) {
  const email = emailAddress(body.email);
  const password = newPassword(body.password);
  const { user } = check(await admin.auth.admin.createUser({ email, password, email_confirm: true }));
  return { user: toAdminUser(user) };
}

async function updateAccount(admin: SupabaseClient, body: Record<string, unknown>) {
  const id = userId(body.id);
  // Refused out loud, so an older copy of the app doesn't report a change that wasn't made.
  if (body.admin !== undefined) throw new Refused("Admin rights can't be changed here.");
  const { user } = check(await admin.auth.admin.getUserById(id));
  const changes: AdminUserAttributes = {};
  if (body.email !== undefined) {
    const email = emailAddress(body.email);
    if (email !== user.email?.toLowerCase()) changes.email = email;
  }
  if (body.password) changes.password = newPassword(body.password);
  // What the admin sets should work straight away.
  if (changes.email || changes.password) changes.email_confirm = true;
  if (!Object.keys(changes).length) return { user: toAdminUser(user) };

  const { user: updated } = check(await admin.auth.admin.updateUserById(id, changes));
  if (changes.email) {
    // Shared cars show people by email, copied when the car was saved or joined.
    check(await admin.from("vehicles").update({ updated_at: new Date().toISOString() }).eq("owner_id", id));
    check(await admin.from("vehicle_members").update({ label: updated.email }).eq("user_id", id));
  }
  return { user: toAdminUser(updated) };
}

/** Every file under a folder, however deep. Folders come back without an id. */
async function filesUnder(admin: SupabaseClient, folder: string): Promise<string[]> {
  const files: string[] = [];
  for (let offset = 0; ; offset += 100) {
    const page = check(await admin.storage.from(PHOTO_BUCKET).list(folder, { limit: 100, offset })) ?? [];
    for (const entry of page) {
      const path = `${folder}/${entry.name}`;
      files.push(...(entry.id ? [path] : await filesUnder(admin, path)));
    }
    if (page.length < 100) return files;
  }
}

/** Photo files that go with an account: all they uploaded, and any others added to their records. */
async function removePhotos(admin: SupabaseClient, id: string) {
  // Uploads are always under the uploader's own folder.
  const files = await filesUnder(admin, id);
  const others = check(
    await admin
      .from("parking_photos")
      .select("photo_url, parking_sessions!inner(user_id)")
      .eq("parking_sessions.user_id", id)
      .not("photo_url", "like", `${id}/%`),
  );
  files.push(...(others ?? []).map((row) => (row as { photo_url: string }).photo_url));
  for (let i = 0; i < files.length; i += 100) {
    const { error } = await admin.storage.from(PHOTO_BUCKET).remove(files.slice(i, i + 100));
    if (error) throw new Refused("Couldn't remove their photos, so the account was kept. Please try again.", 502);
  }
  // Entries for photos they added to other people's records. Their own go with the account.
  check(await admin.from("parking_photos").delete().like("photo_url", `${id}/%`));
}

async function deleteAccount(admin: SupabaseClient, body: Record<string, unknown>, me: string) {
  const id = userId(body.id);
  if (id === me) throw new Refused("You can't delete your own account.");
  check(await admin.auth.admin.getUserById(id)); // fails for someone already gone
  await removePhotos(admin, id);
  // Their records, vehicles and memberships are deleted along with them.
  check(await admin.auth.admin.deleteUser(id));
  return {};
}

export async function handle(request: Request, admin: SupabaseClient): Promise<Response> {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    if (request.method !== "POST") throw new Refused("Use POST.", 405);
    const me = await requireAdmin(request, admin);
    const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    switch (body.action) {
      case "list":
        return reply(await listUsers(admin));
      case "create":
        return reply(await createAccount(admin, body));
      case "update":
        return reply(await updateAccount(admin, body));
      case "delete":
        return reply(await deleteAccount(admin, body, me));
      default:
        throw new Refused("Unknown request.");
    }
  } catch (error) {
    if (error instanceof Refused) return reply({ error: error.message }, error.status);
    console.error(error);
    return reply({ error: "The server had a problem. Please try again." }, 500);
  }
}

// Only on Supabase: the tests call `handle` with a stand-in client.
interface DenoRuntime {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Promise<Response>): void;
}
const deno = (globalThis as { Deno?: DenoRuntime }).Deno;
if (deno) {
  const key =
    deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
    (JSON.parse(deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}") as { default?: string }).default;
  const admin = createClient(deno.env.get("SUPABASE_URL")!, key!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  deno.serve((request) => handle(request, admin));
}
