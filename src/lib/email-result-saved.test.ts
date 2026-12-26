import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { outcomeStored, RECOVERY_NOTES, SEND_STOPPED } from "./email-admin";
import { EMAIL_CASE_TIMEOUT as T, runEmailCase as run } from "./testing/email-send-harness";

/**
 * SEEDS-020: an email the mail service accepted counts as sent only once that is saved. The real
 * batch sender and recovery code against the in-memory data API, with writes made to fail;
 * synthetic recipients; the mail sender only counts. Writes are retried, the email never is.
 */
const ok = (r: ReturnType<typeof run>) => { expect(r.stderr).toBe(""); expect(r.exitCode).toBe(0); };
const MARKED = RECOVERY_NOTES.mark_interrupted;

describe("a write that fails once after the mail service accepted the email (SEEDS-020)", () => {
  test("the auditor's case: the first write of 'sent' errors. One acceptance, one sent line, no renewed eligibility, nothing to recover", () => ok(run(`
    wipe(1);
    const made = await start();
    let failed = 0;
    db.failWrite = (table, patch) => (table === "email_messages" && patch.status === "sent" && !failed++) ? "error" : false;
    same(await sendCampaignBatch(made.id), { sent: 1, failed: 0, skipped: 0, left: 0, unconfirmed: [], unanswered: 0, stopped: null }, "reported as sent only because it was saved");
    const line = db.tables.email_messages[0];
    same([failed > 0, mail.sent.length, line.status, line.ses_message_id, (await campaignDetail(made.id)).counts.sent, await eligible()], [true, 1, "sent", "ses-1", 1, 0], "one acceptance, one sent line");
    // 16 minutes later there is nothing cut off to mark, and no new send can include this person.
    line.claimed_at = new Date(Date.now() - 16 * MINUTE).toISOString();
    same([(await campaignDetail(made.id)).recovery, (await reviewed(made.id)).length], [{ waiting: 0, interrupted: 0, inProgress: 0 }, 0], "nothing to recover");
    await refused(() => recoverCampaign(made.id, "mark_interrupted", "admin", shown(line)), /no longer all cut off/);
    same(line.status, "sent", "and naming the line anyway changes nothing");
    await refused(start, /Nobody is in that group yet/);
    same(mail.sent.length, 1, "still one acceptance");
  `)), T);
  test("the write was applied but its answer was lost: the stored line is read, not written again blindly, and it counts once", () => ok(run(`
    wipe(1);
    const made = await start();
    let lost = 0;
    db.failWrite = (table, patch) => (table === "email_messages" && patch.status === "sent" && !lost++) ? "lost" : false;
    const before = db.writes.email_messages ?? 0;
    same(await sendCampaignBatch(made.id), { sent: 1, failed: 0, skipped: 0, left: 0, unconfirmed: [], unanswered: 0, stopped: null }, "sent");
    same([(db.writes.email_messages ?? 0) - before, mail.sent.length, statuses(), await eligible()], [1, 1, { sent: 1 }, 0], "one write, one acceptance, one sent line");
  `)), T);
  test("the line was marked 'not sent' in flight and the write that puts the success back fails once: it is retried and the success stands", () => ok(run(`
    wipe(1);
    const made = await start();
    mail.hold();
    const sending = sendCampaignBatch(made.id);
    await until(() => mail.inFlight === 1);
    const line = db.tables.email_messages[0];
    line.status = "failed"; line.note = ${JSON.stringify(MARKED)};
    failRestore = (n) => n === 1;
    mail.release();
    same(await sending, { sent: 1, failed: 0, skipped: 0, left: 0, unconfirmed: [], unanswered: 0, stopped: null }, "sent");
    same([restores, line.status, line.note, mail.sent.length, await eligible()], [2, "sent", null, 1, 0], "the fallback failed once, then saved");
  `)), T);
  test("a refusal by the mail service whose result can't be saved at first is still recorded as not sent", () => ok(run(`
    wipe(2); mail.failFor.add(address(1));
    const made = await start();
    let failed = 0;
    db.failWrite = (table, patch) => (table === "email_messages" && patch.status === "failed" && !failed++) ? "error" : false;
    const r = await sendCampaignBatch(made.id);
    same([r.sent, r.failed, r.stopped, statuses(), await eligible()], [1, 1, null, { sent: 1, failed: 1 }, 1], "one sent, one failed and offered again");
  `)), T);
});

