/**
 * Runs the real migrations on an in-process Postgres (PGlite) and checks that
 * one user can never reach another user's data. Requests are simulated the
 * same way Supabase runs them: switch role, set the JWT claims.
 */
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const stubs = read("./supabase-stubs.sql");
const migrations = [
  "20261222000000_parkfinder.sql",
  "20261222060000_delete_account.sql",
  "20261223000000_vehicles.sql",
  "20261223120000_admin.sql",
].map((file) => read(`../supabase/migrations/${file}`));

const ALICE = "11111111-1111-4111-8111-111111111111";
const BOB = "22222222-2222-4222-8222-222222222222";

// New projects grant nothing by default; older ones granted everything.
describe.each([
  ["new project (no default grants)", ""],
  [
    "older project (broad default grants)",
    `alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
     alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`,
  ],
])("database security — %s", (_name, defaults) => {
  let db: PGlite;
  let aliceSession: string;

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(stubs);
    await db.exec(defaults);
    for (const migration of [...migrations, ...migrations]) await db.exec(migration); // safe to run twice
    await db.query("insert into auth.users (id, email) values ($1, 'a@x.my'), ($2, 'b@x.my')", [ALICE, BOB]);
  });

  afterAll(() => db.close());

  async function as<T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []) {
    return db.transaction(async (tx) => {
      await tx.exec(`set local role ${user ? "authenticated" : "anon"}`);
      await tx.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify(user ? { sub: user, role: "authenticated" } : { role: "anon" }),
      ]);
      return tx.query<T>(sql, params);
    });
  }

  it("lets a user create and read their own session", async () => {
    const created = await as<{ id: string; user_id: string }>(
      ALICE,
      "insert into parking_sessions (parking_location, floor, parking_bay) values ('Pavilion', 'B2', '128') returning id, user_id",
    );
    aliceSession = created.rows[0].id;
    expect(created.rows[0].user_id).toBe(ALICE);
    expect((await as(ALICE, "select * from parking_sessions")).rows).toHaveLength(1);
  });

  it("hides it from other users and anonymous visitors", async () => {
    expect((await as(BOB, "select * from parking_sessions")).rows).toHaveLength(0);
    await expect(as(null, "select * from parking_sessions")).rejects.toThrow(/permission denied/);
  });

  it("blocks other users from changing or deleting it", async () => {
    expect((await as(BOB, "update parking_sessions set floor = 'B9'")).affectedRows).toBe(0);
    expect((await as(BOB, "delete from parking_sessions")).affectedRows).toBe(0);
    const { rows } = await as<{ floor: string }>(ALICE, "select floor from parking_sessions");
    expect(rows[0].floor).toBe("B2");
  });

  it("blocks creating or moving sessions into another account", async () => {
    await expect(
      as(BOB, "insert into parking_sessions (user_id, floor) values ($1, 'B1')", [ALICE]),
    ).rejects.toThrow(/row-level security/);
    await expect(
      as(ALICE, "update parking_sessions set user_id = $1 where id = $2", [BOB, aliceSession]),
    ).rejects.toThrow(/another account/);
  });

  it("supports the app's upsert and bumps updated_at", async () => {
    const before = await as<{ updated_at: Date }>(ALICE, "select updated_at from parking_sessions");
    await as(
      ALICE,
      `insert into parking_sessions (id, user_id, floor) values ($1, $2, 'B3')
       on conflict (id) do update set floor = excluded.floor`,
      [aliceSession, ALICE],
    );
    const after = await as<{ updated_at: Date; floor: string }>(ALICE, "select updated_at, floor from parking_sessions");
    expect(after.rows[0].floor).toBe("B3");
    expect(after.rows[0].updated_at.getTime()).toBeGreaterThanOrEqual(before.rows[0].updated_at.getTime());
  });

  it("only lets owners attach photos, stored in their own folder", async () => {
    const insert = "insert into parking_photos (parking_session_id, photo_url) values ($1, $2)";
    await as(ALICE, insert, [aliceSession, `${ALICE}/${aliceSession}/1.jpg`]);
    await expect(as(BOB, insert, [aliceSession, `${BOB}/${aliceSession}/2.jpg`])).rejects.toThrow(
      /row-level security/,
    );
    await expect(as(ALICE, insert, [aliceSession, `${BOB}/${aliceSession}/3.jpg`])).rejects.toThrow(
      /row-level security/,
    );
    expect((await as(ALICE, "select * from parking_photos")).rows).toHaveLength(1);
    expect((await as(BOB, "select * from parking_photos")).rows).toHaveLength(0);
    expect((await as(BOB, "delete from parking_photos")).affectedRows).toBe(0);
    await expect(as(null, "select * from parking_photos")).rejects.toThrow(/permission denied/);
  });

  it("keeps the photo bucket private with per-user folders", async () => {
    const { rows } = await db.query<{ public: boolean; file_size_limit: number }>(
      "select public, file_size_limit from storage.buckets where id = 'parking-photos'",
    );
    expect(rows[0]).toMatchObject({ public: false, file_size_limit: 5242880 });

    const upload = "insert into storage.objects (bucket_id, name) values ('parking-photos', $1)";
    await as(ALICE, upload, [`${ALICE}/${aliceSession}/1.jpg`]);
    await expect(as(BOB, upload, [`${ALICE}/${aliceSession}/evil.jpg`])).rejects.toThrow(/row-level security/);
    expect((await as(ALICE, "select * from storage.objects")).rows).toHaveLength(1);
    expect((await as(BOB, "select * from storage.objects")).rows).toHaveLength(0);
    expect((await as(BOB, "delete from storage.objects")).affectedRows).toBe(0);
    expect((await as(null, "select * from storage.objects")).rows).toHaveLength(0);
    expect((await as(ALICE, "delete from storage.objects")).affectedRows).toBe(1);
  });

  it("caps how much one account can upload", async () => {
    const upload = "insert into storage.objects (bucket_id, name) values ('parking-photos', $1)";
    await db.query(
      "insert into storage.objects (bucket_id, name) select 'parking-photos', $1 || '/s/' || n || '.jpg' from generate_series(1, 999) n",
      [ALICE],
    );
    await as(ALICE, upload, [`${ALICE}/s/last.jpg`]);
    await expect(as(ALICE, upload, [`${ALICE}/s/one-too-many.jpg`])).rejects.toThrow(/row-level security/);
    await as(BOB, upload, [`${BOB}/s/fine.jpg`]); // someone else's allowance
    await db.exec("delete from storage.objects");

    // Fill the account directly; the trigger would count on every one of these rows.
    await db.exec("alter table parking_sessions disable trigger parking_sessions_limit");
    const { rows } = await db.query<{ id: string }>(
      "insert into parking_sessions (user_id, floor) select $1, 'cap' from generate_series(1, 10000) returning id",
      [BOB],
    );
    await db.exec("alter table parking_sessions enable trigger parking_sessions_limit");
    await expect(as(BOB, "insert into parking_sessions (floor) values ('B1')")).rejects.toThrow(/limit of 10,000/);
    // A retried upload of an existing record still works.
    await as(BOB, "insert into parking_sessions (id, floor) values ($1, 'B2') on conflict (id) do update set floor = 'B2'", [
      rows[0].id,
    ]);
    await db.exec("delete from parking_sessions where user_id = '" + BOB + "'");
  });

  it("keeps photos private even if someone adds a broad storage policy", async () => {
    await db.exec(`
      create policy "tutorial: anyone signed in" on storage.objects
        for all to anon, authenticated using (true) with check (true);
      insert into storage.buckets (id, name) values ('other', 'other') on conflict do nothing;
      insert into storage.objects (bucket_id, name) values ('other', 'shared.txt');
      insert into storage.objects (bucket_id, name) values ('parking-photos', '${ALICE}/s/keep.jpg');
    `);
    const mine = "select * from storage.objects where bucket_id = 'parking-photos'";
    expect((await as(BOB, mine)).rows).toHaveLength(0);
    expect((await as(null, mine)).rows).toHaveLength(0);
    expect((await as(BOB, "delete from storage.objects where bucket_id = 'parking-photos'")).affectedRows).toBe(0);
    await expect(
      as(BOB, "insert into storage.objects (bucket_id, name) values ('parking-photos', $1)", [`${ALICE}/s/evil.jpg`]),
    ).rejects.toThrow(/row-level security/);
    expect((await as(ALICE, mine)).rows).toHaveLength(1);
    // The broad policy still works for unrelated buckets.
    expect((await as(BOB, "select * from storage.objects where bucket_id = 'other'")).rows).toHaveLength(1);
    await db.exec(`drop policy "tutorial: anyone signed in" on storage.objects;
      delete from storage.objects;`);
  });

  it("removes photo rows when a session is deleted", async () => {
    expect((await as(ALICE, "delete from parking_sessions where id = $1", [aliceSession])).affectedRows).toBe(1);
    expect((await db.query("select * from parking_photos")).rows).toHaveLength(0);
  });

  it("validates coordinates", async () => {
    await expect(
      as(ALICE, "insert into parking_sessions (latitude, longitude) values (200, 0)"),
    ).rejects.toThrow(/check constraint/);
    await expect(as(ALICE, "insert into parking_sessions (latitude) values (3.1)")).rejects.toThrow(
      /check constraint/,
    );
  });

  it("deletes an account only for its owner, and only once its photo files are gone", async () => {
    const remove = "select public.delete_my_account()";
    const count = async (table: string) => (await db.query<{ n: number }>(`select count(*)::int as n from ${table}`)).rows[0].n;
    for (const user of [ALICE, BOB]) await as(user, "insert into parking_sessions (floor) values ('B1')");
    await db.query("insert into storage.objects (bucket_id, name) values ('parking-photos', $1)", [`${ALICE}/s/1.jpg`]);
    await db.query("insert into storage.objects (bucket_id, name) values ('parking-photos', $1)", [`${BOB}/s/2.jpg`]);

    await expect(as(null, remove)).rejects.toThrow(/permission denied/);
    await expect(as(ALICE, remove)).rejects.toThrow(/photos could not be removed/);
    expect(await count("auth.users")).toBe(2);

    await as(ALICE, "delete from storage.objects");
    await as(ALICE, remove); // Bob's photo doesn't stand in the way
    expect((await db.query("select id from auth.users")).rows).toEqual([{ id: BOB }]);
    expect((await db.query("select distinct user_id from parking_sessions")).rows).toEqual([{ user_id: BOB }]);
    expect(await count("storage.objects")).toBe(1);
  });

  it("never lets an admin account delete itself", async () => {
    const CAROL = "33333333-3333-4333-8333-333333333333";
    await db.query("insert into auth.users (id, email, raw_app_meta_data) values ($1, 'c@x.my', $2)", [
      CAROL,
      { provider: "email", role: "admin" },
    ]);
    await expect(as(CAROL, "select public.delete_my_account()")).rejects.toThrow(/Admin accounts can't be deleted/);
    expect((await db.query("select id from auth.users where id = $1", [CAROL])).rows).toHaveLength(1);
  });
});
