/**
 * The admin-users function (supabase/functions/admin-users), run with a
 * stand-in for Supabase: who may use it, and what each request changes.
 */
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { handle } from "../supabase/functions/admin-users";

const ADMIN = "11111111-1111-4111-8111-111111111111";
const AMY = "22222222-2222-4222-8222-222222222222";
const BEN = "33333333-3333-4333-8333-333333333333";

const user = (id: string, email: string, role?: string) =>
  ({
    id,
    email,
    app_metadata: role ? { role } : {},
    email_confirmed_at: "2026-12-01T00:00:00Z",
    created_at: "2026-12-01T00:00:00Z",
  }) as unknown as User;

/** Records every change asked for, in order. */
function supabase({ users = [user(ADMIN, "boss@x.com", "admin"), user(AMY, "amy@x.com")], removeFails = false } = {}) {
  const calls: string[] = [];
  const accounts = new Map(users.map((u) => [u.id, u]));
  const ok = <T>(data: T) => Promise.resolve({ data, error: null });
  const fail = (message: string, status: number, code?: string) =>
    Promise.resolve({ data: { user: null }, error: { message, status, code } });
  const folders: Record<string, { name: string; id: string | null }[]> = {
    [AMY]: [{ name: "s1", id: null }],
    [`${AMY}/s1`]: [{ name: "p1.jpg", id: "p1" }],
  };

  const client = {
    auth: {
      // In these tests a login token is just the user's id.
      getUser: (token: string) => (accounts.has(token) ? ok({ user: accounts.get(token)! }) : fail("bad token", 403)),
      admin: {
        listUsers: ({ page, perPage }: { page: number; perPage: number }) =>
          ok({ users: [...accounts.values()].slice((page - 1) * perPage, page * perPage) }),
        getUserById: (id: string) => (accounts.has(id) ? ok({ user: accounts.get(id)! }) : fail("User not found", 404)),
        createUser: (attributes: { email: string; password: string; email_confirm: boolean }) => {
          if ([...accounts.values()].some((u) => u.email === attributes.email)) {
            return fail("A user with this email address has already been registered", 422, "email_exists");
          }
          // Everything asked for, so nothing extra can slip through unnoticed.
          calls.push(`create ${JSON.stringify(attributes)}`);
          return ok({ user: user(BEN, attributes.email) });
        },
        updateUserById: (id: string, changes: { email?: string }) => {
          calls.push(`update ${id} ${JSON.stringify(changes)}`);
          const before = accounts.get(id)!;
          return ok({ user: user(id, changes.email ?? before.email!, before.app_metadata.role) });
        },
        deleteUser: (id: string) => {
          calls.push(`delete user ${id}`);
          return ok({ user: null });
        },
      },
    },
    storage: {
      from: () => ({
        list: (path: string) => ok(folders[path] ?? []),
        remove: (paths: string[]) => {
          if (removeFails) return Promise.resolve({ data: null, error: { message: "storage down" } });
          calls.push(`remove ${paths.join(",")}`);
          return ok([]);
        },
      }),
    },
    from(table: string) {
      const steps = [table];
      let selecting = false;
      const query = {
        select: () => ((selecting = true), steps.push("select"), query),
        delete: () => (steps.push("delete"), query),
        update: (values: object) => (steps.push(`update ${Object.keys(values).join()}`), query),
        eq: (column: string, value: string) => (steps.push(`${column}=${value}`), query),
        not: () => query,
        like: (column: string, value: string) => (steps.push(`${column}~${value}`), query),
        then(resolve: (result: unknown) => void) {
          if (!selecting) calls.push(steps.join(" "));
          // A photo someone else added to one of Amy's records.
          resolve({ data: selecting ? [{ photo_url: `${BEN}/s1/added.jpg` }] : null, error: null });
        },
      };
      return query;
    },
  } as unknown as SupabaseClient;

  return { client, calls };
}

async function ask(client: SupabaseClient, body: unknown, token: string | null = ADMIN) {
  const response = await handle(
    new Request("https://project.supabase.co/functions/v1/admin-users", {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify(body),
    }),
    client,
  );
  return { status: response.status, ...(await response.json()) };
}

describe("who may use it", () => {
  it.each([
    ["nobody signed in", null, 401],
    ["a made-up token", "44444444-4444-4444-8444-444444444444", 401],
    ["someone who isn't an admin", AMY, 403],
  ])("refuses %s, and changes nothing", async (_, token, status) => {
    const { client, calls } = supabase();
    for (const body of [{ action: "list" }, { action: "delete", id: ADMIN }, { action: "create", email: "a@b.co", password: "secret1" }]) {
      expect((await ask(client, body, token)).status).toBe(status);
    }
    expect(calls).toEqual([]);
  });

  it("lets the browser call it from the app", async () => {
    const response = await handle(new Request("https://x.co/admin-users", { method: "OPTIONS" }), supabase().client);
    const allowed = response.headers.get("Access-Control-Allow-Headers")!;
    expect(response.ok).toBe(true);
    for (const header of ["authorization", "apikey", "content-type", "x-client-info"]) expect(allowed).toContain(header);
  });
});

