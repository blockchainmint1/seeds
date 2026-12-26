import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import postgres from "postgres";

// Disposable local PostgreSQL only. Never the live connection or real addresses.
// Run with scripts/run-database-suites.sh, or EMAIL_LOCAL_TEST_URL=postgres://nobody@127.0.0.1:55432/seedsemail_test
const url = process.env["EMAIL_LOCAL_TEST_URL"];
if (url && url !== "postgres://nobody@127.0.0.1:55432/seedsemail_test") throw new Error("Email campaign tests require the isolated local database");
const suite = url ? describe : describe.skip;
const sql = url ? postgres(url, { max: 1, onnotice: () => {} }) : null;

const ADMIN = "00000000-0000-4000-8000-0000000000aa";
const campaign = { subject: "Your Seeds PIN was reset", body: "Set a new PIN.", eyebrow: "Account notice", button_label: null, button_url: null, audience: "everyone", audience_label: "Test", kind: "class", track_links: false, created_by: ADMIN };
const people = (n: number) => Array.from({ length: n }, (_, i) => ({ user_id: null, to_email: `m${String(i).padStart(5, "0")}@members.test`, to_name: null, subject: "Your Seeds PIN was reset" }));
const prepare = (list: unknown[], c: unknown = campaign) => sql!.unsafe("SELECT public.prepare_email_campaign($1::text::jsonb, $2::text::jsonb) AS id", [JSON.stringify(c), JSON.stringify(list)]).then((r) => r[0]!.id as string);
const saved = async () => {
  const [c] = await sql!.unsafe("SELECT count(*)::int AS n FROM public.email_campaigns");
  const [m] = await sql!.unsafe("SELECT count(*)::int AS n FROM public.email_messages");
  return [c!.n as number, m!.n as number];
};

let legacy: Record<string, unknown> | undefined;
let backfilled: Record<string, unknown>[] = [];
const NOTICE = "pin_reset:00000000-0000-4000-8000-000000000001";
const [MEMBER_A, MEMBER_B] = ["00000000-0000-4000-8000-00000000000a", "00000000-0000-4000-8000-00000000000b"];
const member = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
/** A notice list: every line names its member, as the app sends it. */
const members = (n: number, from = 0) => Array.from({ length: n }, (_, i) => ({ user_id: member(from + i), to_email: `m${String(from + i).padStart(5, "0")}@members.test`, to_name: null, subject: "Your Seeds PIN was reset" }));
const notice = { ...campaign, audience: NOTICE };
const live = async () => (await sql!.unsafe("SELECT count(*)::int AS n FROM public.email_messages WHERE notice_key = $1 AND status IN ('queued','sending','sent')", [NOTICE]))[0]!.n as number;
const NOTE = "Cut off while sending. Marked as not sent by an admin; it may have gone out.";
const reset = () => sql!.unsafe("TRUNCATE public.email_link_clicks, public.email_messages, public.email_campaigns");
const claim = (id: string, n: number) => sql!.unsafe("SELECT id, status, claimed_at FROM public.claim_email_batch($1, $2)", [id, n]);
type Shown = { id: string; claimed_at: string };
/** The lines as an admin's page holds them: id and pick-up time, at full precision, as the data API returns a time. */
const shownWhere = (id: string, where: string) => sql!.unsafe(`SELECT id, to_json(claimed_at)#>>'{}' AS claimed_at FROM public.email_messages WHERE campaign_id = $1 AND ${where} ORDER BY id`, [id]).then((rows) => rows.map((r) => ({ id: r.id as string, claimed_at: r.claimed_at as string })));
const cutOffNow = (id: string) => shownWhere(id, "status = 'sending' AND claimed_at <= clock_timestamp() - interval '15 minutes'");
const sendingNow = (id: string) => shownWhere(id, "status = 'sending'");
const resolve = (id: string, lines: Shown[], outcome = "failed", note = NOTE) => sql!.unsafe("SELECT public.resolve_reviewed_email_sends($1, $2::text::jsonb, $3, $4) AS n", [id, JSON.stringify(lines), outcome, note]).then((r) => r[0]!.n as number);
const CHANGED = /Reviewed emails changed/;
/** Marks what the archive shows as cut off right now; 0 when it shows nothing. */
const markStale = async (id: string) => { const lines = await cutOffNow(id); return lines.length ? resolve(id, lines) : 0; };
const byStatus = async (id: string) => Object.fromEntries((await sql!.unsafe("SELECT status, count(*)::int AS n FROM public.email_messages WHERE campaign_id = $1 GROUP BY status", [id])).map((r) => [r.status, r.n]));
/** Moves the pick-up time of this send's "sending" lines into the past. */
const pickedUp = (id: string, ago: string, only = "") => sql!.unsafe(`UPDATE public.email_messages SET claimed_at = clock_timestamp() - interval '${ago}' WHERE campaign_id = $1 AND status = 'sending' ${only}`, [id]);

