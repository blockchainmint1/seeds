import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CutOffRecovery } from "@/components/admin/email/CutOffRecovery";
import { MessageTable, type Msg } from "@/components/admin/email/MessageTable";
import { statusText } from "@/components/admin/email/format";
import { CUT_OFF_LABEL, DUPLICATE_NOTE, RECOVERY_NOTES, REPLACEMENT_CANCELLED_NOTE, STATUS_LABEL, confirmSummary, countsLine, linesNamedIn, restoreAnswer, unsettledLabel } from "./email-admin";
import { EMAIL_CASE_TIMEOUT as T, runEmailCase as run } from "./testing/email-send-harness";

/**
 * SEEDS-020, round 6: recovering from a longer outage. The real send and recovery code against the
 * in-memory data API; synthetic recipients; the mail sender only counts. The database functions
 * these rely on are tested on PostgreSQL in email-campaign-database.test.ts.
 */
const ok = (r: ReturnType<typeof run>) => { expect(r.stderr).toBe(""); expect(r.exitCode).toBe(0); };
const MARKED = JSON.stringify(RECOVERY_NOTES.mark_interrupted);

describe("1. A recovery action changes the emails the admin reviewed, and no others", () => {
  // Two members. The first was picked up 16 minutes ago and never sent. The second was picked up 14 minutes
  // 58 seconds ago, the mail service accepted it, and saving that failed. The admin sees one cut-off email.
  const twoClaims = `
    wipe(2);
    const made = await start();
    const [a, b] = db.tables.email_messages;
    a.status = "sending"; age(a, 16);
    let down = true;
    db.failWrite = (table) => down && table === "email_messages" ? "error" : false;
    const step = await sendCampaignBatch(made.id);
    same([step.sent, step.unconfirmed.length, mail.sent.length], [0, 1, 1], "the second was accepted and couldn't be recorded");
    down = false;
    b.claimed_at = new Date(Date.now() - (15 * MINUTE - 2000)).toISOString();
    const seen = await campaignDetail(made.id);
    same(seen.recovery, { waiting: 0, interrupted: 1, inProgress: 1 }, "one cut off, one in progress");
    const offered = await reviewed(made.id);
    same(offered.map((l) => l.id), [a.id], "the page offers one email");
    // Time passes: the second one crosses 15 minutes before the admin presses the button.
    age(b, 15.1);
  `;
  test("the auditor's case: one email was offered, a second became cut off meanwhile, and only the offered one changes", () => ok(run(`
    ${twoClaims}
    same((await recoverCampaign(made.id, "mark_interrupted", "admin", offered)).changed, 1, "one changed");
    same([a.status, b.status, await eligible()], ["failed", "sending", 1], "the accepted email is untouched and its member is not offered again");
    const again = await start();
    await sendAll(again.id);
    once();
    same([mail.sent.length, accepted(address(0)), accepted(address(1))], [2, 1, 1], "two members, two acceptances");
    // The accepted one is then recorded with its receipt.
    same(await confirmAccepted(made.id, step.unconfirmed, "admin"), { recorded: 1, replacementsCancelled: 0, duplicates: 0, inFlight: 0, unconfirmed: [] }, "recorded");
    same([statuses(), await eligible()], [{ failed: 1, sent: 2 }, 0], "final state");
  `)), T);
  test("the action needs the emails named: without them nothing changes, whatever is cut off", () => ok(run(`
    ${twoClaims}
    await refused(() => recoverCampaign(made.id, "mark_interrupted", "admin"), /Pick the emails first/);
    await refused(() => recoverCampaign(made.id, "record_sent", "admin", []), /Pick the emails first/);
    same(statuses(), { sending: 2 }, "nothing changed");
  `)), T);
  test("the selection changed but the count is the same: refused, and nothing changes", () => ok(run(`
    ${twoClaims}
    // Meanwhile the offered email is settled another way, so the list still has exactly one cut-off email: a different one.
    same((await recoverCampaign(made.id, "record_sent", "admin", offered)).changed, 1, "settled elsewhere");
    same((await campaignDetail(made.id)).recovery, { waiting: 0, interrupted: 1, inProgress: 0 }, "still one cut off: the other email");
    await refused(() => recoverCampaign(made.id, "mark_interrupted", "admin", offered), /no longer all cut off as this list showed/);
    same([a.status, b.status, await eligible()], ["sent", "sending", 0], "the other email was not swept in");
  `)), T);
  test("the same email picked up again since it was shown: refused, even though it is cut off again", () => ok(run(`
    wipe(1);
    const made = await start();
    const [a] = db.tables.email_messages;
    a.status = "sending"; age(a, 40);
    const offered = await reviewed(made.id);
    age(a, 20);                                   // released and picked up again, 20 minutes ago
    await refused(() => recoverCampaign(made.id, "mark_interrupted", "admin", offered), /no longer all cut off/);
    same(a.status, "sending", "unchanged");
    same((await recoverCampaign(made.id, "mark_interrupted", "admin", await reviewed(made.id))).changed, 1, "after looking again it can be marked");
  `)), T);
  test("all or nothing: if one of several reviewed emails has changed, none of them changes", () => ok(run(`
    wipe(3);
    const made = await start();
    for (const m of db.tables.email_messages) { m.status = "sending"; age(m, 16); }
    const offered = await reviewed(made.id);
    db.tables.email_messages[1].status = "sent";
    await refused(() => recoverCampaign(made.id, "mark_interrupted", "admin", offered), /no longer all cut off/);
    same(statuses(), { sending: 2, sent: 1 }, "none changed");
    await refused(() => recoverCampaign("another-send", "mark_interrupted", "admin", offered), /wasn't found/);
  `)), T);
  test("the page sends the ticked emails with the pick-up time shown, and holds back the ones it has a receipt for", () => {
    const page = readFileSync("src/routes/_authenticated/admin.communication.email.tsx", "utf8");
    expect(page).toContain("recover({ data: { campaignId: id, action, lines } })");
    expect(page).toContain("p.cutOff && p.claimedAt && !accepted.some((l) => l.id === p.id)");
    expect(page).not.toMatch(/action: "mark_interrupted" \}/);
    const list = readFileSync("src/components/admin/email/CutOffRecovery.tsx", "utf8");
    expect(list).toContain("const chosen = rows.filter((r) => picked.has(r.id));");
    expect(list).toContain("chosen.map((r) => ({ id: r.id, claimedAt: r.claimedAt }))");
    const fn = readFileSync("src/lib/email-admin.functions.ts", "utf8");
    expect(fn).toContain("lines: z.array(z.object({ id: uuid, claimedAt:");
    expect(fn).not.toMatch(/lineId/);
  });
});

