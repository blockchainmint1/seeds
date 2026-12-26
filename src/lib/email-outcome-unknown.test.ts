import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CutOffRecovery } from "@/components/admin/email/CutOffRecovery";
import { statusText } from "@/components/admin/email/format";
import { SEND_UNANSWERED, UNANSWERED_LABEL, campaignRecovery, outcomeNotKnown, outcomeUnknown } from "./email-admin";
import { MailError, REFUSED_NOTE, UNKNOWN_NOTES, mailOutcome, statusProblem, unknownNote } from "./email/mail-outcome";
import { EMAIL_CASE_TIMEOUT as T, runEmailCase as run } from "./testing/email-send-harness";

/**
 * SEEDS-020, round 7: a mail service that takes an email and gives no clear answer. Such an email is
 * neither a failure nor a success. The cases marked "real mail client" run ses.server.ts unchanged
 * (request builder, signing, its 10-second limit) against a mail sink on 127.0.0.1; only the transport
 * is redirected. Synthetic recipients; nothing leaves this machine.
 */
const ok = (r: ReturnType<typeof run>) => { expect(r.stderr).toBe(""); expect(r.exitCode).toBe(0); };
const real = { realMail: true };

describe("the auditor's three-member experiment, real mail client", () => {
  test("accepted with the answer held 12 seconds, refused, and normal: one unresolved, one failed, one sent; only the refused member is offered again; three unique acceptances at the end", () => ok(run(`
    wipe(3);
    sink.plan(address(0), "accept-then-wait"); sink.plan(address(1), "refuse");
    const made = await start();
    const began = Date.now();
    const step = await sendCampaignBatch(made.id);
    const took = Date.now() - began;
    same([took > 9500 && took < 11500, step.sent, step.failed, step.unanswered, step.unconfirmed.length, step.stopped], [true, 1, 1, 1, 0, ${JSON.stringify(SEND_UNANSWERED)}], "one confirmed success, one confirmed failure, one unresolved, and a warning");
    const [late, refusedLine, normal] = db.tables.email_messages;
    same([late.status, late.note, !!late.outcome_unknown_at, refusedLine.status, refusedLine.note, normal.status], ["sending", ${JSON.stringify(UNKNOWN_NOTES.timeout)}, true, "failed", ${JSON.stringify(REFUSED_NOTE)}, "sent"], "stored as three different things");
    same([sink.accepted.length, accepted(address(0)), accepted(address(1)), accepted(address(2))], [2, 1, 0, 1], "the sink took two");
    // Summary, detail, preview and recovery list agree.
    const detail = await campaignDetail(made.id);
    same([detail.counts.sent, detail.counts.failed, detail.recovery], [1, 1, { waiting: 0, interrupted: 1, inProgress: 0 }], "one sent, one didn't send, one with outcome not known");
    const offered = await reviewed(made.id);
    same(offered.map((l) => l.id), [late.id], "the recovery list offers the unresolved email, straight away");
    const next = (await pinNoticeFor(BATCH)).plan.recipients;
    same([next.length, JSON.stringify(next).includes(id(1)), JSON.stringify(next).includes(id(0))], [1, true, false], "only the refused member is in the next preview");
    // The ordinary retry.
    sink.plan(address(1), "ok");
    const again = await start();
    const second = await sendAll(again.id);
    same([second.sent, sink.accepted.length, accepted(address(0)), accepted(address(1))], [1, 3, 1, 1], "the retry reaches the refused member only");
    // The delayed acceptance is reconciled: the admin found it at the mail service and records it.
    same((await recoverCampaign(made.id, "record_sent", "admin", offered)).changed, 1, "recorded as sent");
    once();
    const sentLines = db.tables.email_messages.filter((m) => m.status === "sent").length;
    same([sink.accepted.length, new Set(sink.accepted).size, sentLines, await eligible(), (await campaignDetail(made.id)).recovery.interrupted], [3, 3, 3, 0, 0], "three unique acceptances, three recorded successes, nobody eligible");
  `, real)), T);
  test("before acceptance and after it look the same to Seeds, and the admin can settle each either way", () => ok(run(`
    wipe(2);
    sink.plan(address(0), "wait");            // never taken: the mail service hangs before accepting
    sink.dropAnswerFor.add(address(1));       // taken, and the answer is lost on the way back
    const made = await start();
    const step = await sendCampaignBatch(made.id);
    same([step.sent, step.failed, step.unanswered, !!step.stopped, sink.accepted.length, accepted(address(1))], [0, 0, 2, true, 1, 1], "two unresolved, neither a failure");
    const [never, lost] = db.tables.email_messages;
    same([never.status, never.note, lost.status, lost.note], ["sending", ${JSON.stringify(UNKNOWN_NOTES.timeout)}, "sending", ${JSON.stringify(UNKNOWN_NOTES.connection)}], "each says what was seen");
    same([await eligible(), (await campaignDetail(made.id)).recovery], [0, { waiting: 0, interrupted: 2, inProgress: 0 }], "nobody is offered again until an admin decides");
    await refused(start, /Nobody is in that group yet/);
    // The admin checks the mail service: the second went out, the first did not.
    const offered = await reviewed(made.id);
    same((await recoverCampaign(made.id, "record_sent", "admin", offered.filter((l) => l.id === lost.id))).changed, 1, "recorded as sent");
    same((await recoverCampaign(made.id, "mark_interrupted", "admin", offered.filter((l) => l.id === never.id))).changed, 1, "marked as not sent");
    same(await eligible(), 1, "only the one that didn't go out is offered");
    sink.plan(address(0), "ok");
    const again = await start();
    await sendAll(again.id);
    once();
    same([sink.accepted.length, new Set(sink.accepted).size, await eligible(), db.tables.email_messages.filter((m) => m.status === "sent").length], [2, 2, 0, 2], "two members, two acceptances, two recorded");
  `, real)), T);
  test("an error of the mail service's own, an answer that can't be read, and an acceptance with no reference are unresolved too; a 4xx is a refusal", () => ok(run(`
    wipe(4);
    sink.plan(address(0), "error-503"); sink.plan(address(1), "garbage"); sink.plan(address(2), "no-id"); sink.plan(address(3), "refuse");
    const made = await start();
    const step = await sendCampaignBatch(made.id);
    same([step.sent, step.failed, step.unanswered], [0, 1, 3], "three unresolved, one refused");
    same(db.tables.email_messages.map((m) => [m.status, m.note]), [["sending", ${JSON.stringify(UNKNOWN_NOTES.server_error)}], ["sending", ${JSON.stringify(UNKNOWN_NOTES.unreadable)}], ["sending", ${JSON.stringify(UNKNOWN_NOTES.unreadable)}], ["failed", ${JSON.stringify(REFUSED_NOTE)}]], "notes");
    same([sink.accepted.length, await eligible()], [2, 1], "two were taken by the sink; only the refused member is offered again");
  `, real)), T);
  test("the mail client names each kind of failure", () => ok(run(`
    const { sesSend } = await import("./src/lib/email/ses.server.ts");
    const message = { from: "Seeds <hello@seeds.test>", to: "one@members.test", subject: "s", html: "<p>h</p>", text: "t" };
    const kind = async (stub) => { globalThis.fetch = stub; try { await sesSend(message); return "accepted"; } catch (e) { return e.name + ":" + e.problem + ":" + e.outcome; } };
    const answer = (status, body) => async () => new Response(body, { status });
    const named = (name) => async () => { const e = new Error("x"); e.name = name; throw e; };
    same(await kind(answer(200, JSON.stringify({ MessageId: "m-1" }))), "accepted", "200 with a reference");
    for (const status of [400, 403, 404, 429]) same(await kind(answer(status, JSON.stringify({ message: "no" }))), "MailError:refused:refused", "a " + status + " is a refusal");
    for (const status of [500, 502, 503, 504]) same(await kind(answer(status, "upstream")), "MailError:server_error:unknown", "a " + status + " is not known");
    same(await kind(answer(302, "")), "MailError:server_error:unknown", "anything else that isn't a yes or a 4xx");
    same(await kind(answer(200, "<html>")), "MailError:unreadable:unknown", "a yes that can't be read");
    same(await kind(answer(200, "{}")), "MailError:unreadable:unknown", "a yes with no reference");
    same(await kind(answer(200, "")), "MailError:unreadable:unknown", "an empty yes");
    same(await kind(named("TimeoutError")), "MailError:timeout:unknown", "no answer in time");
    same(await kind(named("AbortError")), "MailError:timeout:unknown", "aborted");
    same(await kind(async () => { throw new TypeError("fetch failed"); }), "MailError:connection:unknown", "the connection failed");
    same(await kind(async () => ({ ok: true, status: 200, text: async () => { throw new TypeError("terminated"); } })), "MailError:connection:unknown", "a yes whose body is cut off");
    same(await kind(async () => ({ ok: false, status: 400, text: async () => { throw new TypeError("terminated"); } })), "MailError:refused:refused", "a no whose body is cut off is still a no");
    delete process.env.AWS_SES_REGION;
    let asked = 0;
    same([await kind(async () => { asked++; return new Response("{}"); }), asked], ["MailError:not_configured:refused", 0], "not set up: nothing left this server");
  `, real)), T);
});

