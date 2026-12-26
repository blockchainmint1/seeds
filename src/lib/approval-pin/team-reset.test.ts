import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { audienceKind, draftProblem, isAccountAudience } from "@/lib/email-admin";
import { parseBody, personalize } from "@/lib/email/compose";
import { PIN_LINK_WINDOW_MS, effectiveMethod } from "./rules";
import { PIN_NOTICE_CHANGED, PIN_RESET_AUDIENCE, PIN_RESET_CONFIRM_WORDS, PIN_RESET_DEFAULT_REASON, PIN_RESET_DRAFT, deliveryCounts, noticeCountsText, notifiedMembers, pinNoticePlan, pinResetAudience, pinResetAudienceLabel, pinResetBatchOf, PIN_CUTOFF_PROBLEM, PIN_RESET_DEFAULT_CUTOFF, PIN_RESET_WORDS_PROBLEM, cutoffText, parseCutoff, pinCutoffCountsText, pinResetProblem, pinResetProblemShown, recipientSetText, type NoticeMember } from "./team-reset";

describe("PIN reset notice", () => {
  const text = PIN_RESET_DRAFT.body;
  test("it tells a member who already set a new PIN that nothing more is needed", () => {
    expect(text).toContain("If you have already set a new PIN since the move, you're done. You don't need to do anything else.");
    expect(text.indexOf("If you have already set a new PIN")).toBeGreaterThan(text.indexOf("## Set a new PIN"));
  });
  test("the saved draft is sendable as it stands", () => {
    expect(draftProblem(PIN_RESET_DRAFT)).toBeNull();
    expect(PIN_RESET_DRAFT.buttonUrl).toBe("https://seeds.honest.money/account/security");
  });
  test("it says what happened, that the old PIN is gone and that coins were not touched", () => {
    expect(text).toMatch(/moved to new servers/);
    expect(text).toMatch(/much faster/);
    expect(text).toMatch(/your Seeds PIN was wiped/);
    expect(text).toMatch(/old PIN no longer works/);
    expect(text).toMatch(/coins, your wallet and your balances were not touched/);
  });
  test("the steps match the rules the Security page enforces", () => {
    expect(text).toMatch(/Account → Security/);
    expect(text).toMatch(/Link your trading wallet again/);
    expect(text).toContain(`within ${PIN_LINK_WINDOW_MS / 60_000} minutes of linking`);
    // The fallback it promises is the real one: no PIN means the Telegram tap, whatever was chosen.
    for (const chosen of ["pin", "both"]) expect(effectiveMethod({ chosen, tester: false, pinSet: false })).toBe("telegram");
    expect(text).toMatch(/Approve tap in Telegram instead/);
  });
  test("it never asks for a PIN or phrase, and carries no beta wording", () => {
    expect(text).toMatch(/Nobody from Seeds will ever ask for your PIN or your recovery phrase/);
    expect(`${PIN_RESET_DRAFT.subject} ${text}`).not.toMatch(/beta/i);
  });
  test("it renders as a greeting, a heading, three steps and one highlighted box", () => {
    const blocks = parseBody(personalize(text, "Alex Example"));
    expect(blocks[0]).toEqual({ t: "p", lines: [[{ text: "Hi Alex," }]] });
    expect(blocks.filter((b) => b.t === "h").map((b) => (b.t === "h" ? b.text : ""))).toEqual(["Set a new PIN"]);
    const list = blocks.find((b) => b.t === "ul");
    expect(list?.t === "ul" ? list.items.length : 0).toBe(3);
    expect(blocks.filter((b) => b.t === "note").length).toBe(1);
  });
});