describe("2. A receipt recorded after the email was marked as not sent", () => {
  // One member: accepted, not recorded, later marked as not sent by an admin, and put in a new send.
  const late = `
    wipe(1);
    const made = await start();
    let down = true;
    db.failWrite = (table) => down && table === "email_messages" ? "error" : false;
    const step = await sendCampaignBatch(made.id);
    down = false;
    const original = db.tables.email_messages[0];
    age(original, 16);
    same((await recoverCampaign(made.id, "mark_interrupted", "admin", await reviewed(made.id))).changed, 1, "marked as not sent");
    const again = await start();
    const replacement = db.tables.email_messages[1];
    same([original.status, replacement.status, mail.sent.length], ["failed", "queued", 1], "a replacement is waiting");
    const none = { recorded: 0, replacementsCancelled: 0, duplicates: 0, inFlight: 0, unconfirmed: [] };
  `;
  test("the auditor's case: the replacement is still waiting. The original is recorded, the replacement is cancelled, and no second copy can go out", () => ok(run(`
    ${late}
    const done = await confirmAccepted(made.id, step.unconfirmed, "admin");
    same(done, { ...none, recorded: 1, replacementsCancelled: 1 }, "recorded, and it says what it did to the newer send");
    same([original.status, original.ses_message_id, original.note, replacement.status, replacement.note], ["sent", "ses-1", null, "skipped", ${JSON.stringify(REPLACEMENT_CANCELLED_NOTE)}], "the archive agrees");
    const r = await sendAll(again.id);
    same([mail.sent.length, accepted(address(0)), await eligible()], [1, 1, 0], "one acceptance for one member, and nobody is offered again");
    same([(await campaignDetail(made.id)).counts, (await campaignDetail(again.id)).counts].map((c) => [c.sent, c.failed, c.skipped, c.waiting]), [[1, 0, 0, 0], [0, 0, 1, 0]], "counts");
    // Asking again gives the same answer and changes nothing.
    const writes = db.writes.email_messages ?? 0;
    same(await confirmAccepted(made.id, step.unconfirmed, "admin"), { ...none, recorded: 1, replacementsCancelled: 1 }, "same answer");
    same([original.status, replacement.status, mail.sent.length], ["sent", "skipped", 1], "same state");
  `)), T);
  test("the reconciliation can't be saved: it is reported as not recorded, the receipt is kept, and a retry finishes it", () => ok(run(`
    ${late}
    failRestore = () => true;
    const first = await confirmAccepted(made.id, step.unconfirmed, "admin");
    same([first.recorded, first.unconfirmed.length, original.status, replacement.status], [0, 1, "failed", "queued"], "nothing claimed, nothing changed");
    failRestore = null;
    same(await confirmAccepted(made.id, first.unconfirmed, "admin"), { ...none, recorded: 1, replacementsCancelled: 1 }, "the retry reconciles both");
    await sendAll(again.id);
    same(mail.sent.length, 1, "one acceptance");
  `)), T);
  test("the replacement is being sent right now: nothing is claimed, the receipt is kept, and the retry reports the truth either way", () => ok(run(`
    ${late}
    mail.hold();
    const sending = sendCampaignBatch(again.id);
    await until(() => mail.inFlight === 2);
    const during = await confirmAccepted(made.id, step.unconfirmed, "admin");
    same([during.recorded, during.inFlight, during.unconfirmed.length, original.status], [0, 1, 1, "failed"], "unresolved while the newer email is in flight");
    mail.release();
    await sending;
    same(await confirmAccepted(made.id, during.unconfirmed, "admin"), { ...none, recorded: 1, duplicates: 1 }, "both went out, and it says so");
    same([original.status, original.note, replacement.status, mail.sent.length, await eligible()], ["sent", ${JSON.stringify(DUPLICATE_NOTE)}, "sent", 2, 0], "two copies, both shown as sent, nobody offered again");
    same(await confirmAccepted(made.id, step.unconfirmed, "admin"), { ...none, recorded: 1, duplicates: 1 }, "same answer when asked again");
  `)), T);
  test("the replacement was refused by the mail service: the original is recorded and nobody is offered again", () => ok(run(`
    ${late}
    mail.failFor.add(address(0));
    await sendAll(again.id);
    same(replacement.status, "failed", "the replacement didn't send");
    same(await confirmAccepted(made.id, step.unconfirmed, "admin"), { ...none, recorded: 1 }, "recorded");
    same([original.status, mail.sent.length, await eligible()], ["sent", 1, 0], "one copy, recorded");
  `)), T);
  test("an admin already recorded the cut-off email as sent: the receipt adds the reference and reports it recorded", () => ok(run(`
    wipe(1);
    const made = await start();
    let down = true;
    db.failWrite = (table) => down && table === "email_messages" ? "error" : false;
    const step = await sendCampaignBatch(made.id);
    down = false;
    const line = db.tables.email_messages[0];
    age(line, 16);
    await recoverCampaign(made.id, "record_sent", "admin", await reviewed(made.id));
    same([line.status, line.ses_message_id], ["sent", null], "recorded by the admin");
    same((await confirmAccepted(made.id, step.unconfirmed, "admin")).recorded, 1, "recorded");
    same([line.status, line.ses_message_id, line.note], ["sent", "ses-1", "Cut off while sending. Recorded as sent by an admin."], "reference added");
  `)), T);
  test("a line in a state nobody can explain is never reported as recorded", () => ok(run(`
    wipe(1);
    const made = await start();
    let down = true;
    db.failWrite = (table) => down && table === "email_messages" ? "error" : false;
    const step = await sendCampaignBatch(made.id);
    down = false;
    const line = db.tables.email_messages[0];
    line.status = "skipped"; line.note = "Cancelled by an admin before it was sent.";
    const r = await confirmAccepted(made.id, step.unconfirmed, "admin");
    same([r.recorded, r.unconfirmed.length, line.status], [0, 1, "skipped"], "not recorded, receipt kept, nothing changed");
    line.status = "failed"; line.note = "refused";
    same((await confirmAccepted(made.id, step.unconfirmed, "admin")).recorded, 0, "a genuine failure is not overwritten either");
  `)), T);
  test("only an answer that names the line as sent counts as stored", () => {
    expect(restoreAnswer("recorded")).toEqual({ stored: true, how: "saved" });
    expect(restoreAnswer("recorded_replacement_cancelled")).toEqual({ stored: true, how: "replacement_cancelled" });
    expect(restoreAnswer("recorded_duplicate")).toEqual({ stored: true, how: "duplicate" });
    expect(restoreAnswer("newer_send_in_flight")).toEqual({ stored: false, why: "in_flight" });
    for (const other of ["conflict", "", null, undefined, true, 1, "sent"]) expect(restoreAnswer(other)).toEqual({ stored: false, why: "unexplained" });
  });
  test("what the page says never calls an unrecorded email recorded", () => {
    const none = { recorded: 0, replacementsCancelled: 0, duplicates: 0, inFlight: 0, unconfirmed: [] };
    expect(confirmSummary({ ...none, recorded: 8 })).toEqual({ text: "8 recorded as sent.", unresolved: false });
    expect(confirmSummary({ ...none, recorded: 1, replacementsCancelled: 1 }).text).toBe("1 recorded as sent. 1 of those was also waiting in a newer send; that waiting email was cancelled, so nobody gets a second copy.");
    expect(confirmSummary({ ...none, recorded: 1, duplicates: 1 }).text).toMatch(/that person has two copies\. Both are shown as sent\./);
    const left = confirmSummary({ ...none, unconfirmed: [{ id: "x", receipt: "y" }] });
    expect(left).toEqual({ text: "0 recorded as sent. 1 still isn't recorded as sent and stays listed here. Try again in a minute.", unresolved: true });
    expect(confirmSummary({ ...none, inFlight: 1, unconfirmed: [{ id: "x", receipt: "y" }] }).text).toMatch(/a newer send is emailing the same person right now; try again when it has finished\.$/);
  });
});

