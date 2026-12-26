import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

/**
 * SEEDS-015, round 2: the real notice reader (team-reset.server.ts) and the real send
 * (email-admin.server.ts createCampaign) against an in-memory data API that returns at most
 * `cap` rows per request, like the live one. Synthetic accounts only; no mail is sent.
 * Each case runs in its own process so the stand-in never leaks into another test file.
 */
const run = (body: string, cap = 1000) => Bun.spawnSync(["bun", "-e", `
  import { mock } from "bun:test";
  const { fakeDb, fakeClient } = await import("./src/lib/testing/fake-data-api.ts");
  const BATCH = "00000000-0000-4000-8000-000000000001", OLD = "00000000-0000-4000-8000-000000000002";
  const db = fakeDb({ approval_pin_reset_batches: [{ id: BATCH, created_at: "2026-12-26T10:00:00.000Z" }, { id: OLD, created_at: "2026-12-20T10:00:00.000Z" }],
    approval_pin_reset_members: [], approval_pins: [], email_campaigns: [], email_messages: [], profiles: [] }, ${cap});
  db.users = {};
  // The send is saved by one database call, all or nothing (migration 0288). The stand-in keeps what it saved in db.inserts.
  db.rpc = (name, args) => {
    if (name !== "prepare_email_campaign") throw new Error("unexpected rpc " + name);
    const id = "c" + String(db.tables.email_campaigns.length + 1).padStart(4, "0");
    const camp = { id, ...args._campaign };
    const lines = args._people.map((p, i) => ({ id: id + "-" + String(i).padStart(6, "0"), campaign_id: id, status: "queued", ...p }));
    db.tables.email_campaigns.push(camp); (db.inserts.email_campaigns ??= []).push(camp);
    db.tables.email_messages.push(...lines); (db.inserts.email_messages ??= []).push(...lines);
    return { data: id, error: null };
  };
  mock.module("@/integrations/supabase/client.server", () => ({ supabaseAdmin: fakeClient(db) }));
  mock.module("./src/lib/email/ses.server.ts", () => ({ sesConfigured: () => true, sesSend: async () => { throw new Error("no mail in tests"); } }));
  const { pinNoticeFor } = await import("./src/lib/approval-pin/team-reset.server.ts");
  const { createCampaign } = await import("./src/lib/email-admin.server.ts");
  const { PIN_RESET_DRAFT, PIN_NOTICE_CHANGED, pinResetAudience } = await import("./src/lib/approval-pin/team-reset.ts");
  const same = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(what + ": got " + JSON.stringify(a) + ", wanted " + JSON.stringify(b)); };
  const id = (i) => "m" + String(i).padStart(5, "0");
  /** n synthetic members wiped by the batch, each with an address. */
  const wipe = (n, batch = BATCH) => { for (let i = 0; i < n; i++) { db.tables.approval_pin_reset_members.push({ batch_id: batch, user_id: id(i) }); db.users[id(i)] = { email: id(i) + "@members.test" }; } };
  const counts = (n) => [n.plan.affected, n.plan.recipients.length, n.plan.alreadySet, n.plan.alreadySent, n.plan.noEmail];
  const send = (expect) => createCampaign({ ...PIN_RESET_DRAFT, audience: pinResetAudience(BATCH), trackLinks: false, expect }, "admin");
  const refused = async (fn, pattern) => { try { await fn(); } catch (e) { if (pattern.test(e.message)) return; throw new Error("wrong error: " + e.message); } throw new Error("should have been refused"); };
  console.error = () => {}; console.info = () => {};
  ${body}
`], { stdout: "pipe", stderr: "pipe" });
const ok = (r: ReturnType<typeof run>) => { expect(r.stderr.toString()).toBe(""); expect(r.exitCode).toBe(0); };

