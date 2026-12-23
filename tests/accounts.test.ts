import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { authErrorMessage } from "@/lib/auth-errors";
import { SupabaseRemote } from "@/lib/data/supabase-remote";
import { steadyFetch } from "@/lib/supabase/client";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const answer = (status: number) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify({ message: "nope" }), { status })),
  );

/** Opens the app with an expired saved login while the server answers `status`. */
async function savedLoginAfter(status: number, fetcher?: typeof fetch) {
  vi.useFakeTimers();
  answer(status);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  const saved = new Map([
    [
      "login",
      JSON.stringify({ access_token: "a.b.c", refresh_token: "r", expires_at: 1, user: { id: "u1" } }),
    ],
  ]);
  const client = createClient("http://localhost:9", "sb_publishable_test", {
    global: fetcher ? { fetch: fetcher } : {},
    auth: {
      storageKey: "login",
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storage: {
        getItem: (key) => saved.get(key) ?? null,
        setItem: (key, value) => void saved.set(key, value),
        removeItem: (key) => void saved.delete(key),
      },
    },
  });
  const loading = client.auth.getSession();
  await vi.advanceTimersByTimeAsync(60_000); // the library retries for a while
  await loading;
  return saved.get("login");
}

describe("a saved login and an unhappy server", () => {
  it("is why this matters: left alone, the library signs you out of a paused project", async () => {
    expect(await savedLoginAfter(540)).toBeUndefined();
  });

  it.each([540, 402, 429, 503])("is kept when the server answers %i", async (status) => {
    expect(await savedLoginAfter(status, steadyFetch)).toBeDefined();
  });

  it("is still dropped when the server says it is no good", async () => {
    expect(await savedLoginAfter(400, steadyFetch)).toBeUndefined();
  });

  it("leaves a sign-in rate limit for the screen to explain", async () => {
    answer(429);
    expect((await steadyFetch("https://x.supabase.co/auth/v1/token?grant_type=password")).status).toBe(429);
  });

  it("explains a paused project without blaming the connection", () => {
    const paused = { name: "AuthRetryableFetchError", message: "Failed to fetch (service unavailable)" };
    expect(authErrorMessage(paused)).toMatch(/Accounts are unavailable/);
    expect(authErrorMessage({ message: "Failed to fetch" })).toMatch(/internet connection/);
  });

  it.each([
    [500, JSON.stringify({ msg: "Error sending recovery email" }), /couldn't send the email/],
    [504, "upstream request timeout", /server had a problem/],
  ])("doesn't blame the connection for a %i", async (status, body, expected) => {
    // Through the real library, which types both of these like a network failure.
    vi.stubGlobal("fetch", vi.fn(async () => new Response(body, { status })));
    const client = createClient("http://localhost:9", "sb_publishable_test", { auth: { persistSession: false } });
    const { error } = await client.auth.resetPasswordForEmail("someone@example.com");
    expect(error?.name).toBe("AuthRetryableFetchError");
    expect(authErrorMessage(error!)).toMatch(expected);
  });
});

describe("deleting an account", () => {
  function fake(removeError: { name: string; message: string } | null = null, role?: string) {
    const calls: string[] = [];
    const folders: Record<string, { name: string; id: string | null }[]> = {
      u1: [{ name: "s1", id: null }],
      "u1/s1": Array.from({ length: 150 }, (_, i) => ({ name: `${i}.jpg`, id: `${i}` })),
    };
    const bucket = {
      list: async (path: string, { offset }: { offset: number }) => ({
        data: (folders[path] ?? []).slice(offset, offset + 100),
        error: null,
      }),
      remove: async (paths: string[]) => {
        calls.push(`remove ${paths.length} from ${paths[0]}`);
        return { error: removeError };
      },
    };
    // A photo a family member added to one of your records, in their folder.
    const familys = { data: [{ photo_url: "u2/s1/family.jpg" }], error: null, status: 200 };
    const query = { select: () => query, eq: () => query, not: async () => familys };
    const client = {
      auth: { getUser: async () => ({ data: { user: { app_metadata: { role } } }, error: null }) },
      from: () => query,
      storage: { from: () => bucket },
      rpc: async (name: string) => {
        calls.push(name);
        return { error: null, status: 204 };
      },
    } as unknown as SupabaseClient;
    return { calls, remote: new SupabaseRemote(client, "u1") };
  }

  it("removes every photo file before the account", async () => {
    const { calls, remote } = fake();
    await remote.deleteAccount();
    expect(calls).toEqual(["remove 100 from u2/s1/family.jpg", "remove 51 from u1/s1/99.jpg", "delete_my_account"]);
  });

  it("keeps the account if the photos can't be removed", async () => {
    const { calls, remote } = fake({ name: "StorageUnknownError", message: "Failed to fetch" });
    await expect(remote.deleteAccount()).rejects.toMatchObject({ network: true });
    expect(calls).not.toContain("delete_my_account");
  });

  it("removes nothing from an admin account, which can't be deleted", async () => {
    const { calls, remote } = fake(null, "admin");
    await expect(remote.deleteAccount()).rejects.toThrow("Admin accounts can't be deleted.");
    expect(calls).toEqual([]);
  });
});