suite("a send and its list are saved in one transaction on real PostgreSQL (SEEDS-017, migration 0288)", () => {
  beforeAll(async () => {
    await sql!.unsafe("DROP SCHEMA public CASCADE; CREATE SCHEMA public");
    await sql!.unsafe(`DO $roles$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
    END $roles$;`);
    // The real tables from migration 0244 (sends, lines with their checks and unique index, clicks); the rest of that file needs unrelated tables.
    const log = readFileSync("drizzle/migrations/0244_email_communication_log.sql", "utf8");
    await sql!.unsafe(log.slice(0, log.indexOf("CREATE TABLE public.email_subscribers")));
    await sql!.unsafe(readFileSync("drizzle/migrations/0245_email_campaign_stats.sql", "utf8"));
    await sql!.unsafe(readFileSync("drizzle/migrations/0288_prepare_email_campaign.sql", "utf8"));
    // A line left "sending" by the version before migration 0289, picked up at an unknown time.
    await sql!.unsafe("INSERT INTO public.email_messages (to_email, template, subject, status, created_at) VALUES ('legacy@members.test', 'announcement', 'x', 'sending', now() - interval '3 days')");
    await sql!.unsafe(readFileSync("drizzle/migrations/0289_email_claim_time.sql", "utf8"));
    [legacy] = await sql!.unsafe("SELECT status, round(extract(epoch FROM clock_timestamp() - claimed_at))::int AS age FROM public.email_messages WHERE to_email = 'legacy@members.test'");
    // Before migration 0290: two sends of one notice that both hold member A (the state audit SEEDS-019 found),
    // and member B whose first line failed and whose second is live.
    const [first, second] = [await prepare(people(1), { ...campaign, audience: NOTICE }), await prepare(people(1), { ...campaign, audience: NOTICE })];
    await sql!.unsafe("UPDATE public.email_campaigns SET created_at = now() - interval '2 minutes' WHERE id = $1", [first]);
    for (const [send, status, at] of [[first, "queued", "2 minutes"], [second, "sending", "1 minute"]]) await sql!.unsafe(`UPDATE public.email_messages SET user_id = $2, status = $3, claimed_at = now(), created_at = now() - interval '${at}' WHERE campaign_id = $1`, [send, MEMBER_A, status]);
    for (const [send, status, at] of [[first, "failed", "2 minutes"], [second, "queued", "1 minute"]]) await sql!.unsafe(`INSERT INTO public.email_messages (campaign_id, user_id, to_email, template, subject, status, created_at) VALUES ($1, $2, 'b@members.test', 'announcement', 'x', $3, now() - interval '${at}')`, [send, MEMBER_B, status]);
    await sql!.unsafe(readFileSync("drizzle/migrations/0290_email_notice_owner.sql", "utf8"));
    backfilled = (await sql!.unsafe("SELECT m.user_id, m.status, m.notice_key, (m.campaign_id = $1) AS first FROM public.email_messages m WHERE m.campaign_id IN ($1, $2) ORDER BY m.user_id, m.created_at", [first, second])).map((r) => ({ ...r }));
    await sql!.unsafe(readFileSync("drizzle/migrations/0291_email_recovery_reviewed.sql", "utf8"));
    await sql!.unsafe(readFileSync("drizzle/migrations/0292_email_outcome_unknown.sql", "utf8"));
  });
  for (const n of [1, 500, 501, 1001]) {
    test(`${n} recipients: one send and ${n} waiting lines`, async () => {
      await sql!.unsafe("TRUNCATE public.email_link_clicks, public.email_messages, public.email_campaigns");
      const id = await prepare(people(n));
      const rows = await sql!.unsafe("SELECT status, count(*)::int AS n, count(DISTINCT to_email)::int AS addresses, bool_and(sent_by = $2) AS by_admin, bool_and(template = 'announcement') AS t FROM public.email_messages WHERE campaign_id = $1 GROUP BY status", [id, ADMIN]);
      expect(rows.map((r) => ({ ...r }))).toEqual([{ status: "queued", n, addresses: n, by_admin: true, t: true }]);
      expect(await saved()).toEqual([1, n]);
      const [c] = await sql!.unsafe("SELECT subject, audience, kind, track_links, created_by FROM public.email_campaigns WHERE id = $1", [id]);
      expect({ ...c }).toEqual({ subject: campaign.subject, audience: campaign.audience, kind: "class", track_links: false, created_by: ADMIN });
    });
  }

  test("a bad row late in the list (row 501 of 600) saves nothing: no send, and none of the first 500", async () => {
    await sql!.unsafe("TRUNCATE public.email_link_clicks, public.email_messages, public.email_campaigns");
    const list = people(600);
    list[500] = { ...list[500]!, to_email: "UPPER@members.test" }; // refused by the table's own check
    await expect(prepare(list)).rejects.toThrow(/check constraint/);
    expect(await saved()).toEqual([0, 0]);
  });

  test("the same address twice, a row with no subject, or an empty list: nothing is saved", async () => {
    const twice = people(700); twice[650] = { ...twice[650]!, to_email: twice[3]!.to_email };
    await expect(prepare(twice)).rejects.toThrow(/duplicate key/);
    const blank = people(20) as { subject: string | null }[]; blank[19]!.subject = null;
    await expect(prepare(blank)).rejects.toThrow(/null value/);
    await expect(prepare([])).rejects.toThrow(/at least one recipient/);
    await expect(prepare(people(3), { ...campaign, kind: "other" })).rejects.toThrow(/check constraint/);
    expect(await saved()).toEqual([0, 0]);
  });

  test("a save cut off part-way (the statement is cancelled) leaves nothing behind", async () => {
    await sql!.unsafe("SET statement_timeout = '1ms'");
    let error = "";
    try { await prepare(people(5000)); } catch (e) { error = (e as Error).message; }
    await sql!.unsafe("SET statement_timeout = 0");
    expect(error).toMatch(/statement timeout/);
    expect(await saved()).toEqual([0, 0]);
    // The same list then saves whole.
    await prepare(people(5000));
    expect(await saved()).toEqual([1, 5000]);
  });

  test("only the server role may run it", async () => {
    const can = (role: string) => sql!.unsafe("SELECT has_function_privilege($1,'public.prepare_email_campaign(jsonb, jsonb)','EXECUTE') AS ok", [role]).then((r) => r[0]!.ok as boolean);
    expect([await can("service_role"), await can("authenticated"), await can("anon")]).toEqual([true, false, false]);
  });
});

