import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { campaignCounts, campaignRecovery, claimIsStale, INTERRUPTED_AFTER_MINUTES, RECOVERY_NOTES } from "./email-admin";

/**
 * SEEDS-017: the real send code (email-admin.server.ts) and the real PIN notice reader against the
 * in-memory data API. Synthetic recipients only; the mail sender is a counter. The stand-in's
 * prepare_email_campaign saves all or nothing, as migration 0288 does on PostgreSQL (that
 * behaviour itself is tested on a real database in email-campaign-database.test.ts).
 */
import { EMAIL_CASE_TIMEOUT, runEmailCase } from "./testing/email-send-harness";
const run = runEmailCase;
const T = EMAIL_CASE_TIMEOUT;
const ok = (r: ReturnType<typeof run>) => { expect(r.stderr).toBe(""); expect(r.exitCode).toBe(0); };

describe("a send is saved whole or not at all (SEEDS-017)", () => {
  test("501 recipients, the write fails part-way: nothing is saved, all 501 are still eligible, and the retry reaches all 501 once", () => ok(run(`
    wipe(501);
    same(await eligible(), 501, "eligible at first");
    failSave = (n) => n === 1;
    await refused(start, /Nothing was saved and nothing was sent/);
    same([db.tables.email_campaigns.length, db.tables.email_messages.length], [0, 0], "no campaign, no waiting line");
    same(await eligible(), 501, "eligible at the next preview");
    failSave = null;
    const made = await start();
    same([made.total, db.tables.email_messages.length], [501, 501], "the retry holds everyone");
    await sendAll(made.id);
    once();
    same([mail.sent.length, statuses(), await eligible()], [501, { sent: 501 }, 0], "everyone sent once, nobody left waiting");
  `)), T);
  for (const n of [500, 1001]) {
    test(`${n} recipients: one send, ${n} lines, each person once, and the archive counts add up`, () => ok(run(`
      wipe(${n});
      const made = await start();
      same(made.total, ${n}, "lined up");
      await sendAll(made.id);
      once();
      const detail = await campaignDetail(made.id);
      same([mail.sent.length, detail.people.length, detail.counts, detail.recovery], [${n}, ${n}, { total: ${n}, waiting: 0, sending: 0, sent: ${n}, failed: 0, skipped: 0 }, { waiting: 0, interrupted: 0, inProgress: 0 }], "archive");
      same(await eligible(), 0, "nobody is offered again");
    `)), T);
  }
  test("a list with the same address twice is refused whole", () => ok(run(`
    wipe(3); db.users[id(2)] = { email: id(1) + "@members.test" };
    await refused(start, /Nothing was saved and nothing was sent/);
    same(db.tables.email_messages.length, 0, "nothing saved");
  `)), T);
});