describe("the send after an unclear answer (mock mail)", () => {
  test("the step stops after that group, nobody else is emailed, the rest go back to waiting, and carrying on reaches each of them once", () => ok(run(`
    wipe(20); mail.lateFor.add(address(3));
    const made = await start();
    const step = await sendCampaignBatch(made.id);
    same([step.sent, step.failed, step.unanswered, step.left, step.stopped, mail.sent.length], [7, 0, 1, 12, ${JSON.stringify(SEND_UNANSWERED)}, 8], "the first group of 8 only");
    same(statuses(), { sent: 7, sending: 1, queued: 12 }, "the other 12 are waiting again");
    mail.lateFor.clear();
    const rest = await sendAll(made.id);
    once();
    same([rest.left, mail.sent.length, statuses(), await eligible()], [0, 20, { sent: 19, sending: 1 }, 0], "20 members, 20 acceptances, one still to be settled, nobody offered again");
    const detail = await campaignDetail(made.id);
    const row = detail.people.find((p) => p.unanswered);
    same([detail.recovery, row.cutOff, row.status, row.note], [{ waiting: 0, interrupted: 1, inProgress: 0 }, true, "sending", ${JSON.stringify(UNKNOWN_NOTES.timeout)}], "shown as outcome not known, not as being sent and not as a failure");
  `)), T);
  test("the mark can't be saved either: the email is still not a failure, and shows as cut off after 15 minutes", () => ok(run(`
    wipe(1); mail.lateFor.add(address(0)); failMark = () => true;
    const made = await start();
    const step = await sendCampaignBatch(made.id);
    const [line] = db.tables.email_messages;
    same([step.unanswered, step.failed, !!step.stopped, line.status, line.outcome_unknown_at, await eligible()], [1, 0, true, "sending", null, 0], "unresolved, not offered again");
    same([(await campaignDetail(made.id)).recovery, (await reviewed(made.id)).length], [{ waiting: 0, interrupted: 0, inProgress: 1 }, 0], "not yet offered for a decision");
    age(line, 16);
    same([(await campaignDetail(made.id)).recovery, (await reviewed(made.id)).length], [{ waiting: 0, interrupted: 1, inProgress: 0 }, 1], "offered after 15 minutes");
  `)), T);
  test("never accepted, and the admin says so: marked as not sent at once, and that member gets exactly one email from the next send", () => ok(run(`
    wipe(2); mail.deafFor.add(address(0));
    const made = await start();
    await sendCampaignBatch(made.id);
    same([mail.sent.length, await eligible()], [1, 0], "one sent, one unresolved");
    same((await recoverCampaign(made.id, "mark_interrupted", "admin", await reviewed(made.id))).changed, 1, "the admin accepts the risk for that one email");
    mail.deafFor.clear();
    const again = await start();
    await sendAll(again.id);
    once();
    same([mail.sent.length, accepted(address(0)), await eligible()], [2, 1, 0], "one each");
  `)), T);
  test("an email that can't be prepared never reaches the mail service and is a plain failure", () => {
    const server = readFileSync("src/lib/email-admin.server.ts", "utf8");
    const batch = server.slice(server.indexOf("export async function sendCampaignBatch"), server.indexOf("const SAVE_RETRY_MS"));
    // Exactly one hand-over, and nothing else inside its try block.
    expect(batch).toContain("    try {\n      accepted = await sesSend(message);\n    } catch (e) {");
    expect(batch.match(/await sesSend\(/g)?.length).toBe(1);
    // A failure is stored in two cases only: not prepared, or refused. No answer is never one of them.
    expect(batch.match(/settle\(m, "failed", [^)]+\)/g)).toEqual(['settle(m, "failed", "Couldn\'t be prepared for sending. Nothing was sent.")', 'settle(m, "failed", REFUSED_NOTE)']);
    expect(batch).toContain('if (known.outcome === "refused") return settle(m, "failed", REFUSED_NOTE);');
    expect(batch).toContain('sb.rpc("mark_email_outcome_unknown"');
    expect(batch).toContain("next < rows.length && !unsaved && !unanswered");
  });
});