suite("a line is called cut off 15 minutes after its own pick-up, never by the age of the send (SEEDS-017, migration 0289)", () => {
  test("picking up a batch records when, on exactly the lines handed out", async () => {
    await reset();
    const id = await prepare(people(100));
    const first = await claim(id, 40);
    expect(first.length).toBe(40);
    expect(first.every((r) => r.status === "sending" && Math.abs(Date.now() - new Date(r.claimed_at as string).getTime()) < 30_000)).toBe(true);
    const [left] = await sql!.unsafe("SELECT count(*)::int AS n, count(claimed_at)::int AS timed FROM public.email_messages WHERE campaign_id = $1 AND status = 'queued'", [id]);
    expect({ ...left }).toEqual({ n: 60, timed: 0 });
    const second = await claim(id, 40);
    expect(second.some((r) => first.some((f) => f.id === r.id))).toBe(false);
  });

  for (const [label, age] of [["a send prepared just now", "0 minutes"], ["a send prepared an hour ago and resumed now", "1 hour"]] as const) {
    test(`${label}: at pick-up and at 14:59 nothing is marked; at 15:00 the line is`, async () => {
      await reset();
      const id = await prepare(people(1));
      await sql!.unsafe(`UPDATE public.email_campaigns SET created_at = now() - interval '${age}' WHERE id = $1`, [id]);
      await sql!.unsafe(`UPDATE public.email_messages SET created_at = now() - interval '${age}' WHERE campaign_id = $1`, [id]);
      await claim(id, 40);
      for (const ago of ["0 seconds", "14 minutes", "14 minutes 59 seconds"]) {
        await pickedUp(id, ago);
        // The archive offers nothing, and naming the line anyway is refused.
        expect([await markStale(id), await byStatus(id)]).toEqual([0, { sending: 1 }]);
        await expect(resolve(id, await sendingNow(id))).rejects.toThrow(CHANGED);
        expect(await byStatus(id)).toEqual({ sending: 1 });
      }
      await pickedUp(id, "15 minutes");
      expect([await markStale(id), await byStatus(id)]).toEqual([1, { failed: 1 }]);
      const [line] = await sql!.unsafe("SELECT note FROM public.email_messages WHERE campaign_id = $1", [id]);
      expect(line!.note).toBe(NOTE);
      expect(await markStale(id)).toBe(0);
    });
  }

  test("an old cut-off line and a batch picked up now, in the same hour-old send: only the old line is marked", async () => {
    await reset();
    const id = await prepare(people(5));
    await sql!.unsafe("UPDATE public.email_campaigns SET created_at = now() - interval '1 hour' WHERE id = $1", [id]);
    const [old] = await claim(id, 1);
    await pickedUp(id, "20 minutes");
    await claim(id, 2);
    expect([await markStale(id), await byStatus(id)]).toEqual([1, { failed: 1, sending: 2, queued: 2 }]);
    const [marked] = await sql!.unsafe("SELECT id FROM public.email_messages WHERE campaign_id = $1 AND status = 'failed'", [id]);
    expect(marked!.id).toBe(old!.id);
  });

  test("a line that finished is never touched, and another send's lines are never touched", async () => {
    await reset();
    const [a, b] = [await prepare(people(4)), await prepare(people(4), { ...campaign, audience: "another-list" })];
    await claim(a, 4); await claim(b, 4);
    await pickedUp(a, "40 minutes"); await pickedUp(b, "40 minutes");
    // A concurrent success and a refusal were recorded before the admin pressed the button.
    await sql!.unsafe("UPDATE public.email_messages SET status = 'sent', sent_at = now() WHERE id = (SELECT min(id::text)::uuid FROM public.email_messages WHERE campaign_id = $1)", [a]);
    await sql!.unsafe("UPDATE public.email_messages SET status = 'skipped' WHERE id = (SELECT max(id::text)::uuid FROM public.email_messages WHERE campaign_id = $1)", [a]);
    expect([await markStale(a), await byStatus(a), await byStatus(b)]).toEqual([2, { sent: 1, skipped: 1, failed: 2 }, { sending: 4 }]);
  });

  test("a line left sending by the earlier version starts its 15 minutes when the migration runs", () => {
    expect(legacy!.status).toBe("sending");
    expect(legacy!.age as number).toBeLessThan(60);
  });

  test("a line can't be sending without a pick-up time", async () => {
    await reset();
    const id = await prepare(people(1));
    await expect(sql!.unsafe("UPDATE public.email_messages SET status = 'sending' WHERE campaign_id = $1", [id])).rejects.toThrow(/email_messages_sending_has_claim_time/);
  });

  test("only the server role may run either function", async () => {
    const can = (role: string, fn: string) => sql!.unsafe("SELECT has_function_privilege($1, $2, 'EXECUTE') AS ok", [role, fn]).then((r) => r[0]!.ok as boolean);
    for (const fn of ["public.claim_email_batch(uuid, integer)", "public.mark_email_outcome_unknown(uuid, text)", "public.resolve_reviewed_email_sends(uuid, jsonb, text, text)", "public.restore_accepted_email(uuid, text, text, text, text)", "public.email_campaign_stats(uuid[])"]) {
      expect([await can("service_role", fn), await can("authenticated", fn), await can("anon", fn)]).toEqual([true, false, false]);
    }
  });
});

