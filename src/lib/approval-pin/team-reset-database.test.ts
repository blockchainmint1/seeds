import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import postgres from "postgres";

// Disposable local PostgreSQL only. Never the live connection or member rows.
// Run with scripts/run-database-suites.sh, or PIN_LOCAL_TEST_URL=postgres://nobody@127.0.0.1:55432/seedspin_test
const url = process.env["PIN_LOCAL_TEST_URL"];
if (url && url !== "postgres://nobody@127.0.0.1:55432/seedspin_test") throw new Error("PIN reset tests require the isolated local database");
const suite = url ? describe : describe.skip;
const sql = url ? postgres(url, { max: 1, onnotice: () => {} }) : null;

const admin = "11111111-1111-1111-1111-111111111111";
const m1 = "22222222-2222-2222-2222-222222222222";
const m2 = "33333333-3333-3333-3333-333333333333";
const m3 = "44444444-4444-4444-4444-444444444444";
const S = "a".repeat(64), H = "b".repeat(64), T = "c".repeat(64);
const REASON = "Server move: stored PINs cannot be checked any more";
const setPin = async (user: string, expected: number) =>
  (await sql!.unsafe("SELECT public.set_approval_pin($1,$2,$3,$4,'pbkdf2-sha256-hmac-v1') AS r", [user, expected, S, H]))[0]!.r as number;
/** Without a cut-off: every PIN stored up to this moment. The cut-off travels as text, so the driver cannot round it to a millisecond. */
const reset = async (actor = admin, reason = REASON, before: string | null = null) =>
  (await sql!.unsafe("SELECT public.team_reset_approval_pins($1,$2,coalesce($3::text::timestamptz, clock_timestamp())) AS id", [actor, reason, before]))[0]!.id as string;
const clock = async () => ((await sql!.unsafe("SELECT clock_timestamp()::text AS t"))[0]!.t as string);
const pinOf = async (user: string) => (await sql!.unsafe("SELECT revision, changed_at::text AS at FROM public.approval_pins WHERE user_id=$1", [user]))[0] as { revision: number; at: string } | undefined;
const membersOf = async (batch: string) =>
  (await sql!.unsafe("SELECT user_id FROM public.approval_pin_reset_members WHERE batch_id=$1 ORDER BY user_id", [batch])).map((r) => r.user_id as string);
const count = async (table: string) => Number((await sql!.unsafe(`SELECT count(*) AS n FROM public.${table}`))[0]!.n);