describe("results can't be saved at all for a while (SEEDS-020)", () => {
  const outage = `
    wipe(10);
    const made = await start();
    // Writes to the message lines fail from the moment the first email is handed to the mail service.
    let down = false;
    db.failWrite = (table) => down && table === "email_messages" ? "error" : false;
    const claim = db.rpc; db.rpc = (name, args) => { const r = claim(name, args); if (name === "claim_email_batch") down = true; return r; };
    const step = await sendCampaignBatch(made.id);
    const acceptedLines = step.unconfirmed.map((u) => u.id).sort();
  `;
  test("the step stops, reports nothing as sent, names the accepted emails, and no new delivery is possible meanwhile", () => ok(run(`
    ${outage}
    same([step.sent, step.failed, step.skipped, step.unconfirmed.length, step.stopped], [0, 0, 0, 8, ${JSON.stringify(SEND_STOPPED)}], "8 accepted but not recorded; the step stopped before the last 2");
    same([mail.sent.length, statuses()], [8, { sending: 10 }], "8 acceptances; every line still 'in progress'");
    // Nothing can make these people eligible again yet, and a new send finds nobody.
    same(await eligible(), 0, "nobody is offered");
    await refused(start, /Nobody is in that group yet/);
    same((await reviewed(made.id)).length, 0, "nothing is offered as cut off yet");
    await refused(() => recoverCampaign(made.id, "mark_interrupted", "admin", stuck()), /picked up less than 15 minutes ago/);
    // Carrying on while still down sends nothing more: there is nothing waiting to pick up.
    same([(await sendCampaignBatch(made.id)).sent, mail.sent.length], [0, 8], "no further email");
  `)), T);
  test("when saving works again the accepted emails are recorded as sent with their receipts; the two never tried are sent once", () => ok(run(`
    ${outage}
    // Still down: recording is tried and reported as not done.
    const still = await confirmAccepted(made.id, step.unconfirmed, "admin");
    same([still.recorded, still.unconfirmed.length, statuses()], [0, 8, { sending: 10 }], "still unresolved, and it says so");
    down = false; db.rpc = claim;
    const done = await confirmAccepted(made.id, step.unconfirmed, "admin");
    same([done.recorded, done.unconfirmed.length, statuses()], [8, 0, { sent: 8, sending: 2 }], "the 8 are recorded as sent");
    same(db.tables.email_messages.filter((m) => m.status === "sent").every((m) => /^ses-\\d+$/.test(m.ses_message_id)), true, "each with the mail service's reference");
    same((await confirmAccepted(made.id, step.unconfirmed, "admin")).recorded, 8, "recording again changes nothing");
    // The two that were picked up but never tried: cut off after 15 minutes, marked by the admin, sent in a new send.
    for (const m of db.tables.email_messages) if (m.status === "sending") m.claimed_at = new Date(Date.now() - 16 * MINUTE).toISOString();
    same([(await recoverCampaign(made.id, "mark_interrupted", "admin", await reviewed(made.id))).changed, await eligible()], [2, 2], "only the two never sent are offered again");
    const again = await start();
    await sendAll(again.id);
    once();
    same([mail.sent.length, await eligible()], [10, 0], "ten people, ten acceptances");
  `)), T);
  test("if the page with the receipts is gone: each accepted line can be recorded as sent from the archive, and only then are the rest marked", () => ok(run(`
    ${outage}
    down = false; db.rpc = claim;
    const first = db.tables.email_messages.find((m) => m.id === acceptedLines[0]);
    await refused(() => recoverCampaign(made.id, "record_sent", "admin", shown(first)), /picked up less than 15 minutes ago/);
    for (const m of db.tables.email_messages) age(m, 16);
    const detail = await campaignDetail(made.id);
    same([detail.recovery, detail.people.filter((p) => p.cutOff).length], [{ waiting: 0, interrupted: 10, inProgress: 0 }, 10], "all ten show as cut off");
    await refused(() => recoverCampaign(made.id, "record_sent", "admin"), /Pick the emails first/);
    const offered = await reviewed(made.id);
    same((await recoverCampaign(made.id, "record_sent", "admin", offered.filter((l) => acceptedLines.includes(l.id)))).changed, 8, "the eight chosen are recorded");
    await refused(() => recoverCampaign(made.id, "record_sent", "admin", offered.filter((l) => l.id === first.id)), /no longer all cut off/);
    same([statuses(), first.note], [{ sent: 8, sending: 2 }, "Cut off while sending. Recorded as sent by an admin."], "8 sent by the admin's decision");
    same([(await recoverCampaign(made.id, "mark_interrupted", "admin", await reviewed(made.id))).changed, await eligible()], [2, 2], "the rest marked as not sent");
    const again = await start();
    await sendAll(again.id);
    once();
    same(mail.sent.length, 10, "ten people, ten acceptances");
  `)), T);
  test("a receipt only records the line it was issued for", () => ok(run(`
    ${outage}
    down = false; db.rpc = claim;
    const [a, b] = step.unconfirmed;
    await refused(() => confirmAccepted(made.id, [{ id: a.id, receipt: b.receipt }], "admin"), /receipt isn't valid/);
    await refused(() => confirmAccepted(made.id, [{ id: a.id, receipt: a.receipt.slice(0, -1) + (a.receipt.endsWith("0") ? "1" : "0") }], "admin"), /receipt isn't valid/);
    await refused(() => confirmAccepted(made.id, [{ id: a.id, receipt: "made-up" }], "admin"), /receipt isn't valid/);
    db.tables.email_campaigns.push({ id: "another-send", audience: "everyone", created_at: new Date().toISOString() });
    await refused(() => confirmAccepted("another-send", [a], "admin"), /isn't part of this email/);
    same(statuses(), { sending: 10 }, "nothing changed");
  `)), T);
  test("reads fail too: the step still stops, still names what was accepted, and never reports it as sent", () => ok(run(`
    wipe(3);
    const made = await start();
    let down = false;
    db.failWrite = (table) => down && table === "email_messages" ? "error" : false;
    db.failRead = (table) => down && table === "email_messages";
    const claim = db.rpc; db.rpc = (name, args) => { const r = claim(name, args); if (name === "claim_email_batch") down = true; return r; };
    const step = await sendCampaignBatch(made.id);
    same([step.sent, step.unconfirmed.length, !!step.stopped, mail.sent.length], [0, 3, true, 3], "3 accepted, none reported as sent");
    down = false;
    same([(await confirmAccepted(made.id, step.unconfirmed, "admin")).recorded, statuses(), await eligible()], [3, { sent: 3 }, 0], "reconciled once reads and writes work");
  `)), T);
});