suite("one send owns each member of an account notice (SEEDS-019, migration 0290)", () => {
  const other = url ? postgres(url, { max: 1, onnotice: () => {} }) : null;
  afterAll(async () => { await other?.end(); });
  const prepareOn = (db: NonNullable<typeof sql>, list: unknown[]) => db.unsafe("SELECT public.prepare_email_campaign($1::text::jsonb, $2::text::jsonb) AS id", [JSON.stringify(notice), JSON.stringify(list)]).then((r) => r[0]!.id as string);

  for (const n of [1, 26, 41]) {
    test(`${n} members, two saves at the same moment on two connections: exactly one is saved`, async () => {
      await reset();
      const results = await Promise.allSettled([prepareOn(sql!, members(n)), prepareOn(other!, members(n))]);
      const refused = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
      expect([results.filter((r) => r.status === "fulfilled").length, refused.length]).toEqual([1, 1]);
      expect(String(refused[0]!.reason.message)).toMatch(/duplicate key value violates unique constraint "email_messages_one_live_notice"/);
      expect(refused[0]!.reason.code).toBe("23505");
      expect([await saved(), await live()]).toEqual([[1, n], n]);
    });
  }

  test("a second send is refused whole on any overlap, and nothing of it is saved", async () => {
    await reset();
    await prepare(members(10), notice);
    await expect(prepare(members(26), notice)).rejects.toThrow(/email_messages_one_live_notice/);
    expect(await saved()).toEqual([1, 10]);
    // The other 16 are free.
    await prepare(members(16, 10), notice);
    expect([await saved(), await live()]).toEqual([[2, 26], 26]);
  });

  test("a line that is waiting, sending or sent holds its member; one that failed or was cancelled does not", async () => {
    for (const [status, held] of [["queued", true], ["sending", true], ["sent", true], ["failed", false], ["skipped", false]] as const) {
      await reset();
      const first = await prepare(members(1), notice);
      await sql!.unsafe("UPDATE public.email_messages SET status = $2, claimed_at = now() WHERE campaign_id = $1", [first, status]);
      const again = prepare(members(1), notice);
      if (held) await expect(again).rejects.toThrow(/email_messages_one_live_notice/); else await again;
      expect((await saved())[0]).toBe(held ? 1 : 2);
    }
  });

  test("a failed line can't be put back to sent once a newer send holds that member", async () => {
    await reset();
    const first = await prepare(members(1), notice);
    await sql!.unsafe("UPDATE public.email_messages SET status = 'failed' WHERE campaign_id = $1", [first]);
    await prepare(members(1), notice);
    await expect(sql!.unsafe("UPDATE public.email_messages SET status = 'sent' WHERE campaign_id = $1", [first])).rejects.toThrow(/email_messages_one_live_notice/);
  });

  test("another notice, and emails that are not notices, are not affected", async () => {
    await reset();
    await prepare(members(3), notice);
    await prepare(members(3), { ...campaign, audience: "pin_reset:00000000-0000-4000-8000-000000000002" });
    await prepare(members(3), { ...campaign, audience: "everyone", kind: "news" });
    await prepare(members(3), { ...campaign, audience: "everyone", kind: "news" });
    const rows = await sql!.unsafe("SELECT c.audience, count(*)::int AS n, count(m.notice_key)::int AS stamped FROM public.email_messages m JOIN public.email_campaigns c ON c.id = m.campaign_id GROUP BY c.audience ORDER BY c.audience");
    expect(rows.map((r) => ({ ...r }))).toEqual([
      { audience: "everyone", n: 6, stamped: 0 },
      { audience: NOTICE, n: 3, stamped: 3 },
      { audience: "pin_reset:00000000-0000-4000-8000-000000000002", n: 3, stamped: 3 },
    ]);
  });

  test("a notice line with no member is refused, and nothing is saved", async () => {
    await reset();
    await expect(prepare(people(3), notice)).rejects.toThrow(/needs a member on every line/);
    expect(await saved()).toEqual([0, 0]);
  });

  test("lines saved before the rule: the earliest live line of each member keeps the notice, so the index could be built", () => {
    expect(backfilled).toEqual([
      // Member A was live in both sends: the first send keeps the member.
      { user_id: MEMBER_A, status: "queued", notice_key: NOTICE, first: true },
      { user_id: MEMBER_A, status: "sending", notice_key: null, first: false },
      // Member B failed in the first send and is live in the second: both are stamped, only the live one holds.
      { user_id: MEMBER_B, status: "failed", notice_key: NOTICE, first: true },
      { user_id: MEMBER_B, status: "queued", notice_key: NOTICE, first: false },
    ]);
  });
});