describe("the rules and the words", () => {
  test("only a known refusal is a refusal", () => {
    expect([statusProblem(200), statusProblem(204), statusProblem(400), statusProblem(429), statusProblem(499), statusProblem(500), statusProblem(503), statusProblem(302), statusProblem(100)]).toEqual([null, null, "refused", "refused", "refused", "server_error", "server_error", "server_error", "server_error"]);
    expect(new MailError("refused", "x").outcome).toBe("refused");
    expect(new MailError("not_configured", "x").outcome).toBe("refused");
    for (const problem of ["timeout", "connection", "server_error", "unreadable"] as const) expect(new MailError(problem, "x").outcome).toBe("unknown");
    // An error nobody classified is not proof that nothing was sent.
    expect(mailOutcome(new Error("anything"))).toEqual({ outcome: "unknown", problem: "connection" });
    expect(mailOutcome("a string")).toEqual({ outcome: "unknown", problem: "connection" });
    expect(mailOutcome(new MailError("refused", "x"))).toEqual({ outcome: "refused", problem: "refused" });
    for (const note of Object.values(UNKNOWN_NOTES)) expect(note).toMatch(/It may have gone out\.$/);
    expect(unknownNote("refused")).toBe(UNKNOWN_NOTES.connection);
    expect(REFUSED_NOTE).not.toMatch(/didn't answer/);
  });
  test("a mark belongs to one pick-up", () => {
    const at = (s: number) => new Date(Date.UTC(2026, 11, 26, 10, 0, s)).toISOString();
    expect(outcomeUnknown({ claimed_at: at(0), outcome_unknown_at: at(10) })).toBe(true);
    expect(outcomeUnknown({ claimed_at: at(0), outcome_unknown_at: at(0) })).toBe(true);
    expect(outcomeUnknown({ claimed_at: at(20), outcome_unknown_at: at(10) })).toBe(false);   // picked up again since
    expect(outcomeUnknown({ claimed_at: at(0), outcome_unknown_at: null })).toBe(false);
    expect(outcomeUnknown({ claimed_at: null, outcome_unknown_at: at(10) })).toBe(false);
    const now = Date.parse(at(30));
    expect(outcomeNotKnown({ status: "sending", claimed_at: at(0), outcome_unknown_at: at(10) }, now)).toBe(true);
    expect(outcomeNotKnown({ status: "sending", claimed_at: at(0), outcome_unknown_at: null }, now)).toBe(false);
    expect(outcomeNotKnown({ status: "failed", claimed_at: at(0), outcome_unknown_at: at(10) }, now)).toBe(false);
    expect(campaignRecovery([{ status: "sending", claimed_at: at(0), outcome_unknown_at: at(10) }, { status: "sending", claimed_at: at(0) }, { status: "queued", claimed_at: null }], now)).toEqual({ waiting: 1, interrupted: 1, inProgress: 1 });
  });
  test("what the admin reads", () => {
    expect(UNANSWERED_LABEL).toBe("No clear answer: outcome not known");
    expect(statusText({ status: "sending", cutOff: true, unanswered: true })).toBe(UNANSWERED_LABEL);
    expect(statusText({ status: "sent", unanswered: true })).toBe("Sent");
    expect(UNANSWERED_LABEL).not.toMatch(/didn't send|failed|not sent/i);
    expect(SEND_UNANSWERED).toMatch(/It isn't known whether those went out/);
    const html = renderToStaticMarkup(createElement(CutOffRecovery, { busy: false, onResolve() {}, rows: [
      { id: "0b0e7a52-1f4c-4f8e-9d3a-000000000001", toEmail: "one@members.test", toName: null, claimedAt: "2026-12-26T10:00:00.000Z", note: UNKNOWN_NOTES.timeout, unanswered: true },
      { id: "0b0e7a52-1f4c-4f8e-9d3a-000000000002", toEmail: "two@members.test", toName: null, claimedAt: "2026-12-26T09:00:00.000Z", note: null, unanswered: false },
    ] }));
    for (const words of ["Seeds doesn&#x27;t know whether these 2 emails went out", "The mail service didn&#x27;t answer in time. It may have gone out.", "Cut off while sending.", "these people are in no new email", "Record the 0 ticked as sent", "Mark the 0 ticked as not sent"]) expect(html).toContain(words);
  });
  test("migration 0292 differs from 0291 only where it should", () => {
    const [before, after] = ["0291_email_recovery_reviewed", "0292_email_outcome_unknown"].map((f) => readFileSync(`drizzle/migrations/${f}.sql`, "utf8"));
    const body = (sql: string, name: string) => { const from = sql.indexOf(`FUNCTION public.${name}(`); return sql.slice(from, sql.indexOf("$$;", from)); };
    const same = (name: string, was: string, is: string) => expect(body(after, name)).toBe(body(before, name).split(was).join(is));
    same("resolve_reviewed_email_sends", "AND m.claimed_at <= clock_timestamp() - interval '15 minutes';", "AND (m.claimed_at <= clock_timestamp() - interval '15 minutes' OR (m.outcome_unknown_at >= m.claimed_at) IS TRUE);");
    expect(body(after, "email_campaign_stats")).toContain("WHERE m.status = 'sending' AND (m.claimed_at <= clock_timestamp() - interval '15 minutes' OR (m.outcome_unknown_at >= m.claimed_at) IS TRUE)),");
    expect(body(after, "email_campaign_stats")).toContain("WHERE m.status = 'sending' AND NOT (m.claimed_at <= clock_timestamp() - interval '15 minutes' OR (m.outcome_unknown_at >= m.claimed_at) IS TRUE))");
    expect(after).toContain("ALTER TABLE public.email_messages ADD COLUMN outcome_unknown_at timestamptz;");
    expect(JSON.parse(readFileSync("drizzle/migrations/meta/_journal.json", "utf8")).entries.find((e: { idx: number }) => e.idx === 292).tag).toBe("0292_email_outcome_unknown");
  });
});