describe("a send that stops part-way can always be finished or cancelled (SEEDS-017)", () => {
  test("delivery stops after the first batch of 1,001: the rest wait; carrying on reaches exactly the rest, once", () => ok(run(`
    wipe(1001);
    const made = await start();
    const first = await sendCampaignBatch(made.id);
    const done = mail.sent.length;
    if (!(done > 0 && done < 1001)) throw new Error("the first batch should send some, not all: " + done);
    // The page was closed here. Nobody is offered in a new email while they wait, and the archive says so.
    let detail = await campaignDetail(made.id);
    same([await eligible(), detail.counts.sent, detail.counts.waiting, detail.recovery.waiting], [0, done, 1001 - done, 1001 - done], "waiting, and visible as waiting");
    await refused(start, /Nobody is in that group yet/);
    // Carry on from the archive.
    await sendAll(made.id);
    once();
    detail = await campaignDetail(made.id);
    same([mail.sent.length, detail.counts, db.tables.email_campaigns.length], [1001, { total: 1001, waiting: 0, sending: 0, sent: 1001, failed: 0, skipped: 0 }, 1], "all 1,001 once, in one send");
  `)), T);
  test("cancelling instead: the waiting lines are cancelled, exactly those people become eligible again, and a new send reaches them once", () => ok(run(`
    wipe(1001);
    const made = await start();
    await sendCampaignBatch(made.id);
    const done = mail.sent.length, firstRound = new Set(mail.sent);
    same((await recoverCampaign(made.id, "cancel_waiting", "admin")).changed, 1001 - done, "cancelled");
    same([statuses(), await eligible()], [{ sent: done, skipped: 1001 - done }, 1001 - done], "eligibility restored for the unsent only");
    same((await recoverCampaign(made.id, "cancel_waiting", "admin")).changed, 0, "a second cancel changes nothing");
    const again = await start();
    same(again.total, 1001 - done, "the new send holds only the unsent");
    await sendAll(again.id);
    once();
    same([mail.sent.length, mail.sent.slice(done).some((to) => firstRound.has(to)), await eligible()], [1001, false, 0], "nobody twice, nobody missed");
  `)), T);
  test("a batch cut off mid-send: those lines are 'cut off', not offered again until an admin marks them, and never before 15 minutes from their pick-up", () => ok(run(`
    wipe(120);
    const made = await start();
    // The process dies during the first batch: the lines it had picked up stay "sending".
    const cut = (minutesAgo) => new Date(Date.now() - minutesAgo * MINUTE).toISOString();
    for (const m of db.tables.email_messages.slice(0, 50)) { m.status = "sending"; m.claimed_at = cut(1); }
    for (const m of db.tables.email_messages.slice(0, 30)) { m.status = "sent"; mail.sent.push(m.to_email); }
    same(statuses(), { sent: 30, sending: 20, queued: 70 }, "after the crash");
    let detail = await campaignDetail(made.id);
    same(detail.recovery, { waiting: 70, interrupted: 0, inProgress: 20 }, "too early to call them cut off");
    same((await reviewed(made.id)).length, 0, "the archive offers none of them");
    await refused(() => recoverCampaign(made.id, "mark_interrupted", "admin", stuck()), /picked up less than 15 minutes ago/);
    same([statuses(), await eligible()], [{ sent: 30, sending: 20, queued: 70 }, 0], "nothing changed, nobody is offered again yet");
    // Later: 16 minutes after those lines were picked up.
    for (const m of db.tables.email_messages) if (m.status === "sending") m.claimed_at = cut(16);
    detail = await campaignDetail(made.id);
    same(detail.recovery, { waiting: 70, interrupted: 20, inProgress: 0 }, "now offered as cut off");
    await sendAll(made.id);
    same(statuses(), { sent: 100, sending: 20 }, "carrying on never resends a cut-off line");
    same((await recoverCampaign(made.id, "mark_interrupted", "admin", await reviewed(made.id))).changed, 20, "marked as not sent");
    same([statuses(), await eligible()], [{ sent: 100, failed: 20 }, 20], "the 20 are eligible again");
    const again = await start();
    await sendAll(again.id);
    once();
    same([mail.sent.length, await eligible()], [120, 0], "reconciled: everyone once");
  `)), T);
  test("a refused address shows as not sent and is offered again; everyone else is not", () => ok(run(`
    wipe(10); mail.failFor.add(id(4) + "@members.test");
    const made = await start();
    await sendAll(made.id);
    const detail = await campaignDetail(made.id);
    same([detail.counts, await eligible()], [{ total: 10, waiting: 0, sending: 0, sent: 9, failed: 1, skipped: 0 }, 1], "one to try again");
  `)), T);
});