suite("recovery changes the reviewed lines and no others (SEEDS-020, migration 0291)", () => {
  const SENT_NOTE = "Cut off while sending. Recorded as sent by an admin.";
  test("the auditor's case: claims 16 minutes and 14:58 old, one offered; 2.2 seconds later the action changes one, not two", async () => {
    await reset();
    const id = await prepare(people(2));
    const [a, b] = await claim(id, 2);
    await pickedUp(id, "16 minutes", `AND id = '${a!.id}'`);
    await pickedUp(id, "14 minutes 58 seconds", `AND id = '${b!.id}'`);
    const offered = await cutOffNow(id);
    expect(offered.map((l) => l.id)).toEqual([a!.id as string]);
    await sql!.unsafe("SELECT pg_sleep(2.2)");
    expect((await cutOffNow(id)).length).toBe(2);   // both are old enough by now
    expect([await resolve(id, offered), await byStatus(id)]).toEqual([1, { failed: 1, sending: 1 }]);
    const [left] = await sql!.unsafe("SELECT id FROM public.email_messages WHERE campaign_id = $1 AND status = 'sending'", [id]);
    expect(left!.id).toBe(b!.id);
  });
  test("the selection changed but the count is the same: refused, nothing changes", async () => {
    await reset();
    const id = await prepare(people(2));
    const [a, b] = await claim(id, 2);
    await pickedUp(id, "16 minutes", `AND id = '${a!.id}'`);
    const offered = await cutOffNow(id);
    // The offered line is settled another way, and the other one becomes cut off: still exactly one cut-off line.
    await sql!.unsafe("UPDATE public.email_messages SET status = 'sent', sent_at = now() WHERE id = $1", [a!.id]);
    await pickedUp(id, "15 minutes", `AND id = '${b!.id}'`);
    expect((await cutOffNow(id)).map((l) => l.id)).toEqual([b!.id as string]);
    await expect(resolve(id, offered)).rejects.toThrow(/Reviewed emails changed: 0 of 1 are still cut off as reviewed/);
    expect(await byStatus(id)).toEqual({ sent: 1, sending: 1 });
  });
  test("the same line picked up again since it was shown is refused, though it is cut off again", async () => {
    await reset();
    const id = await prepare(people(1));
    await claim(id, 1);
    await pickedUp(id, "40 minutes");
    const offered = await cutOffNow(id);
    await sql!.unsafe("UPDATE public.email_messages SET status = 'queued' WHERE campaign_id = $1", [id]);
    await claim(id, 1);
    await pickedUp(id, "20 minutes");
    await expect(resolve(id, offered)).rejects.toThrow(CHANGED);
    expect(await byStatus(id)).toEqual({ sending: 1 });
    expect(await resolve(id, await cutOffNow(id))).toBe(1);
  });
  test("all of the reviewed lines or none: one changed line stops the rest; a time cut to milliseconds, another send's line and an empty list are refused", async () => {
    await reset();
    const [id, other] = [await prepare(people(4)), await prepare(people(1), { ...campaign, audience: "another-list" })];
    await claim(id, 3); await claim(other, 1);
    await pickedUp(id, "16 minutes"); await pickedUp(other, "16 minutes");
    await sql!.unsafe("UPDATE public.email_messages SET claimed_at = date_trunc('milliseconds', claimed_at) + interval '123 microseconds' WHERE campaign_id IN ($1, $2)", [id, other]);
    const offered = await cutOffNow(id);
    const theirs = await cutOffNow(other);
    expect(offered.length).toBe(3);
    const rounded = offered.map((l) => ({ id: l.id, claimed_at: new Date(l.claimed_at).toISOString() }));
    await expect(resolve(id, rounded)).rejects.toThrow(CHANGED);
    await expect(resolve(id, [...offered, ...theirs])).rejects.toThrow(/3 of 4/);
    await expect(resolve(other, offered)).rejects.toThrow(/0 of 3/);
    await expect(resolve(id, [])).rejects.toThrow(/No emails were chosen/);
    await expect(resolve(id, offered, "skipped")).rejects.toThrow(/sent or as failed only/);
    const [waiting] = await sql!.unsafe("SELECT id FROM public.email_messages WHERE campaign_id = $1 AND status = 'queued'", [id]);
    await expect(resolve(id, [...offered, { id: waiting!.id as string, claimed_at: offered[0]!.claimed_at }])).rejects.toThrow(/3 of 4/);
    await sql!.unsafe("UPDATE public.email_messages SET status = 'failed' WHERE id = $1", [offered[1]!.id]);
    await expect(resolve(id, offered)).rejects.toThrow(/2 of 3/);
    expect([await byStatus(id), await byStatus(other)]).toEqual([{ failed: 1, sending: 2, queued: 1 }, { sending: 1 }]);
    // A line named twice counts once.
    const rest = [offered[0]!, offered[2]!, offered[0]!];
    expect([await resolve(id, rest), await byStatus(id)]).toEqual([2, { failed: 3, queued: 1 }]);
  });
  test("recorded as sent: only the chosen lines, at their pick-up time, with the admin's note, and only once", async () => {
    await reset();
    const id = await prepare(people(3));
    await claim(id, 2);
    await expect(resolve(id, await sendingNow(id), "sent", SENT_NOTE)).rejects.toThrow(CHANGED);
    await pickedUp(id, "15 minutes");
    const [a] = await cutOffNow(id);
    expect([await resolve(id, [a!], "sent", SENT_NOTE), await byStatus(id)]).toEqual([1, { sent: 1, sending: 1, queued: 1 }]);
    const [line] = await sql!.unsafe("SELECT note, sent_at = claimed_at AS at_pickup FROM public.email_messages WHERE id = $1", [a!.id]);
    expect({ ...line }).toEqual({ note: SENT_NOTE, at_pickup: true });
    await expect(resolve(id, [a!], "sent", SENT_NOTE)).rejects.toThrow(CHANGED);
    await expect(resolve(id, [a!], "failed")).rejects.toThrow(CHANGED);
    expect(await byStatus(id)).toEqual({ sent: 1, sending: 1, queued: 1 });
  });
  test("the functions that chose their own lines are gone", async () => {
    const [left] = await sql!.unsafe("SELECT count(*)::int AS n FROM pg_proc WHERE proname IN ('mark_stale_email_sends', 'record_stale_email_sent')");
    expect(left!.n).toBe(0);
  });
});