describe("the rule and its wiring (SEEDS-020)", () => {
  test("what the stored line says after a write with no answer", () => {
    const sent = { status: "sent" as const, ses_message_id: "ref-1" };
    expect(outcomeStored(sent, { status: "sent", note: null, ses_message_id: "ref-1" })).toBe("saved");
    expect(outcomeStored(sent, { status: "sending", note: null, ses_message_id: null })).toBe("retry");
    expect(outcomeStored(sent, null)).toBe("retry");
    expect(outcomeStored(sent, { status: "failed", note: MARKED, ses_message_id: null })).toBe("restore");
    // Sent under a different reference, or failed for another reason: not this result, and not something to overwrite.
    expect(outcomeStored(sent, { status: "sent", note: null, ses_message_id: "ref-2" })).toBe("moved_on");
    expect(outcomeStored(sent, { status: "failed", note: "The mail service refused it.", ses_message_id: null })).toBe("moved_on");
    const failed = { status: "failed" as const, note: "The mail service refused it." };
    expect(outcomeStored(failed, { status: "failed", note: failed.note, ses_message_id: null })).toBe("saved");
    expect(outcomeStored(failed, { status: "failed", note: MARKED, ses_message_id: null })).toBe("moved_on");
  });
  test("an email is counted as sent only after its result is saved, and the email itself is sent from one place, once per line", () => {
    const server = readFileSync("src/lib/email-admin.server.ts", "utf8");
    const batch = server.slice(server.indexOf("export async function sendCampaignBatch"), server.indexOf("const SAVE_RETRY_MS"));
    expect(batch).toContain('const result = await recordOutcome(sb, m.id, { status: "sent", ses_message_id: accepted.messageId });\n    if (result.stored) {\n      out.sent++;');
    expect(batch.match(/out\.sent\+\+/g)?.length).toBe(1);
    // A failure or a skip is counted only once saved, too.
    expect(batch).toContain('if ((await recordOutcome(sb, m.id, { status: what, note })).stored) { out[what]++; return; }');
    expect(batch.match(/await sesSend\(/g)?.length).toBe(1);
    const save = server.slice(server.indexOf("async function recordOutcome"), server.indexOf("function acceptReceipt"));
    expect(save).not.toMatch(/sesSend/);
    // One plain write, checked by the rows it changed. Putting a success back is the database's job, and its answer decides.
    expect(save.match(/\.update\(/g)?.length).toBe(1);
    expect(save.match(/\.select\("id"\)/g)?.length).toBe(1);
    expect(save).toContain("return restoreAnswer(back.data);");
    expect(save).not.toMatch(/return true|return "saved"/);
    // The page keeps the accepted-but-unrecorded lines in front of the admin, and drops a receipt only for what the server still lists.
    const page = readFileSync("src/routes/_authenticated/admin.communication.email.tsx", "utf8");
    for (const words of ["accepted by the mail service, but Seeds couldn't record that", "Record the ${accepted.length} as sent", "writeUnconfirmed(id, r.unconfirmed)", "confirmSummary(r)", "addUnconfirmed(c.id, r.unconfirmed)", "addUnconfirmed(id, r.unconfirmed)"]) expect(page).toContain(words);
  });
});