describe("the PIN notice works from complete lists only (SEEDS-015)", () => {
  test("26 affected, one already set a new PIN: 25 recipients, one left out", () => ok(run(`
    wipe(26); db.tables.approval_pins.push({ user_id: id(7) });
    same(counts(await pinNoticeFor(BATCH)), [26, 25, 1, 0, 0], "26 with one replacement");
  `)));
  test("the same 26 with 1,000 unrelated PIN holders ahead of the replacement: still 25, one left out", () => ok(run(`
    wipe(26);
    for (let i = 0; i < 1000; i++) db.tables.approval_pins.push({ user_id: "a" + String(i).padStart(5, "0") });
    db.tables.approval_pins.push({ user_id: id(7) });
    const n = await pinNoticeFor(BATCH);
    same(counts(n), [26, 25, 1, 0, 0], "replacement behind 1,000 other holders");
    same(n.plan.recipients.some((p) => p.userId === id(7)), false, "the member with a new PIN is not a recipient");
  `)));
  test("1,001 affected, all eligible: 1,001 affected and 1,001 recipients", () => ok(run(`
    wipe(1001);
    const n = await pinNoticeFor(BATCH);
    same(counts(n), [1001, 1001, 0, 0, 0], "1,001 members");
    same(new Set(n.plan.recipients.map((p) => p.userId)).size, 1001, "no one twice");
  `)));
  test("a row cap far below the page size changes nothing: a short page is not taken as the end", () => ok(run(`
    wipe(26); db.tables.approval_pins.push({ user_id: id(25) });
    same(counts(await pinNoticeFor(BATCH)), [26, 25, 1, 0, 0], "cap of 7 rows");
  `, 7)));
  test("a notice already sent or waiting counts even when its line is past the first page of the archive", () => ok(run(`
    wipe(30);
    db.tables.email_campaigns.push({ id: "c1", audience: pinResetAudience(BATCH) }, { id: "c0", audience: "class_all" });
    // 1,000 earlier lines of the same send for other people, then this batch's members further on.
    for (let i = 0; i < 1000; i++) db.tables.email_messages.push({ id: "l" + String(i).padStart(6, "0"), campaign_id: "c1", user_id: "x" + i, status: "sent" });
    db.tables.email_messages.push({ id: "l900001", campaign_id: "c1", user_id: id(3), status: "sent" }, { id: "l900002", campaign_id: "c1", user_id: id(4), status: "queued" },
      { id: "l900003", campaign_id: "c1", user_id: id(5), status: "failed" }, { id: "l900004", campaign_id: "c0", user_id: id(6), status: "sent" });
    const n = await pinNoticeFor(BATCH);
    // Sent and waiting are left out; a failed line is offered again; another email's line doesn't count.
    same(counts(n), [30, 28, 0, 2, 0], "archive past the first page");
    same(n.delivery, { sent: 1001, failed: 1, waiting: 1, unsettled: 0 }, "delivery counted from every line");
  `)));
  test("only the chosen reset's members: an earlier reset and other PIN holders are never recipients", () => ok(run(`
    wipe(5); db.tables.approval_pin_reset_members.push({ batch_id: OLD, user_id: "old-1" }); db.users["old-1"] = { email: "old-1@members.test" };
    db.tables.approval_pins.push({ user_id: "holder-1" }); db.users["holder-1"] = { email: "holder-1@members.test" };
    const n = await pinNoticeFor(BATCH);
    same(n.plan.recipients.map((p) => p.userId), [0, 1, 2, 3, 4].map(id), "this batch only");
    same(await pinNoticeFor("00000000-0000-4000-8000-00000000dead"), null, "unknown batch");
  `)));
  test("a member with no account or a placeholder address is counted as unreachable, not dropped", () => ok(run(`
    wipe(4); delete db.users[id(1)]; db.users[id(2)] = { email: null };
    same(counts(await pinNoticeFor(BATCH)), [4, 2, 0, 0, 2], "unreachable members");
  `)));
});