suite("a late confirmation is reconciled in one transaction (SEEDS-020, migration 0291)", () => {
  const other = url ? postgres(url, { max: 1, onnotice: () => {} }) : null;
  afterAll(async () => { await other?.end(); });
  const CANCEL = "Cancelled: this member's email from an earlier send was confirmed as delivered.";
  const DUP = "Delivered. A later send also emailed this member, so they have two copies.";
  const restore = (line: string, reference = "ref-1", db = sql!) => db.unsafe("SELECT public.restore_accepted_email($1, $2, $3, $4, $5) AS answer", [line, reference, NOTE, CANCEL, DUP]).then((r) => r[0]!.answer as string);
  const lineOf = (id: string) => sql!.unsafe("SELECT id, status, note, ses_message_id, notice_key FROM public.email_messages WHERE campaign_id = $1", [id]).then((r) => ({ ...r[0]! }) as { id: string; status: string; note: string | null; ses_message_id: string | null; notice_key: string | null });
  /** One member's notice: accepted by the mail service, never recorded, and marked as not sent 16 minutes later. */
  const marked = async () => {
    await reset();
    const first = await prepare(members(1), notice);
    await claim(first, 1);
    await pickedUp(first, "16 minutes");
    expect(await resolve(first, await cutOffNow(first))).toBe(1);
    return first;
  };
  test("no newer send: the success is put back; asking again changes nothing", async () => {
    const first = await marked();
    const line = await lineOf(first);
    expect([await restore(line.id), await lineOf(first)]).toEqual(["recorded", { id: line.id, status: "sent", note: null, ses_message_id: "ref-1", notice_key: NOTICE }]);
    expect([await restore(line.id), await byStatus(first), await live()]).toEqual(["recorded", { sent: 1 }, 1]);
  });
  test("the auditor's case: a replacement is waiting. One transaction records the original and cancels the replacement", async () => {
    const first = await marked();
    const second = await prepare(members(1), notice);
    const line = await lineOf(first);
    // What round 6 did, a plain write, is still refused by the index:
    await expect(sql!.unsafe("UPDATE public.email_messages SET status = 'sent' WHERE id = $1", [line.id])).rejects.toThrow(/email_messages_one_live_notice/);
    expect(await restore(line.id)).toBe("recorded_replacement_cancelled");
    expect([await lineOf(first), await lineOf(second)].map((l) => [l.status, l.note, l.ses_message_id])).toEqual([["sent", null, "ref-1"], ["skipped", CANCEL, null]]);
    expect([await live(), (await claim(second, 10)).length]).toEqual([1, 0]);   // nothing left for the newer send to pick up
    // The same answer, and the same rows, when asked again.
    expect(await restore(line.id)).toBe("recorded_replacement_cancelled");
    expect([await byStatus(first), await byStatus(second), await live()]).toEqual([{ sent: 1 }, { skipped: 1 }, 1]);
  });
  test("the replacement is being sent: nothing changes. Once it has gone out both are shown as sent; if it was refused the original alone is", async () => {
    for (const ends of ["sent", "failed"] as const) {
      const first = await marked();
      const second = await prepare(members(1), notice);
      await claim(second, 1);
      const line = await lineOf(first);
      expect([await restore(line.id), (await lineOf(first)).status, (await lineOf(second)).status]).toEqual(["newer_send_in_flight", "failed", "sending"]);
      await sql!.unsafe(`UPDATE public.email_messages SET status = '${ends}' WHERE campaign_id = $1`, [second]);
      if (ends === "sent") {
        expect(await restore(line.id)).toBe("recorded_duplicate");
        expect(await lineOf(first)).toEqual({ id: line.id, status: "sent", note: DUP, ses_message_id: "ref-1", notice_key: null });
        expect([await restore(line.id), (await lineOf(second)).status, await live()]).toEqual(["recorded_duplicate", "sent", 1]);
      } else {
        expect([await restore(line.id), (await lineOf(first)).status, (await lineOf(first)).notice_key, await live()]).toEqual(["recorded", "sent", NOTICE, 1]);
      }
      // Either way the member can't be put in a third send by a plain save.
      if (ends === "failed") await expect(prepare(members(1), notice)).rejects.toThrow(/email_messages_one_live_notice/);
    }
  });
  test("the newer send picks its line up at the same moment, on another connection: the confirmation waits, then reports it in flight", async () => {
    const first = await marked();
    const second = await prepare(members(1), notice);
    const line = await lineOf(first);
    await other!.unsafe("BEGIN");
    expect((await other!.unsafe("SELECT id FROM public.claim_email_batch($1, 10)", [second])).length).toBe(1);
    // Observed from launch, so an early answer can't be missed.
    const asked = restore(line.id).then((value) => ({ ended: "answered" as const, value }), (reason) => ({ ended: "rejected" as const, reason: String(reason) }));
    for (let i = 0; ; i++) {
      const [w] = await other!.unsafe("SELECT count(*)::int AS n FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND query LIKE '%restore_accepted_email%' AND pid <> pg_backend_pid()");
      if (w!.n === 1) break;
      if (i > 400) throw new Error("the confirmation never waited on the line");
      await new Promise((r) => setTimeout(r, 10));
    }
    await other!.unsafe("COMMIT");
    expect(await asked).toEqual({ ended: "answered", value: "newer_send_in_flight" });
    expect([(await lineOf(first)).status, (await lineOf(second)).status, await live()]).toEqual(["failed", "sending", 1]);
  });
  test("the confirmation holds the waiting line first: the newer send picks up nothing", async () => {
    const first = await marked();
    const second = await prepare(members(1), notice);
    const line = await lineOf(first);
    await other!.unsafe("BEGIN");
    expect(await restore(line.id, "ref-1", other!)).toBe("recorded_replacement_cancelled");
    expect((await claim(second, 10)).length).toBe(0);   // skipped while locked
    await other!.unsafe("COMMIT");
    expect([(await claim(second, 10)).length, await byStatus(first), await byStatus(second)]).toEqual([0, { sent: 1 }, { skipped: 1 }]);
  });
  test("still in progress, recorded by an admin without a reference, or an email that is not a notice: recorded", async () => {
    await reset();
    const id = await prepare(members(1), notice);
    await claim(id, 1);
    expect([await restore((await lineOf(id)).id), (await lineOf(id)).status]).toEqual(["recorded", "sent"]);
    await reset();
    const byAdmin = await prepare(members(1), notice);
    await claim(byAdmin, 1); await pickedUp(byAdmin, "16 minutes");
    await resolve(byAdmin, await cutOffNow(byAdmin), "sent", "Cut off while sending. Recorded as sent by an admin.");
    expect([await restore((await lineOf(byAdmin)).id), await lineOf(byAdmin)].slice(0, 1)).toEqual(["recorded"]);
    expect([(await lineOf(byAdmin)).ses_message_id, (await lineOf(byAdmin)).note]).toEqual(["ref-1", "Cut off while sending. Recorded as sent by an admin."]);
    await reset();
    const plain = await prepare(people(1));
    await claim(plain, 1); await pickedUp(plain, "16 minutes");
    await resolve(plain, await cutOffNow(plain));
    expect([await restore((await lineOf(plain)).id), (await lineOf(plain)).status]).toEqual(["recorded", "sent"]);
  });
  test("a line nobody can explain is left alone and never called recorded", async () => {
    const first = await marked();
    const line = await lineOf(first);
    await sql!.unsafe("UPDATE public.email_messages SET note = 'refused by the mail service' WHERE id = $1", [line.id]);
    expect(await restore(line.id)).toBe("conflict");
    await sql!.unsafe("UPDATE public.email_messages SET status = 'skipped' WHERE id = $1", [line.id]);
    expect(await restore(line.id)).toBe("conflict");
    await sql!.unsafe("UPDATE public.email_messages SET status = 'sent', ses_message_id = 'another-reference' WHERE id = $1", [line.id]);
    expect(await restore(line.id)).toBe("conflict");
    expect(await restore("00000000-0000-4000-8000-0000000000ff")).toBe("conflict");
    expect((await lineOf(first)).ses_message_id).toBe("another-reference");
  });
});

