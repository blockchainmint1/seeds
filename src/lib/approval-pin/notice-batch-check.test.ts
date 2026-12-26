import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { EMAIL_CASE_TIMEOUT as T, runEmailCase as run } from "../testing/email-send-harness";
import { NOTICE_SKIP, noticeSkipReason } from "./team-reset";

/**
 * SEEDS-015, round 4: a saved PIN notice is checked again before every batch, a resumed one included.
 * The real batch sender and the real check against the in-memory data API; synthetic members; the
 * mail sender only counts. The first two cases are the auditor's.
 */
const ok = (r: ReturnType<typeof run>) => { expect(r.stderr).toBe(""); expect(r.exitCode).toBe(0); };

describe("a member who set a new PIN after the list was saved is not sent the notice (SEEDS-015)", () => {
  test("26 lined up, one sets a PIN before the first batch: 25 sent, one skipped with the reason, nothing more on retry", () => ok(run(`
    wipe(26);
    const made = await start();
    same(made.total, 26, "lined up");
    pinOf(7);
    same(await plan(), { toSend: 0, alreadySet: 1, alreadySent: 25 }, "the preview already counts the new PIN");
    await sendAll(made.id);
    once();
    const line = db.tables.email_messages.find((m) => m.user_id === id(7));
    same([mail.sent.length, mail.sent.includes(address(7)), statuses(), line.status, line.note], [25, false, { sent: 25, skipped: 1 }, "skipped", "Set a new PIN before this was sent, so the notice no longer applies."], "25 sent, one skipped");
    await sendAll(made.id);
    same([mail.sent.length, (await sendCampaignBatch(made.id)).sent], [25, 0], "a retry sends nothing");
    // Preview, archive and deliveries agree.
    const detail = await campaignDetail(made.id);
    same([await plan(), detail.counts, detail.recovery], [{ toSend: 0, alreadySet: 1, alreadySent: 25 }, { total: 26, waiting: 0, sending: 0, sent: 25, failed: 0, skipped: 1 }, { waiting: 0, interrupted: 0, inProgress: 0 }], "reconciled");
    await refused(start, /Nobody is in that group yet/);
  `)), T);
  test("41 lined up, one batch sent, the last waiting member sets a PIN, the send is resumed: 40 sent, one skipped, nothing more on retry", () => ok(run(`
    wipe(41);
    const made = await start();
    same((await sendCampaignBatch(made.id)).sent, 40, "the first batch");
    const waiting = db.tables.email_messages.filter((m) => m.status === "queued");
    same(waiting.length, 1, "one still waiting");
    db.tables.approval_pins.push({ user_id: waiting[0].user_id });
    same([(await plan()).alreadySet, (await campaignDetail(made.id)).recovery.waiting], [1, 1], "a new PIN, and the archive still shows one waiting");
    // "Send to the 1 waiting" in the archive runs the same batch sender.
    same(await sendCampaignBatch(made.id), { sent: 0, failed: 0, skipped: 1, left: 0, unconfirmed: [], unanswered: 0, stopped: null }, "the resumed batch skips it");
    once();
    same([mail.sent.length, mail.sent.includes(waiting[0].to_email), statuses(), waiting[0].note], [40, false, { sent: 40, skipped: 1 }, "Set a new PIN before this was sent, so the notice no longer applies."], "40 sent, one skipped");
    await sendAll(made.id);
    same([mail.sent.length, (await campaignDetail(made.id)).counts], [40, { total: 41, waiting: 0, sending: 0, sent: 40, failed: 0, skipped: 1 }], "nothing more on retry; the archive adds up");
  `)), T);
  test("a PIN set between two batches is caught by the batch that would have sent it, not only by the first", () => ok(run(`
    wipe(100);
    const made = await start();
    await sendCampaignBatch(made.id);
    const later = db.tables.email_messages.filter((m) => m.status === "queued").slice(-3);
    for (const m of later) db.tables.approval_pins.push({ user_id: m.user_id });
    await sendAll(made.id);
    once();
    same([mail.sent.length, statuses(), later.some((m) => mail.sent.includes(m.to_email))], [97, { sent: 97, skipped: 3 }, false], "97 sent, three skipped");
  `)), T);
});

describe("if the check can't be completed, nothing in that batch is sent and trying again is safe (SEEDS-015)", () => {
  for (const table of ["approval_pins", "approval_pin_reset_members", "email_campaigns"]) {
    test(`${table} can't be read: the batch is refused, its lines go back to waiting, and the retry sends everyone once`, () => ok(run(`
      wipe(26);
      const made = await start();
      pinOf(3);
      let failing = true;
      db.failRead = (t) => failing && t === "${table}" && db.tables.email_messages.some((m) => m.status === "sending");
      for (let i = 0; i < 2; i++) {
        await refused(() => sendCampaignBatch(made.id), /Couldn't check who still needs this notice, so nothing was sent in this step\\. Open this email under Sent emails to carry on or cancel\\./);
        same([mail.sent.length, statuses()], [0, { queued: 26 }], "nothing sent, all waiting again");
      }
      failing = false;
      same((await campaignDetail(made.id)).recovery, { waiting: 26, interrupted: 0, inProgress: 0 }, "the archive offers to send or cancel");
      await sendAll(made.id);
      once();
      same([mail.sent.length, statuses(), mail.sent.includes(address(3))], [25, { sent: 25, skipped: 1 }, false], "the retry reaches the 25 who still need it, once");
    `)), T);
  }
});