describe("an email being sent right now is never marked as not sent (SEEDS-017, round 4)", () => {
  for (const [label, age] of [["a send started just now", 0], ["a send started an hour ago and resumed", 60]] as const) {
    test(`${label}: while its one email is with the mail service the archive shows it in progress, marking is refused, and the success stays sent`, () => ok(run(`
      wipe(1);
      const made = await start();
      db.tables.email_campaigns[0].created_at = new Date(Date.now() - ${age} * MINUTE).toISOString();
      mail.hold();
      const sending = sendCampaignBatch(made.id);
      await until(() => mail.inFlight === 1);
      const detail = await campaignDetail(made.id);
      same([detail.counts.sending, detail.recovery], [1, { waiting: 0, interrupted: 0, inProgress: 1 }], "in progress, not cut off");
      await refused(() => recoverCampaign(made.id, "mark_interrupted", "admin", stuck()), /picked up less than 15 minutes ago\\. Nothing was changed/);
      same(statuses(), { sending: 1 }, "nothing changed");
      mail.release();
      same(await sending, { sent: 1, failed: 0, skipped: 0, left: 0, unconfirmed: [], unanswered: 0, stopped: null }, "the send reports one success");
      same([mail.sent.length, statuses(), (await campaignDetail(made.id)).counts.sent, await eligible()], [1, { sent: 1 }, 1, 0], "sent, counted once, not offered again");
      await refused(start, /Nobody is in that group yet/);
    `)), T);
  }
  test("14 minutes after pick-up a line is still protected; at 15 minutes it can be marked, and only then", () => ok(run(`
    wipe(1);
    const made = await start();
    const line = db.tables.email_messages[0];
    line.status = "sending";
    for (const [minutes, wanted] of [[0, { waiting: 0, interrupted: 0, inProgress: 1 }], [14, { waiting: 0, interrupted: 0, inProgress: 1 }]]) {
      line.claimed_at = new Date(Date.now() - minutes * MINUTE).toISOString();
      same((await campaignDetail(made.id)).recovery, wanted, minutes + " minutes");
      await refused(() => recoverCampaign(made.id, "mark_interrupted", "admin", shown(line)), /picked up less than 15 minutes ago/);
      same([line.status, await eligible()], ["sending", 0], "untouched at " + minutes + " minutes");
    }
    line.claimed_at = new Date(Date.now() - 15 * MINUTE).toISOString();
    same((await campaignDetail(made.id)).recovery, { waiting: 0, interrupted: 1, inProgress: 0 }, "15 minutes");
    same((await recoverCampaign(made.id, "mark_interrupted", "admin", await reviewed(made.id))).changed, 1, "marked at 15 minutes");
    same([line.status, line.note, await eligible()], ["failed", "Cut off while sending. Marked as not sent by an admin; it may have gone out.", 1], "eligible again by an explicit admin decision");
  `)), T);
  test("an old cut-off line and a live batch in the same send: only the old line is marked", () => ok(run(`
    wipe(3);
    const made = await start();
    db.tables.email_campaigns[0].created_at = new Date(Date.now() - 60 * MINUTE).toISOString();
    const old = db.tables.email_messages[0];
    old.status = "sending"; old.claimed_at = new Date(Date.now() - 20 * MINUTE).toISOString();   // cut off 20 minutes ago
    mail.hold();
    const sending = sendCampaignBatch(made.id);                                                   // picks up the other two now
    await until(() => mail.inFlight === 2);
    same((await campaignDetail(made.id)).recovery, { waiting: 0, interrupted: 1, inProgress: 2 }, "one cut off, two live");
    same((await recoverCampaign(made.id, "mark_interrupted", "admin", await reviewed(made.id))).changed, 1, "only the old line");
    same(statuses(), { failed: 1, sending: 2 }, "the live two are untouched");
    // Naming the live two as well is refused whole: nothing changes.
    await refused(() => recoverCampaign(made.id, "mark_interrupted", "admin", stuck()), /no longer all cut off/);
    same(statuses(), { failed: 1, sending: 2 }, "still untouched");
    mail.release();
    await sending;
    same([mail.sent.length, statuses(), await eligible()], [2, { failed: 1, sent: 2 }, 1], "two sent once; only the cut-off member is offered again");
  `)), T);
  test("if a line is marked as not sent while the mail service is accepting it, the known success wins", () => ok(run(`
    wipe(2);
    const made = await start();
    mail.hold();
    const sending = sendCampaignBatch(made.id);
    await until(() => mail.inFlight === 2);
    // Both lines are marked as not sent while in flight (what the old rule allowed).
    for (const m of db.tables.email_messages) { m.status = "failed"; m.note = "Cut off while sending. Marked as not sent by an admin; it may have gone out."; }
    mail.failFor.add(address(1));
    mail.release();
    await sending;
    const [first, second] = db.tables.email_messages;
    same([first.status, first.note, !!first.sent_at, second.status], ["sent", null, true, "failed"], "the accepted one is sent again in the record; the refused one stays failed");
    same([mail.sent.length, (await campaignDetail(made.id)).counts, await eligible()], [1, { total: 2, waiting: 0, sending: 0, sent: 1, failed: 1, skipped: 0 }, 1], "counted once, and only the refused member is offered again");
  `)), T);
});