suite("the summary tells failures from emails that aren't settled (SEEDS-020, migration 0291)", () => {
  const stats = (id: string) => sql!.unsafe("SELECT total::int, sent::int, failed::int, waiting::int, interrupted::int, in_progress::int, skipped::int FROM public.email_campaign_stats(ARRAY[$1]::uuid[])", [id]).then((r) => ({ ...r[0]! }));
  test("the auditor's case: two lines picked up just now are in progress, not interrupted and not failed", async () => {
    await reset();
    const id = await prepare(people(5));
    await claim(id, 2);
    expect(await stats(id)).toEqual({ total: 5, sent: 0, failed: 0, waiting: 3, interrupted: 0, in_progress: 2, skipped: 0 });
  });
  test("at 15 minutes a line counts as cut off; a confirmed failure is counted on its own", async () => {
    await reset();
    const id = await prepare(people(5));
    const [a, b, c] = await claim(id, 3);
    await pickedUp(id, "14 minutes 59 seconds", `AND id = '${a!.id}'`);
    await pickedUp(id, "15 minutes", `AND id = '${b!.id}'`);
    await sql!.unsafe("UPDATE public.email_messages SET status = 'failed', note = 'refused' WHERE id = $1", [c!.id]);
    expect(await stats(id)).toEqual({ total: 5, sent: 0, failed: 1, waiting: 2, interrupted: 1, in_progress: 1, skipped: 0 });
    expect(await resolve(id, await cutOffNow(id))).toBe(1);
    expect(await stats(id)).toEqual({ total: 5, sent: 0, failed: 2, waiting: 2, interrupted: 0, in_progress: 1, skipped: 0 });
  });
  test("the columns the earlier version reads are still there, in the same order", async () => {
    const [row] = await sql!.unsafe("SELECT pg_get_function_result('public.email_campaign_stats(uuid[])'::regprocedure) AS r");
    expect(row!.r).toBe("TABLE(campaign_id uuid, total bigint, sent bigint, failed bigint, waiting bigint, interrupted bigint, skipped bigint, clicks bigint, clickers bigint, in_progress bigint)");
  });
});