describe("3. The page that held the receipts is closed", () => {
  // Ten picked up; the mail service accepted eight; saving failed, and so did putting the other two back to waiting.
  // The order they were picked up in is not the order the archive lists them in.
  const closedTab = `
    wipe(10);
    const made = await start();
    const order = [7, 2, 9, 0, 5, 3, 8, 1, 6, 4];
    db.tables.email_messages.forEach((m, i) => { m.to_email = "r" + order[i] + "@members.test"; });
    let down = false;
    db.failWrite = (table) => down && table === "email_messages" ? "error" : false;
    const claim = db.rpc; db.rpc = (name, args) => { const r = claim(name, args); if (name === "claim_email_batch") down = true; return r; };
    const step = await sendCampaignBatch(made.id);
    same([step.unconfirmed.length, mail.sent.length, statuses()], [8, 8, { sending: 10 }], "8 accepted, none recorded, all ten still in progress");
    down = false; db.rpc = claim;
    const acceptedIds = step.unconfirmed.map((u) => u.id);
    // The tab is closed: from here on only the server log and the archive are used. Neither the receipts nor the ids above.
    const log = logs.filter((l) => l.includes("ACCEPTED BY THE MAIL SERVICE BUT NOT RECORDED")).join("\\n");
    for (const m of db.tables.email_messages) age(m, 16);
    const detail = await campaignDetail(made.id);
    const cutOff = detail.people.filter((p) => p.cutOff).map((p) => ({ id: p.id, toEmail: p.toEmail, toName: p.toName, claimedAt: p.claimedAt }));
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { CutOffRecovery } = await import("./src/components/admin/email/CutOffRecovery.tsx");
    const { MessageTable } = await import("./src/components/admin/email/MessageTable.tsx");
    const { linesNamedIn } = await import("./src/lib/email-admin.ts");
  `;
  test("the log names eight lines and holds no address and no receipt; the archive shows all ten references", () => ok(run(`
    ${closedTab}
    same(log.split("\\n").length, 8, "eight log lines");
    const signatures = step.unconfirmed.map((u) => u.receipt.slice(u.receipt.lastIndexOf(".") + 1));
    same([/@/.test(log), step.unconfirmed.some((u) => log.includes(u.receipt)), signatures.some((sig) => sig.length !== 64 || log.includes(sig)), acceptedIds.every((id) => log.includes(id))], [false, false, false, true], "no address, no receipt and no signature; every line reference");
    const list = renderToStaticMarkup(createElement(CutOffRecovery, { rows: cutOff, busy: false, onResolve() {} }));
    const table = renderToStaticMarkup(createElement(MessageTable, { rows: detail.people, showWhat: false }));
    same([cutOff.length, acceptedIds.filter((id) => list.includes(id)).length, acceptedIds.filter((id) => table.includes(id)).length], [10, 8, 8], "all eight logged references are on the page, in the list and in the table");
    same((list.match(/type="checkbox"/g) ?? []).length, 10, "one tick box per cut-off email");
    same((list.match(/checked=""/g) ?? []).length, 0, "nothing is ticked for the admin");
    same([list.includes("Record the 0 ticked as sent"), (list.match(/<button[^>]*disabled=""[^>]*>(Record|Mark) the 0 ticked/g) ?? []).length], [true, 2], "both actions are off until something is ticked");
    // The accepted ones are not the first eight in the archive's order.
    const positions = detail.people.map((p, i) => acceptedIds.includes(p.id) ? i + 1 : 0).filter(Boolean);
    same(positions.join(",") !== "1,2,3,4,5,6,7,8", true, "order differs from the archive's");
  `)), T);
  test("pasting the log ticks the eight; they are recorded, the other two are marked and sent once: ten unique acceptances", () => ok(run(`
    ${closedTab}
    const named = linesNamedIn("12:01:07 app[1] " + log + "\\nunrelated 11111111-2222-4333-8444-555555555555", cutOff.map((r) => r.id));
    same([named.length, [...named].sort().join() === [...acceptedIds].sort().join()], [8, true], "the pasted log picks exactly the eight accepted emails");
    // What the list then shows and submits: the eight ticked, with the pick-up time shown.
    const ticked = renderToStaticMarkup(createElement(CutOffRecovery, { rows: cutOff, busy: false, onResolve() {}, initialSelected: named }));
    same([(ticked.match(/checked=""/g) ?? []).length, ticked.includes("Record the 8 ticked as sent"), ticked.includes("8 of 10 ticked")], [8, true, true], "eight ticked");
    const lines = cutOff.filter((r) => named.includes(r.id)).map((r) => ({ id: r.id, claimedAt: r.claimedAt }));
    same((await recoverCampaign(made.id, "record_sent", "admin", lines)).changed, 8, "eight recorded as sent");
    const after = await campaignDetail(made.id);
    same([after.counts.sent, after.counts.failed, after.recovery], [8, 0, { waiting: 0, interrupted: 2, inProgress: 0 }], "the archive: 8 sent, 2 cut off, none failed");
    same((await recoverCampaign(made.id, "mark_interrupted", "admin", await reviewed(made.id))).changed, 2, "the two never sent are marked");
    same(await eligible(), 2, "only those two are offered");
    const again = await start();
    await sendAll(again.id);
    once();
    const end = [await campaignDetail(made.id), await campaignDetail(again.id)].map((d) => [d.counts.total, d.counts.sent, d.counts.failed, d.counts.sending]);
    same([mail.sent.length, new Set(mail.sent).size, end, await eligible()], [10, 10, [[10, 8, 2, 0], [2, 2, 0, 0]], 0], "ten members, ten unique acceptances, counts that add up");
  `)), T);
  test("reading a pasted log: only references that are in the list are picked, whatever surrounds them", () => {
    const ids = ["0b0e7a52-1f4c-4f8e-9d3a-000000000001", "0b0e7a52-1f4c-4f8e-9d3a-000000000002", "0b0e7a52-1f4c-4f8e-9d3a-000000000003"];
    const log = `[email-admin] ACCEPTED BY THE MAIL SERVICE BUT NOT RECORDED {"campaign":"9f9e7a52-1f4c-4f8e-9d3a-00000000000a","line":"${ids[2].toUpperCase()}","reference":"ref-1"}\n… line: '${ids[0]}', …`;
    expect(linesNamedIn(log, ids)).toEqual([ids[0], ids[2]]);
    expect(linesNamedIn("", ids)).toEqual([]);
    expect(linesNamedIn("0b0e7a52-1f4c-4f8e-9d3a-00000000000", ids)).toEqual([]);
    // Not the middle of a longer reference.
    expect(linesNamedIn(ids[0] + "a " + "f" + ids[1], ids)).toEqual([]);
    expect(linesNamedIn(`line=${ids[1]},`, ids)).toEqual([ids[1]]);
  });
});