describe("listing", () => {
  it("returns every account, however many pages that takes", async () => {
    const many = Array.from({ length: 1001 }, (_, i) =>
      user(`${String(i).padStart(8, "0")}-0000-4000-8000-000000000000`, `u${i}@x.com`),
    );
    const { client } = supabase({ users: [user(ADMIN, "boss@x.com", "admin"), ...many] });
    const { users } = await ask(client, { action: "list" });
    expect(users).toHaveLength(1002);
    expect(users[0]).toEqual({
      id: ADMIN,
      email: "boss@x.com",
      admin: true,
      confirmed: true,
      createdAt: "2026-12-01T00:00:00Z",
      lastSignInAt: null,
    });
  });
});

describe("adding", () => {
  it("makes an account that can sign in at once", async () => {
    const { client, calls } = supabase();
    const reply = await ask(client, { action: "create", email: " Ben@X.com ", password: "secret1" });
    expect(reply).toMatchObject({ status: 200, user: { email: "ben@x.com", admin: false } });
    expect(calls).toEqual(['create {"email":"ben@x.com","password":"secret1","email_confirm":true}']);
  });

  it("never makes the new account an admin, whatever is asked", async () => {
    const { client, calls } = supabase();
    const extras = { admin: true, role: "admin", app_metadata: { role: "admin" } };
    await ask(client, { action: "create", email: "ben@x.com", password: "secret1", ...extras });
    expect(calls).toEqual(['create {"email":"ben@x.com","password":"secret1","email_confirm":true}']);
  });

  it.each([
    [{ email: "nope", password: "secret1" }, 400, /valid email/],
    [{ email: "ben@x.com", password: "short" }, 400, /at least 6/],
    [{ email: "ben@x.com", password: "é".repeat(37) }, 400, /72/],
    [{ email: "amy@x.com", password: "secret1" }, 409, /already exists/],
  ])("explains why %o can't be added", async (details, status, message) => {
    const { client, calls } = supabase();
    const reply = await ask(client, { action: "create", ...details });
    expect(reply.status).toBe(status);
    expect(reply.error).toMatch(message);
    expect(calls).toEqual([]);
  });
});

describe("editing", () => {
  it("changes an email at once, and on the shared cars that show it", async () => {
    const { client, calls } = supabase();
    const reply = await ask(client, { action: "update", id: AMY, email: "amy@new.com" });
    expect(reply.user.email).toBe("amy@new.com");
    expect(calls).toEqual([
      `update ${AMY} {"email":"amy@new.com","email_confirm":true}`,
      `vehicles update updated_at owner_id=${AMY}`,
      `vehicle_members update label user_id=${AMY}`,
    ]);
  });

  it("sets a new password, leaving the rest alone", async () => {
    const { client, calls } = supabase();
    await ask(client, { action: "update", id: AMY, email: "AMY@x.com", password: "better-one" });
    expect(calls).toEqual([`update ${AMY} {"password":"better-one","email_confirm":true}`]);
  });

  it.each([
    ["making someone an admin", { id: AMY, admin: true }],
    ["slipping it in with another change", { id: AMY, email: "amy@new.com", admin: true }],
    ["giving up your own rights", { id: ADMIN.toUpperCase(), admin: false }],
  ])("refuses %s, and changes nothing", async (_, changes) => {
    const { client, calls } = supabase();
    const reply = await ask(client, { action: "update", ...changes });
    expect(reply).toMatchObject({ status: 400, error: "Admin rights can't be changed here." });
    expect(calls).toEqual([]);
  });

  it("ignores a role sent any other way", async () => {
    const { client, calls } = supabase();
    await ask(client, { action: "update", id: AMY, role: "admin", app_metadata: { role: "admin" } });
    expect(calls).toEqual([]);
  });

  it("does nothing when nothing changed", async () => {
    const { client, calls } = supabase();
    expect((await ask(client, { action: "update", id: AMY, email: "amy@x.com", password: "" })).status).toBe(200);
    expect(calls).toEqual([]);
  });
});

describe("deleting", () => {
  it("removes their photos first, then the account", async () => {
    const { client, calls } = supabase();
    expect((await ask(client, { action: "delete", id: AMY })).status).toBe(200);
    expect(calls).toEqual([
      `remove ${AMY}/s1/p1.jpg,${BEN}/s1/added.jpg`,
      `parking_photos delete photo_url~${AMY}/%`,
      `delete user ${AMY}`,
    ]);
  });

  it.each([ADMIN, ADMIN.toUpperCase()])("never deletes your own account (%s)", async (id) => {
    const { client, calls } = supabase();
    const reply = await ask(client, { action: "delete", id });
    expect(reply).toMatchObject({ status: 400, error: "You can't delete your own account." });
    expect(calls).toEqual([]);
  });

  it.each(["", "..", `${AMY}/..`, undefined])("refuses %o rather than touching any folder", async (id) => {
    const { client, calls } = supabase();
    expect((await ask(client, { action: "delete", id })).status).toBe(400);
    expect(calls).toEqual([]);
  });

  it("says so if they're already gone", async () => {
    const { client, calls } = supabase();
    expect(await ask(client, { action: "delete", id: BEN })).toMatchObject({ status: 404, error: "User not found" });
    expect(calls).toEqual([]);
  });

  it("keeps the account if the photos can't be removed", async () => {
    const { client, calls } = supabase({ removeFails: true });
    const reply = await ask(client, { action: "delete", id: AMY });
    expect(reply.status).toBe(502);
    expect(reply.error).toMatch(/account was kept/);
    expect(calls).toEqual([]);
  });
});