describe("PIN reset audience and confirmation", () => {
  const batch = "9b2f6c1e-0d6a-4d55-9a53-1c5f0a7e2b11";
  test("the audience is one identified reset: an account notice with no unsubscribe list", () => {
    const key = pinResetAudience(batch);
    expect(key).toBe(`pin_reset:${batch}`);
    expect(key.length).toBeLessThanOrEqual(60);
    expect(pinResetBatchOf(key)).toBe(batch);
    expect(audienceKind(key)).toEqual({ kind: "class" });
    expect(isAccountAudience(key)).toBe(true);
    for (const other of ["subscribers", "coin_waitlist", "class:00000000-0000-4000-8000-000000000000", "", "pin_reset:all", "pin_reset:"]) expect(isAccountAudience(other)).toBe(false);
  });
  test("the bare word renders previews only: it names no reset, so it has no recipients", () => {
    expect(isAccountAudience(PIN_RESET_AUDIENCE)).toBe(true);
    expect(pinResetBatchOf(PIN_RESET_AUDIENCE)).toBeNull();
    for (const bad of ["pin_reset:not-a-batch", `pin_reset:${batch} `, `class:${batch}`]) expect(pinResetBatchOf(bad)).toBeNull();
  });
  test("the audience label names the day of the reset", () => {
    expect(pinResetAudienceLabel("2026-12-26T03:10:00Z")).toBe("Members whose Seeds PIN was reset on Dec 26, 2026");
  });
  const NOW = Date.parse("2026-12-27T00:00:00Z");
  const good = { confirm: PIN_RESET_CONFIRM_WORDS, reason: PIN_RESET_DEFAULT_REASON, cutoff: "2026-12-25 19:10", before: 24 as number | null, now: NOW };
  test("the wipe needs the exact words and a reason", () => {
    expect(pinResetProblem(good)).toBeNull();
    expect(pinResetProblem({ ...good, confirm: "reset pins" })).toMatch(/Type RESET PINS/);
    expect(pinResetProblem({ ...good, reason: "move" })).toMatch(/why/);
    expect(pinResetProblem({ ...good, reason: "x".repeat(201) })).toMatch(/under 200/);
  });
  test("the wipe needs a real past time, and something older than it to reset", () => {
    for (const bad of ["", "yesterday", "2026-12-25", "2026-12-25 19:10:00", "25/12/2026 19:10", "2026-02-30 10:00", "2026-12-25 24:00", "2026-13-01 00:00"]) {
      expect(parseCutoff(bad)).toBeNull();
      expect(pinResetProblem({ ...good, cutoff: bad })).toBe(PIN_CUTOFF_PROBLEM.format);
    }
    expect(pinResetProblem({ ...good, cutoff: "2026-12-27 00:01" })).toBe(PIN_CUTOFF_PROBLEM.future);
    expect(pinResetProblem({ ...good, cutoff: "2026-12-27 00:00" })).toBeNull();
    expect(pinResetProblem({ ...good, before: 0 })).toBe(PIN_CUTOFF_PROBLEM.none);
    // Not counted yet is not "nothing to reset": the server and the database decide then.
    expect(pinResetProblem({ ...good, before: null })).toBeNull();
    // The time is checked before the words, so a wrong time is never hidden behind "type the words".
    expect(pinResetProblem({ ...good, cutoff: "soon", confirm: "" })).toBe(PIN_CUTOFF_PROBLEM.format);
  });
  test("every reason the button is off is shown, except the prompt for the words before typing starts", () => {
    // Found in a signed-in browser run: a future time switched the button off and said nothing.
    for (const [cutoff, before] of [["soon", 24], ["2026-12-27 00:01", 24], ["2026-12-25 19:10", 0]] as const) {
      const problem = pinResetProblem({ ...good, cutoff, before, confirm: "" });
      expect(problem).not.toBeNull();
      expect(pinResetProblemShown(problem, "")).toBe(true);
    }
    expect(pinResetProblemShown(pinResetProblem({ ...good, reason: "move", confirm: "" }), "")).toBe(true);
    const words = pinResetProblem({ ...good, confirm: "" });
    expect(words).toBe(PIN_RESET_WORDS_PROBLEM);
    expect(pinResetProblemShown(words, "")).toBe(false);
    expect(pinResetProblemShown(words, "  ")).toBe(false);
    expect(pinResetProblemShown(pinResetProblem({ ...good, confirm: "RESET" }), "RESET")).toBe(true);
    expect(pinResetProblemShown(null, "RESET PINS")).toBe(false);
    const panel = readFileSync(join(import.meta.dir, "../../components/admin/PinResetPanel.tsx"), "utf8");
    expect(panel).toContain("{pinResetProblemShown(problem, confirm) ? <Note tone=\"warn\">{problem}</Note> : null}");
  });
  test("the typed cut-off is read as UTC and round-trips", () => {
    expect(parseCutoff("2026-12-25 19:10")).toBe("2026-12-25T19:10:00.000Z");
    expect(parseCutoff(" 2026-12-25T19:10 ")).toBe("2026-12-25T19:10:00.000Z");
    expect(cutoffText(PIN_RESET_DEFAULT_CUTOFF)).toBe("2026-12-25 19:10");
    expect(parseCutoff(cutoffText(PIN_RESET_DEFAULT_CUTOFF))).toBe(PIN_RESET_DEFAULT_CUTOFF);
    expect(cutoffText("not a time")).toBe("");
  });
  test("the counts say who is reset and who is left alone", () => {
    const at = PIN_RESET_DEFAULT_CUTOFF;
    expect(pinCutoffCountsText({ cutoff: at, before: 24, since: 2 })).toEqual({
      before: "24 members have a PIN last set before 2026-12-25 19:10 UTC. They would be reset.",
      since: "2 members have set a PIN since then. They are left alone and get no notice.",
    });
    expect(pinCutoffCountsText({ cutoff: at, before: 1, since: 1 })).toEqual({
      before: "1 member has a PIN last set before 2026-12-25 19:10 UTC. It would be reset.",
      since: "1 member has set a PIN since then. It is left alone and that member gets no notice.",
    });
    expect(pinCutoffCountsText({ cutoff: at, before: 0, since: 0 })).toEqual({
      before: "No stored PIN was last set before 2026-12-25 19:10 UTC.",
      since: "No member has set a PIN since then.",
    });
  });
});