describe("4. A failure, an email being sent now and a cut-off email are shown as three different things", () => {
  const row = (over: Partial<Msg>): Msg => ({ id: "0b0e7a52-1f4c-4f8e-9d3a-000000000001", toEmail: "one@members.test", toName: null, what: "", subject: "Notice", status: "sent", note: null, at: "2026-12-26T10:00:00.000Z", clicks: 0, lastClickedAt: null, ...over });
  test("the words", () => {
    expect(STATUS_LABEL.failed).toBe("Didn't send");
    expect(STATUS_LABEL.sending).toBe("Being sent now");
    expect(CUT_OFF_LABEL).toBe("Cut off: outcome not known");
    expect(statusText({ status: "sending" })).toBe("Being sent now");
    expect(statusText({ status: "sending", cutOff: true })).toBe("Cut off: outcome not known");
    expect(statusText({ status: "failed" })).toBe("Didn't send");
    for (const label of [STATUS_LABEL.sending, CUT_OFF_LABEL]) expect(label).not.toMatch(/didn't send|failed|not sent/i);
  });
  test("the line under a send's title: failures are confirmed failures only", () => {
    const counts = { total: 10, sent: 5, failed: 1, skipped: 0, waiting: 0, sending: 4 };
    expect(countsLine(counts, { waiting: 0, interrupted: 1, inProgress: 3 })).toBe("10 on this email: 5 sent, 1 didn't send, 0 left out or cancelled, 0 waiting, 3 being sent now, 1 with outcome not known.");
    expect(countsLine({ ...counts, sent: 9, sending: 0 }, { waiting: 0, interrupted: 0, inProgress: 0 })).toBe("10 on this email: 9 sent, 1 didn't send, 0 left out or cancelled, 0 waiting.");
  });
  test("the list of sends: its own column for what isn't settled", () => {
    expect(unsettledLabel({ interrupted: 0, inProgress: 2 })).toBe("2 being sent now");
    expect(unsettledLabel({ interrupted: 1, inProgress: 2 })).toBe("2 being sent now · 1 outcome not known");
    expect(unsettledLabel({ interrupted: 0, inProgress: 0 })).toBe("—");
    const page = readFileSync("src/routes/_authenticated/admin.communication.email.tsx", "utf8");
    expect(page).toContain('"Sent", "Didn\'t send", "Waiting", "Not settled", "Clicks"');
    expect(page).toContain('{c.failed}</td>');
    expect(page).not.toMatch(/c\.failed \+ c\.interrupted/);
    expect(page).toContain("{unsettledLabel(c)}");
    expect(page).toContain("{countsLine(c.counts, c.recovery)}");
  });
  test("the table: a cut-off or in-progress email is not in the failure colour and carries its reference; a settled one doesn't", () => {
    const html = renderToStaticMarkup(createElement(MessageTable, { showWhat: false, rows: [
      row({ id: "0b0e7a52-1f4c-4f8e-9d3a-000000000001", status: "sending", cutOff: true }),
      row({ id: "0b0e7a52-1f4c-4f8e-9d3a-000000000002", status: "sending", cutOff: false }),
      row({ id: "0b0e7a52-1f4c-4f8e-9d3a-000000000003", status: "failed" }),
      row({ id: "0b0e7a52-1f4c-4f8e-9d3a-000000000004", status: "sent" }),
    ] }));
    const cells = html.match(/<td class="px-3 py-2 text-xs text-[a-z-]+"[^>]*>.*?<\/td>/g) ?? [];
    const status = cells.filter((c) => /Cut off|Being sent|Didn&#x27;t send|>Sent/.test(c));
    expect(status.map((c) => [/text-destructive/.test(c), /text-warn/.test(c), /Ref 0b0e7a52/.test(c)])).toEqual([[false, true, true], [false, true, true], [true, false, false], [false, false, false]]);
    expect(html).toContain("Cut off: outcome not known");
    expect(html).toContain("Being sent now");
    expect(html).not.toContain("Record as sent");
  });
  test("the recovery list says the outcome isn't known and what each choice means", () => {
    const html = renderToStaticMarkup(createElement(CutOffRecovery, { busy: false, onResolve() {}, rows: [{ id: "0b0e7a52-1f4c-4f8e-9d3a-000000000001", toEmail: "one@members.test", toName: null, claimedAt: "2026-12-26T10:00:00.000Z" }] }));
    for (const words of ["Seeds doesn&#x27;t know whether this email went out", "0b0e7a52-1f4c-4f8e-9d3a-000000000001", "Only the ticked emails change, and only if they are still as shown here", "ACCEPTED BY THE MAIL SERVICE BUT NOT RECORDED"]) expect(html).toContain(words);
  });
  test("the summary numbers come from the database with the same 15-minute line (migration 0291)", () => {
    const sql = readFileSync("drizzle/migrations/0291_email_recovery_reviewed.sql", "utf8");
    expect(sql).toContain("count(*) FILTER (WHERE m.status = 'sending' AND m.claimed_at <= clock_timestamp() - interval '15 minutes')");
    expect(sql).toContain("count(*) FILTER (WHERE m.status = 'sending' AND m.claimed_at > clock_timestamp() - interval '15 minutes')");
    expect(readFileSync("src/lib/email-admin.server.ts", "utf8")).toContain("inProgress: n(s?.in_progress)");
  });
});