describe("recovery rules (SEEDS-017)", () => {
  test("counts by status, and what is offered when: 15 minutes from each line's own pick-up", () => {
    const now = Date.parse("2026-12-26T12:00:00Z");
    const at = (minutes: number, seconds = 0) => new Date(now - minutes * 60_000 - seconds * 1000).toISOString();
    const line = (status: string, claimed_at: string | null = null) => ({ status, claimed_at });
    const rows = [line("queued"), line("queued"), line("queued"), line("sending", at(0)), line("sending", at(14, 59)), line("sending", at(15)), line("sending", at(60)), line("sent", at(90)), line("failed", at(90)), line("skipped")];
    expect(campaignCounts(rows)).toEqual({ total: 10, waiting: 3, sending: 4, sent: 1, failed: 1, skipped: 1 });
    expect(INTERRUPTED_AFTER_MINUTES).toBe(15);
    // Picked up now, and 14:59 ago: live. Exactly 15:00 ago, and an hour ago: cut off.
    expect(campaignRecovery(rows, now)).toEqual({ waiting: 3, interrupted: 2, inProgress: 2 });
    expect([claimIsStale(at(0), now), claimIsStale(at(14), now), claimIsStale(at(14, 59), now), claimIsStale(at(15), now), claimIsStale(at(15, 1), now)]).toEqual([false, false, false, true, true]);
    // A line with no pick-up time is never called cut off, and a finished send offers nothing.
    expect([claimIsStale(null, now), claimIsStale("not a date", now)]).toEqual([false, false]);
    expect(campaignRecovery([line("sent", at(600))], now)).toEqual({ waiting: 0, interrupted: 0, inProgress: 0 });
    expect(RECOVERY_NOTES.mark_interrupted).toMatch(/may have gone out/);
  });
  test("the send is saved by one database call, and the archive offers both ways out", () => {
    const server = readFileSync("src/lib/email-admin.server.ts", "utf8");
    const create = server.slice(server.indexOf("export async function createCampaign"), server.indexOf("export async function sendCampaignBatch"));
    expect(create).toContain('sb.rpc("prepare_email_campaign"');
    expect(create).not.toMatch(/\.insert\(/);
    const page = readFileSync("src/routes/_authenticated/admin.communication.email.tsx", "utf8");
    for (const words of ["Send to the ${c.recovery.waiting} waiting", "Cancel the ${c.recovery.waiting} waiting", "<CutOffRecovery rows={cutOff}"]) expect(page).toContain(words);
    const list = readFileSync("src/components/admin/email/CutOffRecovery.tsx", "utf8");
    for (const words of ["Mark the ${n} ticked as not sent", "Record the ${n} ticked as sent", "Seeds doesn't know whether"]) expect(list).toContain(words);
    const migration = readFileSync("drizzle/migrations/0288_prepare_email_campaign.sql", "utf8");
    expect(migration).toMatch(/REVOKE ALL ON FUNCTION public\.prepare_email_campaign\(jsonb, jsonb\) FROM PUBLIC, anon, authenticated;/);
    expect(JSON.parse(readFileSync("drizzle/migrations/meta/_journal.json", "utf8")).entries.filter((e: { idx: number }) => e.idx >= 288 && e.idx <= 292).map((e: { tag: string }) => e.tag)).toEqual(["0288_prepare_email_campaign", "0289_email_claim_time", "0290_email_notice_owner", "0291_email_recovery_reviewed", "0292_email_outcome_unknown"]);
    // The age of the send is no longer part of the rule anywhere.
    const from = server.indexOf("export async function recoverCampaign");
    const recover = server.slice(from, server.indexOf("\n}\n", from));
    expect(recover).toContain('sb.rpc("resolve_reviewed_email_sends"');
    expect(server).not.toMatch(/mark_stale_email_sends|record_stale_email_sent/);
    expect(recover).not.toMatch(/created_at/);
    expect(readFileSync("drizzle/migrations/0289_email_claim_time.sql", "utf8")).toMatch(/claimed_at <= clock_timestamp\(\) - interval '15 minutes'/);
  });
});