describe("an incomplete read stops the preview and the send (SEEDS-015)", () => {
  test("a failed later page of the member list: no notice, and no campaign is created", () => ok(run(`
    wipe(1500);
    db.failRead = (table, n) => table === "approval_pin_reset_members" && n === 2;
    await refused(() => pinNoticeFor(BATCH), /Couldn't read the PIN reset list/);
    db.reads = {};
    await refused(() => send("anything"), /Couldn't read the PIN reset list/);
    same([db.inserts.email_campaigns ?? [], db.inserts.email_messages ?? []], [[], []], "nothing saved");
  `)));
  test("a failed read of who has a new PIN, of the archive, or of an address stops it the same way", () => ok(run(`
    wipe(40); db.tables.email_campaigns.push({ id: "c1", audience: pinResetAudience(BATCH) });
    for (const table of ["approval_pins", "email_campaigns", "email_messages", "profiles"]) {
      db.reads = {}; db.failRead = (t) => t === table;
      await refused(() => pinNoticeFor(BATCH), /Couldn't read/);
    }
    db.failRead = undefined;
    const real = db.users[id(9)]; delete db.users[id(9)];
    same(counts(await pinNoticeFor(BATCH)), [40, 39, 0, 0, 1], "a deleted account is unreachable");
    db.users[id(9)] = real;
  `)));
  test("a member list that doesn't match the database's own count is refused", () => ok(run(`
    wipe(26);
    db.miscount = (table) => table === "approval_pin_reset_members";
    await refused(() => pinNoticeFor(BATCH), /whole PIN reset list \\(26 of 25 members came back\\)/);
    await refused(() => send("anything"), /whole PIN reset list/);
    same(db.inserts.email_campaigns ?? [], [], "nothing saved");
  `)));
  test("the list changed between the preview and the send: refused; then the new list is sent once and archived exactly", () => ok(run(`
    wipe(26);
    const shown = await pinNoticeFor(BATCH);
    db.tables.approval_pins.push({ user_id: id(11) }); // a member sets a new PIN after the admin's page loaded
    await refused(() => send(shown.setKey), new RegExp(PIN_NOTICE_CHANGED.slice(0, 30)));
    same(db.inserts.email_campaigns ?? [], [], "refused before anything is saved");
    const now = await pinNoticeFor(BATCH);
    const made = await send(now.setKey);
    same(made.total, 25, "25 lined up");
    const lines = db.inserts.email_messages;
    same([lines.length, new Set(lines.map((l) => l.user_id)).size, lines.some((l) => l.user_id === id(11)), lines.every((l) => l.status === "queued")], [25, 25, false, true], "one archive line per recipient");
    same(lines.map((l) => l.to_email).sort(), now.plan.recipients.map((p) => p.email).sort(), "the archive holds exactly the people shown");
    // Asking again right away: everyone is waiting or done, nobody is offered twice.
    const after = await pinNoticeFor(BATCH);
    same(counts(after), [26, 0, 1, 25, 0], "no second send");
    await refused(() => send(after.setKey), /Nobody is in that group yet/);
  `)));
  test("an archive that doesn't hold one line per recipient is reported before anything is sent", () => ok(run(`
    wipe(5);
    const n = await pinNoticeFor(BATCH);
    db.miscount = (table) => table === "email_messages";
    await refused(() => send(n.setKey), /didn't match the people it was meant for, so it was cancelled\\. Nothing was sent/);
    // The lines it saved are cancelled, so nobody counts as waiting and the same five are offered again.
    db.miscount = undefined;
    same(db.tables.email_messages.map((l) => l.status), ["skipped", "skipped", "skipped", "skipped", "skipped"], "cancelled lines");
    same(counts(await pinNoticeFor(BATCH)), [5, 5, 0, 0, 0], "offered again");
  `)));
});

describe("the reader's shape (SEEDS-015)", () => {
  const reader = readFileSync("src/lib/approval-pin/team-reset.server.ts", "utf8");
  const email = readFileSync("src/lib/email-admin.server.ts", "utf8");
  test("no list is read with a single capped request", () => {
    const body = reader.slice(reader.indexOf("export async function pinNoticeFor"), reader.indexOf("export async function pinNoticeSkips"));
    expect(body).not.toMatch(/\.limit\(\d/);
    expect(body.match(/await whole\(/g)?.length).toBe(5);
    expect(body).toContain('{ count: "exact", head: true }');
    // The check before each batch reads the same way.
    const check = reader.slice(reader.indexOf("export async function pinNoticeSkips"), reader.indexOf("export async function pinNotices"));
    expect(check).not.toMatch(/\.limit\(\d/);
    expect(check.match(/await whole\(/g)?.length).toBe(4);
  });
  test("the email page offers no account notice when the list can't be read, and says why", () => {
    expect(email).toContain("accountNoticeProblem = \"The PIN reset notice can't be offered right now");
    expect(readFileSync("src/routes/_authenticated/admin.communication.email.tsx", "utf8")).toContain("q.data.accountNoticeProblem");
  });
});