suite("no clear answer from the mail service is not a failure (SEEDS-020, migration 0292)", () => {
  const UNKNOWN = "The mail service didn't answer in time. It may have gone out.";
  const mark = (line: string) => sql!.unsafe("SELECT public.mark_email_outcome_unknown($1, $2) AS n", [line, UNKNOWN]).then((r) => r[0]!.n as number);
  const stats = (id: string) => sql!.unsafe("SELECT sent::int, failed::int, waiting::int, interrupted::int, in_progress::int FROM public.email_campaign_stats(ARRAY[$1]::uuid[])", [id]).then((r) => ({ ...r[0]! }));
  test("the mark is set on a line being sent, by the database clock, and on nothing else", async () => {
    await reset();
    const id = await prepare(members(3), notice);
    const [a] = await claim(id, 1);
    expect(await mark(a!.id as string)).toBe(1);
    const [line] = await sql!.unsafe("SELECT status, note, outcome_unknown_at >= claimed_at AS after_pickup, abs(extract(epoch FROM clock_timestamp() - outcome_unknown_at)) < 30 AS now FROM public.email_messages WHERE id = $1", [a!.id]);
    expect({ ...line }).toEqual({ status: "sending", note: UNKNOWN, after_pickup: true, now: true });
    const [waiting] = await sql!.unsafe("SELECT id FROM public.email_messages WHERE campaign_id = $1 AND status = 'queued' LIMIT 1", [id]);
    expect([await mark(waiting!.id as string), await mark("00000000-0000-4000-8000-0000000000ff")]).toEqual([0, 0]);
    // The line keeps its member: no new send can include them, and the summary shows it as not settled at once.
    await expect(prepare(members(1), notice)).rejects.toThrow(/email_messages_one_live_notice/);
    expect(await stats(id)).toEqual({ sent: 0, failed: 0, waiting: 2, interrupted: 1, in_progress: 0 });
  });
  test("it can be settled at once, either way, and only as reviewed; a line with no mark still waits 15 minutes", async () => {
    await reset();
    const id = await prepare(people(3));
    const [a, b, c] = await claim(id, 3);
    await mark(a!.id as string); await mark(b!.id as string);
    const shown = await sendingNow(id);
    const of = (line: { id: unknown }) => shown.filter((l) => l.id === line.id);
    await expect(resolve(id, shown)).rejects.toThrow(/2 of 3/);          // the third has no mark and is seconds old
    expect(await byStatus(id)).toEqual({ sending: 3 });
    expect(await resolve(id, of(a!), "sent", "Cut off while sending. Recorded as sent by an admin.")).toBe(1);
    expect(await resolve(id, of(b!))).toBe(1);
    await expect(resolve(id, of(c!))).rejects.toThrow(CHANGED);
    expect([await byStatus(id), await stats(id)]).toEqual([{ sent: 1, failed: 1, sending: 1 }, { sent: 1, failed: 1, waiting: 0, interrupted: 0, in_progress: 1 }]);
  });
  test("a line picked up again after an old mark is being sent, not unknown", async () => {
    await reset();
    const id = await prepare(people(1));
    const [a] = await claim(id, 1);
    await mark(a!.id as string);
    await sql!.unsafe("UPDATE public.email_messages SET status = 'queued' WHERE id = $1", [a!.id]);
    await claim(id, 1);
    expect(await stats(id)).toEqual({ sent: 0, failed: 0, waiting: 0, interrupted: 0, in_progress: 1 });
    await expect(resolve(id, await sendingNow(id))).rejects.toThrow(CHANGED);
  });
  test("migrations 0291 and 0292 leave the earlier columns and privileges as they were", async () => {
    const [row] = await sql!.unsafe("SELECT pg_get_function_result('public.email_campaign_stats(uuid[])'::regprocedure) AS r");
    expect(row!.r).toBe("TABLE(campaign_id uuid, total bigint, sent bigint, failed bigint, waiting bigint, interrupted bigint, skipped bigint, clicks bigint, clickers bigint, in_progress bigint)");
    const can = (role: string, fn: string) => sql!.unsafe("SELECT has_function_privilege($1, $2, 'EXECUTE') AS ok", [role, fn]).then((r) => r[0]!.ok as boolean);
    for (const fn of ["public.resolve_reviewed_email_sends(uuid, jsonb, text, text)", "public.email_campaign_stats(uuid[])"]) expect([await can("service_role", fn), await can("authenticated", fn), await can("anon", fn)]).toEqual([true, false, false]);
  });
});

afterAll(async () => { await sql?.end(); });