describe("migration 0293", () => {
  const sql = readFileSync(join(import.meta.dir, "../../../drizzle/migrations/0293_team_pin_reset_cutoff.sql"), "utf8");
  test("the reset that wiped every PIN is dropped and the new one is server-only", () => {
    expect(sql).toContain("DROP FUNCTION public.team_reset_approval_pins(uuid, text);");
    expect(sql).toContain("REVOKE ALL ON FUNCTION public.team_reset_approval_pins(uuid, text, timestamptz) FROM PUBLIC, anon, authenticated");
    expect(sql).toContain("GRANT EXECUTE ON FUNCTION public.team_reset_approval_pins(uuid, text, timestamptz) TO service_role");
  });
  test("the cut-off picks the members and is checked again when each PIN is deleted", () => {
    expect(sql).toContain("FOR target IN SELECT user_id FROM public.approval_pins WHERE changed_at < _changed_before ORDER BY user_id LOOP");
    expect(sql).toContain("DELETE FROM public.approval_pins WHERE user_id = target AND changed_at < _changed_before RETURNING revision INTO old_revision");
    expect(sql).not.toMatch(/DELETE FROM public\.approval_pins WHERE user_id = target RETURNING/);
    expect(sql).toContain("_changed_before IS NULL OR _changed_before > clock_timestamp()");
  });
  test("the server always passes a cut-off, and the panel never offers a reset without counts for the typed time", () => {
    const server = readFileSync(join(import.meta.dir, "team-reset.server.ts"), "utf8");
    expect(server).toContain('rpc("team_reset_approval_pins", { _actor: adminId, _reason: input.reason.trim(), _changed_before: before })');
    expect(server).toContain('.lt("changed_at", cutoff)');
    const panel = readFileSync(join(import.meta.dir, "../../components/admin/PinResetPanel.tsx"), "utf8");
    expect(panel).toContain("const counted = !q.isPlaceholderData && q.data.cutoff === at;");
    expect(panel).toContain("disabled={busy || Boolean(problem) || !counted}");
  });
});

describe("migration 0284", () => {
  const sql = readFileSync(join(import.meta.dir, "../../../drizzle/migrations/0284_team_pin_reset.sql"), "utf8");
  test("the reset is admin-only, logged, server-only, and cancels waiting resets", () => {
    expect(sql).toContain("role = 'admin'");
    expect(sql).toContain("'reset_by_team'");
    expect(sql).toContain("UPDATE public.approval_pin_holds SET status = 'cancelled'");
    expect(sql).toContain("REVOKE ALL ON FUNCTION public.team_reset_approval_pins(uuid, text) FROM PUBLIC, anon, authenticated");
    expect(sql).toContain("GRANT EXECUTE ON FUNCTION public.team_reset_approval_pins(uuid, text) TO service_role");
  });
  test("each reset is a batch with its own member list; an empty reset records nothing", () => {
    expect(sql).toContain("CREATE TABLE public.approval_pin_reset_batches");
    expect(sql).toContain("INSERT INTO public.approval_pin_reset_members(batch_id, user_id, old_revision)");
    expect(sql).toContain("IF n = 0 THEN RAISE EXCEPTION 'No stored PIN to reset'");
    expect(sql).toMatch(/RETURNS uuid/);
  });
  test("a first PIN after a reset continues the member's numbering instead of reusing revision 1", () => {
    expect(sql).toMatch(/IF current_revision IS NULL THEN\s+SELECT coalesce\(max\(revision\), 0\) \+ 1 INTO next_revision/);
  });
});