describe("the check only ever removes people, and counts other sends but not its own lines (SEEDS-015)", () => {
  test("sent by another send, or held by an earlier one: skipped. Failed there, or being sent by a later send: still sent here", () => ok(run(`
    wipe(7);
    const made = await start();
    const ago = (minutes) => new Date(Date.now() - minutes * MINUTE).toISOString();
    // An earlier send of the same notice holds a line for members 0 to 3, in four different states.
    db.tables.email_campaigns.push({ id: "earlier", audience: pinResetAudience(BATCH), created_at: ago(30) });
    ["sent", "sending", "failed", "queued"].forEach((status, i) => db.tables.email_messages.push({ id: "earlier-" + i, campaign_id: "earlier", user_id: id(i), to_email: address(i), status, claimed_at: status === "sending" ? new Date().toISOString() : null }));
    // A later send is sending to member 6 right now: the earlier of the two (this one) keeps the member.
    db.tables.email_campaigns.push({ id: "later", audience: pinResetAudience(BATCH), created_at: new Date(Date.now() + MINUTE).toISOString() });
    db.tables.email_messages.push({ id: "later-6", campaign_id: "later", user_id: id(6), to_email: address(6), status: "sending", claimed_at: new Date().toISOString() });
    // The same members in a send of a different notice don't count.
    db.tables.email_campaigns.push({ id: "other-notice", audience: "pin_reset:00000000-0000-4000-8000-000000000002", created_at: ago(30) });
    db.tables.email_messages.push({ id: "other-0", campaign_id: "other-notice", user_id: id(5), to_email: address(5), status: "sent" });
    await sendAll(made.id);
    once();
    const mine = (i) => db.tables.email_messages.find((m) => m.campaign_id === made.id && m.user_id === id(i));
    same(mail.sent.slice().sort(), [2, 4, 5, 6].map(address), "sent to the four the earlier send doesn't hold");
    same([0, 1, 3].map((i) => mine(i).status + ": " + mine(i).note), Array(3).fill("skipped: Already has this notice from another send."), "sent, sending or waiting in the earlier send");
    // Its own batch was "sending" while it was checked, and that did not count against it.
    same(db.tables.email_messages.filter((m) => m.campaign_id === made.id && m.status === "sent").length, 4, "its own lines are not prior delivery");
  `)), T);
  test("removed from the reset: skipped. Added to the reset after approval: not sent in this send, and still offered in the next preview", () => ok(run(`
    wipe(5);
    const made = await start();
    db.tables.approval_pin_reset_members = db.tables.approval_pin_reset_members.filter((m) => m.user_id !== id(2));
    db.tables.approval_pin_reset_members.push({ batch_id: BATCH, user_id: "late-member" }); db.users["late-member"] = { email: "late@members.test" };
    await sendAll(made.id);
    once();
    const gone = db.tables.email_messages.find((m) => m.user_id === id(2));
    same([mail.sent.length, mail.sent.includes("late@members.test"), gone.status, gone.note], [4, false, "skipped", "Not part of this PIN reset."], "only approved members, minus the one removed");
    same(await plan(), { toSend: 1, alreadySet: 0, alreadySent: 4 }, "the late member waits for a send the admin approves");
  `)), T);
  test("a batch with nothing to skip makes no change to anyone", () => ok(run(`
    wipe(26);
    const made = await start();
    await sendAll(made.id);
    once();
    same([mail.sent.length, statuses()], [26, { sent: 26 }], "all 26");
  `)), T);
});

describe("the rule and its wiring (SEEDS-015)", () => {
  test("reasons, in order: not in the reset, has a PIN, has it from another send, otherwise send", () => {
    expect(noticeSkipReason({ inReset: false, hasPinNow: true, inAnotherSend: true })).toBe(NOTICE_SKIP.notInReset);
    expect(noticeSkipReason({ inReset: true, hasPinNow: true, inAnotherSend: true })).toBe(NOTICE_SKIP.hasPin);
    expect(noticeSkipReason({ inReset: true, hasPinNow: false, inAnotherSend: true })).toBe(NOTICE_SKIP.inAnotherSend);
    expect(noticeSkipReason({ inReset: true, hasPinNow: false, inAnotherSend: false })).toBeNull();
  });
  test("the check runs after the lines are picked up and before any is sent, in the one sender every path uses", () => {
    const server = readFileSync("src/lib/email-admin.server.ts", "utf8");
    const batch = server.slice(server.indexOf("export async function sendCampaignBatch"), server.indexOf("export async function", server.indexOf("export async function sendCampaignBatch") + 10));
    const [claim, check, send] = [batch.indexOf('sb.rpc("claim_email_batch"'), batch.indexOf("await pinNoticeSkips("), batch.indexOf("await sesSend(")];
    expect(claim).toBeGreaterThan(0);
    expect(check).toBeGreaterThan(claim);
    expect(send).toBeGreaterThan(check);
    expect(server.match(/sesSend\(/g)?.length).toBe(batch.match(/sesSend\(/g)?.length);
    // The archive's "send to the waiting" button calls the same batch sender.
    const page = readFileSync("src/routes/_authenticated/admin.communication.email.tsx", "utf8");
    expect(page.slice(page.indexOf("const sendWaiting"), page.indexOf("const cancelWaiting"))).toContain("await batch({ data: { campaignId: id } })");
    expect(page.match(/const batch = useServerFn\(sendEmailBatch\);/g)?.length).toBe(2);
  });
});