suite("Seeds PIN team reset on real PostgreSQL (migrations 0137-0139, 0284 and 0293)", () => {
  let first = "";
  beforeAll(async () => {
    await sql!.unsafe("DROP SCHEMA public CASCADE; CREATE SCHEMA public");
    await sql!.unsafe(`DO $roles$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
    END $roles$;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    CREATE TYPE public.app_role AS ENUM ('admin','beta');
    CREATE TABLE public.profiles (id uuid PRIMARY KEY, telegram_verified boolean);
    CREATE TABLE public.user_roles (user_id uuid, role public.app_role);
    CREATE TABLE public.step_up_checks (id uuid, purpose text, CONSTRAINT step_up_checks_purpose_check CHECK (purpose IN ('key_link')));
    CREATE TABLE public.send_approvals (id uuid PRIMARY KEY, user_id uuid, status text);`);
    for (const f of ["0137_approval_pin_enrollment", "0138_trade_approval_method", "0139_pin_holds_and_method_detail", "0284_team_pin_reset", "0293_team_pin_reset_cutoff"]) {
      await sql!.unsafe(readFileSync(`drizzle/migrations/${f}.sql`, "utf8"));
    }
    await sql!.unsafe(`INSERT INTO public.profiles(id) VALUES ('${admin}'),('${m1}'),('${m2}'),('${m3}'); INSERT INTO public.user_roles VALUES ('${admin}','admin');`);
    // m1: PIN at revision 2. m2: PIN at revision 1 with a waiting "forgot my PIN" reset. m3: no PIN yet.
    await setPin(m1, 0); await setPin(m1, 1); await setPin(m2, 0);
    await sql!.unsafe("SELECT public.hold_pin_reset($1,1,$2,$3,'pbkdf2-sha256-hmac-v1',$4,24)", [m2, S, H, T]);
  });
  afterAll(async () => { await sql?.end(); });

  test("a member who is not an admin, and a reason too short, are refused and record nothing", async () => {
    await expect(reset(m1)).rejects.toThrow(/Only an admin/);
    await expect(reset(admin, "short")).rejects.toThrow(/reason/);
    expect(await count("approval_pin_reset_batches")).toBe(0);
    expect(await count("approval_pins")).toBe(2);
  });

  test("the reset is one batch that lists exactly the members it wiped", async () => {
    first = await reset();
    expect(await membersOf(first)).toEqual([m1, m2]);
    expect(await count("approval_pins")).toBe(0);
    const events = await sql!.unsafe("SELECT user_id, revision, detail FROM public.approval_pin_events WHERE action='reset_by_team' ORDER BY user_id");
    expect(events.map((e) => [e.user_id, e.revision])).toEqual([[m1, 2], [m2, 1]]);
    for (const e of events) expect(e.detail).toContain(`batch ${first}`);
    expect((await sql!.unsafe("SELECT status FROM public.approval_pin_holds WHERE user_id=$1", [m2]))[0]!.status).toBe("cancelled");
  });

  test("a reset with no stored PIN is refused and leaves no empty batch", async () => {
    await expect(reset()).rejects.toThrow(/No stored PIN/);
    expect(await count("approval_pin_reset_batches")).toBe(1);
  });

  test("a new PIN continues the member's numbering; a first-time holder starts at 1", async () => {
    expect(await setPin(m1, 0)).toBe(3);
    expect(await setPin(m3, 0)).toBe(1);
  });

  test("a member who set a first PIN after the reset is not in that batch", async () => {
    expect(await membersOf(first)).toEqual([m1, m2]);
  });

  test("a later reset is a separate batch with its own members; the earlier batch is unchanged", async () => {
    const second = await reset(admin, "Second reset for the database test");
    expect(second).not.toBe(first);
    expect(await membersOf(second)).toEqual([m1, m3]);
    expect(await membersOf(first)).toEqual([m1, m2]);
    expect(await count("approval_pin_reset_batches")).toBe(2);
  });

  test("the batch tables are read-only for the server role and closed to browsers; only the server may run the reset", async () => {
    const priv = (role: string, table: string, p: string) => sql!.unsafe("SELECT has_table_privilege($1,$2,$3) AS ok", [role, `public.${table}`, p]).then((r) => r[0]!.ok as boolean);
    for (const table of ["approval_pin_reset_batches", "approval_pin_reset_members"]) {
      expect(await priv("service_role", table, "SELECT")).toBe(true);
      for (const p of ["INSERT", "UPDATE", "DELETE"]) expect(await priv("service_role", table, p)).toBe(false);
      for (const role of ["anon", "authenticated"]) for (const p of ["SELECT", "INSERT", "UPDATE", "DELETE"]) expect(await priv(role, table, p)).toBe(false);
    }
    const fn = (role: string) => sql!.unsafe("SELECT has_function_privilege($1,'public.team_reset_approval_pins(uuid,text,timestamptz)','EXECUTE') AS ok", [role]).then((r) => r[0]!.ok as boolean);
    expect([await fn("service_role"), await fn("authenticated"), await fn("anon")]).toEqual([true, false, false]);
  });

  // Migration 0293. A PIN set after the server move works, so the reset must not take it.
  describe("the cut-off: only PINs last set before a stated time are reset", () => {
    let cutoff = "", batch = "";
    test("the reset that wiped every PIN no longer exists", async () => {
      expect((await sql!.unsafe("SELECT to_regprocedure('public.team_reset_approval_pins(uuid,text)') IS NULL AS gone"))[0]!.gone).toBe(true);
      await expect(sql!.unsafe("SELECT public.team_reset_approval_pins($1,$2)", [admin, REASON])).rejects.toThrow(/does not exist/);
    });

    test("a time in the future, or no time, is refused and records nothing", async () => {
      expect(await count("approval_pins")).toBe(0);
      await setPin(m1, 0);
      const batches = await count("approval_pin_reset_batches");
      await expect(sql!.unsafe("SELECT public.team_reset_approval_pins($1,$2,clock_timestamp() + interval '1 minute')", [admin, REASON])).rejects.toThrow(/time in the past/);
      await expect(sql!.unsafe("SELECT public.team_reset_approval_pins($1,$2,NULL)", [admin, REASON])).rejects.toThrow(/time in the past/);
      expect(await count("approval_pin_reset_batches")).toBe(batches);
      expect(await count("approval_pins")).toBe(1);
    });

    test("a PIN set before the cut-off is wiped; one set after it is kept exactly as it was", async () => {
      // m1 has a PIN from before the cut-off (set in the test above). m2 and m3 set theirs after it.
      await sql!.unsafe("SELECT pg_sleep(0.02)");
      cutoff = await clock();
      await sql!.unsafe("SELECT pg_sleep(0.02)");
      await setPin(m2, 0); await setPin(m3, 0);
      const [m2Before, m3Before] = [await pinOf(m2), await pinOf(m3)];
      const events = await count("approval_pin_events");

      batch = await reset(admin, REASON, cutoff);
      expect(await membersOf(batch)).toEqual([m1]);
      expect(await pinOf(m1)).toBeUndefined();
      expect(await pinOf(m2)).toEqual(m2Before!);
      expect(await pinOf(m3)).toEqual(m3Before!);
      // One log line, for the one member wiped.
      expect(await count("approval_pin_events")).toBe(events + 1);
      const logged = await sql!.unsafe("SELECT user_id FROM public.approval_pin_events WHERE action='reset_by_team' AND detail LIKE $1", [`batch ${batch}%`]);
      expect(logged.map((r) => r.user_id)).toEqual([m1]);
    });

    test("the batch records the cut-off it was given, to the microsecond", async () => {
      const row = (await sql!.unsafe("SELECT changed_before::text AS at, changed_before = $2::text::timestamptz AS same FROM public.approval_pin_reset_batches WHERE id=$1", [batch, cutoff]))[0]!;
      expect(row.same).toBe(true);
      expect(row.at).toBe(cutoff);
    });

    test("a waiting forgot-my-PIN reset is cancelled only for a member who was wiped", async () => {
      // m2 keeps a PIN from after the cut-off and has a waiting reset; it must stay pending.
      await sql!.unsafe("SELECT public.hold_pin_reset($1,$2,$3,$4,'pbkdf2-sha256-hmac-v1',$5,24)", [m2, (await pinOf(m2))!.revision, S, H, "d".repeat(64)]);
      await expect(reset(admin, REASON, cutoff)).rejects.toThrow(/No stored PIN/);
      const holds = await sql!.unsafe("SELECT status FROM public.approval_pin_holds WHERE user_id=$1 ORDER BY created_at DESC LIMIT 1", [m2]);
      expect(holds[0]!.status).toBe("pending");
    });

    test("the wiped member sets a new PIN, the numbering continues, and the same cut-off never reaches it again", async () => {
      const before = (await sql!.unsafe("SELECT coalesce(max(revision),0) AS r FROM public.approval_pin_events WHERE user_id=$1 AND action IN ('created','changed')", [m1]))[0]!.r as number;
      expect(await setPin(m1, 0)).toBe(before + 1);
      const batches = await count("approval_pin_reset_batches");
      await expect(reset(admin, REASON, cutoff)).rejects.toThrow(/No stored PIN/);
      expect(await count("approval_pin_reset_batches")).toBe(batches);
      expect((await pinOf(m1))!.revision).toBe(before + 1);
    });

    test("a PIN the member changes while the reset is running is kept", async () => {
      // Every stored PIN is now older than a new cut-off. m1 changes theirs in a transaction that is
      // still open when the reset starts; the reset must wait for it and then leave m1 alone.
      await sql!.unsafe("SELECT pg_sleep(0.02)");
      const later = await clock();
      const other = postgres(url!, { max: 1, onnotice: () => {} });
      const watch = postgres(url!, { max: 1, onnotice: () => {} });
      try {
        const rev = (await pinOf(m1))!.revision;
        await other.unsafe("BEGIN");
        await other.unsafe("SELECT public.set_approval_pin($1,$2,$3,$4,'pbkdf2-sha256-hmac-v1')", [m1, rev, S, H]);
        let settled: "no" | "ok" | "error" = "no";
        const running = reset(admin, REASON, later).then((id) => { settled = "ok"; return id; }, (e) => { settled = "error"; throw e; });
        running.catch(() => {});
        // Seen from the database: the reset is waiting on a lock, and has not finished.
        let waiting = false;
        for (let i = 0; i < 200 && !waiting; i++) {
          waiting = Number((await watch.unsafe("SELECT count(*) AS n FROM pg_stat_activity WHERE wait_event_type='Lock' AND query LIKE '%team_reset_approval_pins%' AND pid <> pg_backend_pid()"))[0]!.n) === 1;
          if (!waiting) await new Promise((r) => setTimeout(r, 25));
        }
        expect(waiting).toBe(true);
        expect(settled).toBe("no");
        await other.unsafe("COMMIT");
        const id = await running;
        expect(await membersOf(id)).toEqual([m2, m3]);
        expect((await pinOf(m1))!.revision).toBe(rev + 1);
      } finally {
        await other.unsafe("ROLLBACK").catch(() => {});
        await other.end(); await watch.end();
      }
    });
  });
});