// SEEDS-015: the notice must reach only the members one completed reset wiped, and the people the
// admin looked at must be the people the send goes to.
describe("who a reset's notice reaches (SEEDS-015)", () => {
  const member = (n: number, email: string | null = `m${n}@example.test`): NoticeMember => ({ userId: `0000000${n}-0000-4000-8000-000000000000`, email, name: `Member ${n}` });
  const id = (n: number) => member(n).userId;
  const none = new Set<string>();
  // This reset wiped members 1-4. Member 5 was wiped by an earlier reset; member 6 set a first PIN afterwards.
  const wiped = [member(1), member(2), member(3), member(4, null)];

  test("first send: every wiped member with an address, and nobody else", () => {
    const plan = pinNoticePlan(wiped, { hasPinNow: new Set([id(6)]), notified: none });
    expect(plan.affected).toBe(4);
    expect(plan.recipients.map((p) => p.userId)).toEqual([id(1), id(2), id(3)]);
    expect(plan).toMatchObject({ alreadySet: 0, alreadySent: 0, noEmail: 1 });
  });
  test("a member from an earlier reset and a new PIN holder can't be reached: only the batch's own members are considered", () => {
    const plan = pinNoticePlan(wiped, { hasPinNow: new Set([id(5), id(6)]), notified: new Set([id(5)]) });
    const reached = plan.recipients.map((p) => p.userId);
    expect(reached).not.toContain(id(5));
    expect(reached).not.toContain(id(6));
    expect(plan.affected + 0).toBe(4);
    expect(plan.alreadySet + plan.alreadySent).toBe(0);
  });
  test("before any reset there is no batch, so there is nobody to send to", () => {
    expect(pinNoticePlan([], { hasPinNow: new Set([id(1), id(2)]), notified: none })).toEqual({ affected: 0, recipients: [], alreadySet: 0, alreadySent: 0, noEmail: 0 });
  });
  test("repeat send: members already sent the notice, or waiting in a send, are left out", () => {
    const notified = notifiedMembers([{ user_id: id(1), status: "sent" }, { user_id: id(2), status: "queued" }, { user_id: id(3), status: "sending" }]);
    const plan = pinNoticePlan(wiped, { hasPinNow: none, notified });
    expect(plan.recipients).toEqual([]);
    expect(plan).toMatchObject({ affected: 4, alreadySent: 3, noEmail: 1 });
  });
  test("a member whose earlier send failed or was skipped is offered again", () => {
    const notified = notifiedMembers([{ user_id: id(1), status: "sent" }, { user_id: id(2), status: "failed" }, { user_id: id(3), status: "skipped" }, { user_id: null, status: "sent" }]);
    expect([...notified]).toEqual([id(1)]);
    expect(pinNoticePlan(wiped, { hasPinNow: none, notified }).recipients.map((p) => p.userId)).toEqual([id(2), id(3)]);
  });
  test("a member who already set a replacement PIN is left out: the notice would be wrong for them", () => {
    const plan = pinNoticePlan(wiped, { hasPinNow: new Set([id(2), id(4)]), notified: none });
    expect(plan.recipients.map((p) => p.userId)).toEqual([id(1), id(3)]);
    // Member 4 has no address and already has a new PIN: counted once, as already set.
    expect(plan).toMatchObject({ alreadySet: 2, noEmail: 0 });
  });
  test("a member with no real email address is counted as unreachable, never dropped silently", () => {
    const plan = pinNoticePlan(wiped, { hasPinNow: none, notified: none });
    expect(plan.noEmail).toBe(1);
    expect(plan.recipients.length + plan.alreadySet + plan.alreadySent + plan.noEmail).toBe(plan.affected);
  });
  test("every member is counted exactly once, whatever the mix", () => {
    for (const has of [none, new Set([id(1)]), new Set([id(1), id(2), id(3), id(4)])]) for (const sent of [none, new Set([id(1), id(3)])]) {
      const plan = pinNoticePlan([...wiped, member(1)], { hasPinNow: has, notified: sent });
      expect(plan.affected).toBe(4);
      expect(plan.recipients.length + plan.alreadySet + plan.alreadySent + plan.noEmail).toBe(4);
    }
  });
  test("the recipient fingerprint is the same for the same people in any order and changes when anyone joins, leaves or changes address", () => {
    const a = pinNoticePlan(wiped, { hasPinNow: none, notified: none }).recipients;
    expect(recipientSetText([...a].reverse())).toBe(recipientSetText(a));
    expect(recipientSetText(a.slice(1))).not.toBe(recipientSetText(a));
    expect(recipientSetText([...a, { userId: id(7), email: "m7@example.test", name: null }])).not.toBe(recipientSetText(a));
    expect(recipientSetText(a.map((p, i) => (i ? p : { ...p, email: "new@example.test" })))).not.toBe(recipientSetText(a));
    expect(PIN_NOTICE_CHANGED).toMatch(/Nothing was sent/);
  });
  test("delivery is counted from the stored message lines, separately from the reset count", () => {
    const lines = [{ status: "sent" }, { status: "sent" }, { status: "failed" }, { status: "queued" }, { status: "sending" }, { status: "skipped" }];
    expect(deliveryCounts(lines)).toEqual({ sent: 2, failed: 1, waiting: 1, unsettled: 1 });
    const text = noticeCountsText({ affected: 26, toSend: 20, alreadySet: 3, alreadySent: 2, noEmail: 1, delivery: deliveryCounts(lines) });
    expect(text.affected).toBe("This reset wiped the PIN of 26 members.");
    expect(text.toSend).toBe("A send now would go to 20 members.");
    expect(text.left).toEqual([
      "Left out: 3 members already set a new PIN.",
      "Left out: 2 members already sent this notice, or waiting in a send.",
      "Can't be reached: 1 member with no email address on the account.",
    ]);
    // Found in a signed-in browser run: a line with no clear answer from the mail service was shown as "waiting".
    expect(text.delivery).toBe("Emails so far: 2 sent, 1 failed, 1 waiting, 1 not settled. A failed one is offered again. One that is not settled is being sent now, or its outcome is not known: open the email under Sent emails. That member is in no new send until it is settled.");
    expect(noticeCountsText({ affected: 3, toSend: 0, alreadySet: 0, alreadySent: 3, noEmail: 0, delivery: deliveryCounts([{ status: "sent" }, { status: "failed" }, { status: "queued" }]) }).delivery)
      .toBe("Emails so far: 1 sent, 1 failed, 1 waiting. A failed one is offered again.");
    expect(noticeCountsText({ affected: 1, toSend: 0, alreadySet: 0, alreadySent: 1, noEmail: 0, delivery: deliveryCounts([{ status: "sending" }]) }).delivery).toMatch(/^Emails so far: 0 sent, 0 failed, 0 waiting, 1 not settled\./);
    const fresh = noticeCountsText({ affected: 1, toSend: 0, alreadySet: 1, alreadySent: 0, noEmail: 0, delivery: deliveryCounts([]) });
    expect(fresh.toSend).toBe("Nobody is left to send to.");
    expect(fresh.delivery).toBe("No notice has been sent for this reset yet.");
  });
});

