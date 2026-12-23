/**
 * Sharing a vehicle: the real migrations on an in-process Postgres, checking
 * what family members can do and, more importantly, what they and everyone
 * else can't.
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

const MUM = "11111111-1111-4111-8111-111111111111";
const DAD = "22222222-2222-4222-8222-222222222222";
const STRANGER = "33333333-3333-4333-8333-333333333333";

describe.each([
  ["new project (no default grants)", ""],
  [
    "older project (broad default grants)",
    `alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
     alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`,
  ],
])("sharing a vehicle — %s", (_name, defaults) => {
  let db: PGlite;
  let car: string; // Mum's, shared with Dad
  let spot: string; // Mum's record on it
  let privateSpot: string; // Mum's record that isn't on a vehicle
  let photo: string; // file of Mum's photo on the shared record
  let privatePhoto: string;

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(stubs);
    await db.exec(defaults);
    for (const migration of [...migrations, ...migrations]) await db.exec(migration); // safe to run twice
    await db.query("insert into auth.users (id, email) values ($1, 'mum@x.my'), ($2, 'dad@x.my'), ($3, 'eve@x.my')", [
      MUM,
      DAD,
      STRANGER,
    ]);
    car = await insert(MUM, "insert into vehicles (name, plate) values ('Family car', 'VAB 1234') returning id");
    spot = await insert(MUM, "insert into parking_sessions (vehicle_id, floor) values ($1, 'B2') returning id", [car]);
    privateSpot = await insert(MUM, "insert into parking_sessions (floor) values ('L3') returning id");
    photo = await addPhoto(MUM, spot);
    privatePhoto = await addPhoto(MUM, privateSpot);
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

  const insert = async (user: string, sql: string, params: unknown[] = []) =>
    (await as<{ id: string }>(user, sql, params)).rows[0].id;

  const rows = async (user: string | null, sql: string, params: unknown[] = []) => (await as(user, sql, params)).rows;
  const changed = async (user: string, sql: string, params: unknown[] = []) => (await as(user, sql, params)).affectedRows;
  /** Bypasses the rules: what is really stored. */
  const stored = async <T>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;

  /** Uploads a file into the user's folder and lists it on the record, as the app does. */
  let photos = 0;
  async function addPhoto(user: string, record: string) {
    const path = `${user}/${record}/${++photos}.jpg`;
    await as(user, "insert into storage.objects (bucket_id, name) values ('parking-photos', $1)", [path]);
    await as(user, "insert into parking_photos (parking_session_id, photo_url) values ($1, $2)", [record, path]);
    return path;
  }
  const files = async (user: string | null) =>
    (await rows(user, "select name from storage.objects order by name")).map((r) => r.name);

  const invite = async (vehicle = car) =>
    (await as<{ token: string }>(MUM, "select public.create_vehicle_invite($1) as token", [vehicle])).rows[0].token;
  const join = (user: string | null, token: string) => as(user, "select public.join_vehicle($1)", [token]);

  it("shows nothing to anyone who hasn't joined", async () => {
    for (const user of [DAD, STRANGER]) {
      expect(await rows(user, "select * from vehicles")).toHaveLength(0);
      expect(await rows(user, "select * from parking_sessions")).toHaveLength(0);
      expect(await rows(user, "select * from parking_photos")).toHaveLength(0);
      expect(await files(user)).toHaveLength(0);
    }
  });

  it("only lets the owner make invites, and only signed-in people use them", async () => {
    await expect(as(DAD, "select public.create_vehicle_invite($1)", [car])).rejects.toThrow(/Only the person who added/);
    const token = await invite();
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    // The token itself is never stored.
    expect(await stored("select * from vehicle_invites where token_hash = $1", [token])).toHaveLength(0);
    await expect(join(null, token)).rejects.toThrow(/permission denied/);
    await expect(as(null, "select * from public.vehicle_invite_info($1)", [token])).rejects.toThrow(/permission denied/);
    await expect(as(null, "select * from vehicle_invites")).rejects.toThrow(/permission denied/);
    await expect(join(STRANGER, "0".repeat(64))).rejects.toThrow(/expired or been turned off/);
    expect(await rows(STRANGER, "select * from public.vehicle_invite_info('nope')")).toHaveLength(0);
  });

  it("lets someone look at an invite, then join", async () => {
    const token = await invite();
    expect(await rows(DAD, "select * from public.vehicle_invite_info($1)", [token])).toEqual([
      { vehicle_id: car, name: "Family car", plate: "VAB 1234", owner_label: "mum@x.my", joined: false },
    ]);
    await join(DAD, token);
    await join(DAD, token); // tapping the link twice is fine
    await join(MUM, token); // as is opening your own
    expect(await stored("select user_id, label from vehicle_members")).toEqual([{ user_id: DAD, label: "dad@x.my" }]);
    expect(await rows(DAD, "select name from vehicles")).toEqual([{ name: "Family car" }]);
    expect(await rows(DAD, "select id from parking_sessions")).toEqual([{ id: spot }]);
    expect(await rows(DAD, "select photo_url from parking_photos")).toEqual([{ photo_url: photo }]);
    expect(await files(DAD)).toEqual([photo]);
  });

  it("keeps the owner's other records and photos private from members", async () => {
    expect(await rows(DAD, "select * from parking_sessions where id = $1", [privateSpot])).toHaveLength(0);
    expect(await files(DAD)).not.toContain(privatePhoto);
  });

  let dadSpot: string;
  let dadPhoto: string;

  it("lets a member save a spot, mark one found, and add photos", async () => {
    expect(await changed(DAD, "update parking_sessions set ended_at = now() where id = $1", [spot])).toBe(1);
    dadSpot = await insert(DAD, "insert into parking_sessions (vehicle_id, floor) values ($1, 'B4') returning id", [car]);
    dadPhoto = await addPhoto(DAD, dadSpot);
    await addPhoto(DAD, spot); // a second angle on Mum's record
    expect(await rows(MUM, "select floor from parking_sessions where vehicle_id = $1 order by floor", [car])).toEqual([
      { floor: "B2" },
      { floor: "B4" },
    ]);
    expect(await files(MUM)).toContain(dadPhoto);
  });

  it("stops a member taking, moving or deleting someone else's record", async () => {
    await expect(as(DAD, "update parking_sessions set user_id = $1 where id = $2", [DAD, spot])).rejects.toThrow(
      /another account/,
    );
    const own = await insert(DAD, "insert into vehicles (name) values ('Dad''s bike') returning id");
    for (const target of [own, null]) {
      await expect(as(DAD, "update parking_sessions set vehicle_id = $1 where id = $2", [target, spot])).rejects.toThrow(
        /Only the person who saved/,
      );
    }
    expect(await changed(DAD, "delete from parking_sessions where id = $1", [spot])).toBe(0);
    expect(await changed(DAD, "delete from parking_photos where photo_url = $1", [photo])).toBe(0);
    expect(await changed(DAD, "delete from storage.objects where name = $1", [photo])).toBe(0);
    expect(await files(MUM)).toContain(photo);
    await as(DAD, "delete from vehicles where id = $1", [own]);
  });

  it("stops a member posing as the owner", async () => {
    await expect(
      as(DAD, "insert into parking_sessions (user_id, vehicle_id, floor) values ($1, $2, 'X')", [MUM, car]),
    ).rejects.toThrow(/row-level security/);
    await expect(
      as(DAD, "insert into storage.objects (bucket_id, name) values ('parking-photos', $1)", [`${MUM}/${spot}/x.jpg`]),
    ).rejects.toThrow(/row-level security/);
    await expect(
      as(DAD, "insert into parking_photos (parking_session_id, photo_url) values ($1, $2)", [spot, privatePhoto]),
    ).rejects.toThrow(/row-level security/);
  });

  it("leaves the vehicle itself in the owner's hands", async () => {
    expect(await changed(DAD, "update vehicles set name = 'Mine now' where id = $1", [car])).toBe(0);
    expect(await changed(DAD, "delete from vehicles where id = $1", [car])).toBe(0);
    expect(await rows(DAD, "select * from vehicle_invites")).toHaveLength(0);
    expect(await changed(DAD, "delete from vehicle_invites")).toBe(0);
    await expect(
      as(DAD, "insert into vehicle_members (vehicle_id, user_id) values ($1, $2)", [car, STRANGER]),
    ).rejects.toThrow(/permission denied/);
    await expect(as(MUM, "update vehicles set owner_id = $1 where id = $2", [DAD, car])).rejects.toThrow(
      /row-level security/,
    );
    // The name shown to others can't be faked.
    await as(MUM, "update vehicles set owner_label = 'bank@x.my' where id = $1", [car]);
    expect(await rows(DAD, "select owner_label from vehicles")).toEqual([{ owner_label: "mum@x.my" }]);
  });

  it("keeps strangers out, including from adding to the car", async () => {
    await expect(
      as(STRANGER, "insert into parking_sessions (vehicle_id, floor) values ($1, 'X')", [car]),
    ).rejects.toThrow(/row-level security/);
    const theirs = await insert(STRANGER, "insert into parking_sessions (floor) values ('1') returning id");
    await expect(as(STRANGER, "update parking_sessions set vehicle_id = $1 where id = $2", [car, theirs])).rejects.toThrow(
      /row-level security/,
    );
    await expect(
      as(STRANGER, "insert into parking_photos (parking_session_id, photo_url) values ($1, $2)", [theirs, photo]),
    ).rejects.toThrow(/row-level security/);
    expect(await changed(STRANGER, "update parking_sessions set floor = 'X' where id = $1", [spot])).toBe(0);
    expect(await rows(STRANGER, "select * from vehicle_members")).toHaveLength(0);
    expect(await changed(STRANGER, "delete from vehicle_members")).toBe(0);
    expect(await files(STRANGER)).toHaveLength(0);
    expect(await files(null)).toHaveLength(0);
  });

  it("lets the owner delete a member's record and its photos", async () => {
    const extra = await insert(DAD, "insert into parking_sessions (vehicle_id, floor) values ($1, 'P1') returning id", [car]);
    const file = await addPhoto(DAD, extra);
    expect(await changed(MUM, "delete from storage.objects where name = $1", [file])).toBe(1);
    expect(await changed(MUM, "delete from parking_sessions where id = $1", [extra])).toBe(1);
  });

  it("takes access away when the owner removes someone, and turns off the links", async () => {
    const token = await invite();
    expect(await changed(MUM, "delete from vehicle_members where user_id = $1", [DAD])).toBe(1);
    expect(await rows(DAD, "select * from vehicles")).toHaveLength(0);
    expect(await rows(DAD, "select * from parking_sessions")).toHaveLength(0);
    expect(await changed(DAD, "update parking_sessions set floor = 'X' where id = $1", [dadSpot])).toBe(0);
    expect(await files(DAD)).not.toContain(photo);
    await expect(join(DAD, token)).rejects.toThrow(/expired or been turned off/);
    // The car keeps its history, including what Dad saved.
    expect(await rows(MUM, "select floor from parking_sessions where id = $1", [dadSpot])).toEqual([{ floor: "B4" }]);
  });

  it("lets a member leave, without touching the links", async () => {
    const token = await invite();
    await join(DAD, token);
    expect(await changed(DAD, "delete from vehicle_members where user_id = $1", [DAD])).toBe(1);
    expect(await rows(DAD, "select * from parking_sessions")).toHaveLength(0);
    await join(DAD, token);
    expect(await rows(DAD, "select id from vehicles")).toEqual([{ id: car }]);
  });

  it("stops invites working after a week, or once turned off", async () => {
    const old = await invite();
    await db.exec("update vehicle_invites set expires_at = now() - interval '1 second'");
    await expect(join(STRANGER, old)).rejects.toThrow(/expired or been turned off/);
    const fresh = await invite();
    expect(await changed(MUM, "delete from vehicle_invites where vehicle_id = $1", [car])).toBeGreaterThan(0);
    await expect(join(STRANGER, fresh)).rejects.toThrow(/expired or been turned off/);
  });

  it("keeps history when a vehicle is deleted, and gives each person their records back", async () => {
    await as(DAD, "update parking_sessions set ended_at = null where id = $1", [dadSpot]);
    expect(await changed(MUM, "delete from vehicles where id = $1", [car])).toBe(1);
    expect(await stored("select id from parking_sessions where id in ($1, $2) and vehicle_id is null and ended_at is not null", [spot, dadSpot])).toHaveLength(2);
    expect(await rows(MUM, "select id from parking_sessions where id = $1", [dadSpot])).toHaveLength(0);
    expect(await rows(DAD, "select id from parking_sessions")).toEqual([{ id: dadSpot }]);
    expect(await stored("select * from vehicle_members")).toHaveLength(0);
    expect(await stored("select * from vehicle_invites")).toHaveLength(0);
  });

  it("won't let anyone take the id another account's first car will use", async () => {
    await expect(as(DAD, "insert into vehicles (id, name) values ($1, 'Squat')", [MUM])).rejects.toThrow(/not available/);
    const own = await insert(DAD, "insert into vehicles (name) values ('Bike') returning id");
    await expect(as(DAD, "update vehicles set id = $1 where id = $2", [MUM, own])).rejects.toThrow(/not available/);
    // Your own id is yours to use, and saving it twice (a retried upload) works.
    for (let n = 0; n < 2; n++) {
      await as(DAD, "insert into vehicles (id, name) values ($1, 'My car') on conflict (id) do update set name = excluded.name", [DAD]);
    }
    await as(DAD, "delete from vehicles where owner_id = $1", [DAD]);
  });

  it("caps the number of vehicles", async () => {
    for (let n = 0; n < 20; n++) await as(STRANGER, "insert into vehicles (name) values ('car')");
    await expect(as(STRANGER, "insert into vehicles (name) values ('one too many')")).rejects.toThrow(/limit of 20/);
    await expect(as(MUM, "insert into vehicles (name) values ('   ')")).rejects.toThrow(/check constraint/);
  });

  it("can still delete accounts that share vehicles", async () => {
    const shared = await insert(MUM, "insert into vehicles (name) values ('Van') returning id");
    await join(DAD, await invite(shared));
    const mums = await insert(MUM, "insert into parking_sessions (vehicle_id, floor) values ($1, 'B1') returning id", [shared]);
    const dads = await insert(DAD, "insert into parking_sessions (vehicle_id, floor) values ($1, 'B2') returning id", [shared]);
    await addPhoto(DAD, mums);
    await addPhoto(MUM, dads);

    // Dad goes first: his records and the photo he added to Mum's go with him.
    await as(DAD, "delete from storage.objects where name like $1", [`${DAD}/%`]);
    await as(DAD, "select public.delete_my_account()");
    expect(await stored("select * from parking_sessions where user_id = $1", [DAD])).toHaveLength(0);
    expect(await stored("select * from parking_photos where photo_url like $1", [`${DAD}/%`])).toHaveLength(0);
    expect(await stored("select id from parking_sessions where id = $1", [mums])).toHaveLength(1);

    await join(STRANGER, await invite(shared));
    const theirs = await insert(STRANGER, "insert into parking_sessions (vehicle_id, floor) values ($1, 'B3') returning id", [shared]);
    await as(MUM, "delete from storage.objects where name like $1", [`${MUM}/%`]);
    await as(MUM, "select public.delete_my_account()");
    expect(await stored("select * from vehicles where owner_id = $1", [MUM])).toHaveLength(0);
    // What a member saved stays theirs.
    expect(await stored("select vehicle_id from parking_sessions where id = $1", [theirs])).toEqual([{ vehicle_id: null }]);
  });
});