describe("the send is tied to the list the admin was shown (SEEDS-015)", () => {
  const server = readFileSync(join(import.meta.dir, "../email-admin.server.ts"), "utf8");
  const reset = readFileSync(join(import.meta.dir, "team-reset.server.ts"), "utf8");
  test("an account notice is refused unless the recipients still match the fingerprint the admin's page carried", () => {
    expect(server).toMatch(/if \(aud\.setKey && input\.expect !== aud\.setKey\)[\s\S]{0,160}PIN_NOTICE_CHANGED/);
    // The check runs before the campaign row is written.
    expect(server.indexOf("input.expect !== aud.setKey")).toBeGreaterThan(0);
    expect(server.indexOf("input.expect !== aud.setKey")).toBeLessThan(server.indexOf('sb.rpc("prepare_email_campaign"'));
  });
  test("the audience list, the admin panel and the send all read one function, and no audience means 'everyone with a PIN'", () => {
    expect(server).toContain("pinNoticeFor(batchId)");
    expect(server).toContain("for (const n of await pinNotices())");
    expect(reset).not.toMatch(/reset_by_team/);
    expect(reset).toContain('from("approval_pin_reset_members")');
  });
  test("a failed read of the list throws instead of sending to a shorter list", () => {
    expect(reset).toMatch(/if \(!got\.ok\) fail\(what\)/);
    expect(reset).toMatch(/if \(counted\.count !== members\.length\)/);
    expect(reset).toMatch(/if \(e && e\.status !== 404\) fail\(/);
  });
});
