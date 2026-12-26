import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { PATHS, PATH_BY_KEY, PATH_GROUPS, pathChangeProblem, type PathKey } from "./registry";
import { applyPathStates, pathOpen, pathOpenTo, pathStage, pathState, withPathStates } from "./state";
import { everyPath } from "./use-states.test";

describe("launch paths: the list", () => {
  test("every path has a name, a place to test it, at least one test step and a known group", () => {
    expect(new Set(PATHS.map((p) => p.key)).size).toBe(PATHS.length);
    for (const p of PATHS) {
      expect(p.key).toMatch(/^[a-z0-9_]{2,40}$/);
      expect(p.name.length).toBeGreaterThan(5);
      expect(p.where.length).toBeGreaterThan(3);
      expect(p.test.length).toBeGreaterThan(0);
      expect(PATH_GROUPS).toContain(p.group);
      // A path that can't tell testers apart must never default to the tester stage.
      if (!p.testerStage) expect(p.defaultState).not.toBe("testers");
    }
  });
  test("as shipped, nothing is wider than production was on Dec 25 2026", () => {
    const open = PATHS.filter((p) => p.defaultState === "open").map((p) => p.key).sort();
    expect(open).toEqual(["bridge_lifi", "ed_sends", "tsd_direct", "withdraw"]);
    const off = PATHS.filter((p) => p.defaultState === "off").map((p) => p.key).sort();
    expect(off).toEqual(["btc_market", "p2p_mirror", "tsd_compound", "wrapped_sell"]);
  });
});

describe("launch paths: the switch", () => {
  test("with no saved switches every path answers with its default", () => {
    applyPathStates({});
    for (const p of PATHS) expect(pathState(p.key)).toBe(p.defaultState);
  });
  test("off refuses everyone, early access admits testers only, open admits everyone", () => {
    for (const p of PATHS.filter((x) => x.testerStage)) {
      withPathStates({ [p.key]: "off" } as never, () => { expect(pathOpenTo(p.key, true)).toBe(false); expect(pathOpenTo(p.key, false)).toBe(false); });
      withPathStates({ [p.key]: "testers" } as never, () => { expect(pathOpenTo(p.key, true)).toBe(true); expect(pathOpenTo(p.key, false)).toBe(false); expect(pathOpen(p.key)).toBe(false); });
      withPathStates({ [p.key]: "open" } as never, () => { expect(pathOpenTo(p.key, false)).toBe(true); expect(pathOpen(p.key)).toBe(true); });
    }
  });
  test("a saved value that isn't a state, or a key that isn't a path, is ignored", () => {
    applyPathStates({ monero: "everyone", nonsense: "open", relay: "open" });
    expect(pathState("monero")).toBe(PATH_BY_KEY.monero.defaultState);
    expect(pathState("relay")).toBe("open");
    applyPathStates(null);
    expect(pathState("relay")).toBe(PATH_BY_KEY.relay.defaultState);
  });
  test("every path has an early-access stage, including the Bitcoin book and P2P USDC payout (second audit round)", () => {
    expect(PATHS.filter((p) => !p.testerStage).map((p) => p.key)).toEqual([]);
    applyPathStates({ btc_market: "testers", p2p_mirror: "testers" });
    expect(pathState("btc_market")).toBe("testers");
    expect(pathState("p2p_mirror")).toBe("testers");
    expect(pathOpenTo("btc_market", true)).toBe(true);
    expect(pathOpenTo("btc_market", false)).toBe(false);
    applyPathStates({});
    // Their starting state is still off.
    expect(pathState("btc_market")).toBe("off");
    expect(pathState("p2p_mirror")).toBe("off");
  });
  test("the three-stage rule files read off as 'review'", () => {
    withPathStates({ monero: "off" }, () => expect(pathStage("monero")).toBe("review"));
    withPathStates({ monero: "testers" }, () => expect(pathStage("monero")).toBe("testers"));
    withPathStates({ monero: "open" }, () => expect(pathStage("monero")).toBe("open"));
  });
  test("a save is refused for an unknown path or an unknown state; early access can be saved for the two newest stages", () => {
    expect(pathChangeProblem({ key: "relay", state: "testers", notes: "" })).toBeNull();
    expect(pathChangeProblem({ key: "nope", state: "open", notes: "" })).toMatch(/isn't on the list/);
    expect(pathChangeProblem({ key: "relay", state: "everyone", notes: "" })).toMatch(/Pick/);
    expect(pathChangeProblem({ key: "btc_market", state: "testers", notes: "" })).toBeNull();
    expect(pathChangeProblem({ key: "p2p_mirror", state: "testers", notes: "" })).toBeNull();
    expect(pathChangeProblem({ key: "relay", state: "open", notes: "x".repeat(4001) })).toMatch(/4,000/);
  });
});

describe("launch paths: wiring", () => {
  const src = (f: string) => readFileSync(f, "utf8");
  test("every path key is read by at least one gate in the app", () => {
    const files = ["src/lib/wrapped-route/chain-rules.ts", "src/lib/wrapped-route/sell-rules.ts", "src/lib/xchain/send-rules.ts", "src/lib/xchain/tsd-route.ts", "src/lib/relay/relay.server.ts",
      "src/lib/two-step/rules.ts", "src/lib/dex/swap-rules.ts", "src/lib/hype-chain/rules.ts", "src/lib/approval-pin/rules.ts", "src/lib/tokens/launch-rules.ts", "src/lib/withdraw/rules.ts",
      "src/lib/monero/rules.ts", "src/lib/pockets/tron-usdt.ts", "src/lib/pockets/ed-send-rules.ts", "src/lib/btc/p2p-btc.ts", "src/lib/chains.ts", "src/lib/p2p-mirror.ts", "src/lib/evm-bridge/rules.ts", "src/lib/billing/plans.ts"];
    const all = files.map(src).join("\n");
    const unread = PATHS.map((p) => p.key).filter((k: PathKey) => !all.includes(`"${k}"`));
    expect(unread).toEqual([]);
  });
  test("the switches are refreshed before every request and saved only through the admin-checked database function", () => {
    expect(src("src/start.ts")).toContain("requestMiddleware: [errorMiddleware, bodyCapMiddleware, csrfMiddleware, pathsMiddleware]");
    const fns = src("src/lib/paths/paths.functions.ts");
    expect(fns.match(/requireAdmin\(context as never\)/g)?.length).toBe(2);
    const sql = src("drizzle/migrations/0286_launch_paths.sql");
    expect(sql).toContain("role = 'admin'");
    expect(sql).toContain("REVOKE ALL ON public.launch_paths FROM PUBLIC, anon, authenticated");
    expect(sql).toContain("launch path history is append-only");
  });
});

// SEEDS-016: "saved", "the server decides by it" and "open pages show it" are three different facts.
import { PATH_BROWSER_REFRESH_SECONDS, PATH_OFF_EFFECT, PATH_SERVER_REFRESH_SECONDS, PATH_TIMING, savedMessage } from "./registry";
import { currentPathStates, pathStatesDiffer } from "./state";

describe("launch paths: what a saved change does and when (SEEDS-016)", () => {
  const page = readFileSync("src/routes/_authenticated/admin.markets_.paths.tsx", "utf8");
  const root = readFileSync("src/routes/__root.tsx", "utf8");
  const server = readFileSync("src/lib/paths/paths.server.ts", "utf8");

  test("the page no longer promises a site-wide update or that running work is untouched", () => {
    expect(page).not.toMatch(/reaches the whole site/);
    expect(page).not.toMatch(/stops new starts only/);
    expect(page).toContain("PATH_TIMING.map");
    expect(page).toContain("{PATH_OFF_EFFECT}");
  });
  test("the timing text names the saved switch, the server's copy and open pages separately, with their real intervals", () => {
    expect(PATH_TIMING.length).toBe(3);
    expect(PATH_TIMING[0]).toMatch(/^Saved:/);
    expect(PATH_TIMING[1]).toContain(`${PATH_SERVER_REFRESH_SECONDS} seconds`);
    expect(PATH_TIMING[1]).toMatch(/last good copy/);
    expect(PATH_TIMING[2]).toContain(`${PATH_BROWSER_REFRESH_SECONDS} seconds`);
    expect(PATH_TIMING[2]).toMatch(/display only/);
    expect(server).toContain("PATH_REFRESH_MS = PATH_SERVER_REFRESH_SECONDS * 1_000");
    expect(root).toContain("PATH_BROWSER_REFRESH_SECONDS * 1_000");
  });
  test("switching off is described as it works: later steps of running work are refused too", () => {
    expect(PATH_OFF_EFFECT).toMatch(/next step of anything already running/);
    expect(PATH_OFF_EFFECT).toMatch(/coins stay in the member's own pocket/);
    expect(PATH_OFF_EFFECT).toMatch(/already sent to the network is not undone/);
    for (const key of ["tsd_compound", "thor_send", "withdraw", "p2p_mirror", "btc_market"] as PathKey[]) expect((PATH_BY_KEY[key] as { whenOff?: string }).whenOff).toBeTruthy();
    // A two-sided trade is never stranded by a switch: the page says how each one finishes.
    expect((PATH_BY_KEY.p2p_mirror as { whenOff?: string }).whenOff).toMatch(/Trades already open finish as normal/);
    expect((PATH_BY_KEY.p2p_mirror as { whenOff?: string }).whenOff).toMatch(/pause TSD Bridge/);
    expect((PATH_BY_KEY.btc_market as { whenOff?: string }).whenOff).toMatch(/first payment has already left still sends its second payment/);
    expect(PATH_OFF_EFFECT).toMatch(/once one side has paid, the other side's payment still goes out/);
  });
  test("the two never-run paths tell the owner to test in early access first, never to open them to test", () => {
    for (const key of ["btc_market", "p2p_mirror"] as PathKey[]) {
      const p = PATH_BY_KEY[key] as { caution?: string; test: readonly string[] };
      expect(p.caution).toMatch(/Run the test in early access before opening it to every member/);
      expect(p.caution).not.toMatch(/close it again/);
      expect(p.test[0]).toMatch(/Set this to early access first\. You need two early-access accounts/);
    }
    expect(page).not.toMatch(/To test it, open it/);
  });
  test("the message after a save says whether the server confirmed it", () => {
    expect(savedMessage("Relay", "open", true)).toBe(`Saved. Relay: open to all members. The server is deciding by it now. Pages members already have open follow within about ${PATH_BROWSER_REFRESH_SECONDS} seconds or on their next page load.`);
    expect(savedMessage("Relay", "off", false)).toMatch(/^Saved\. Relay: off for everyone\. But the server could not confirm/);
    expect(page).toContain("savedMessage(def.name, r.state, r.serverHasIt)");
  });
  test("an open page can tell whether new switches change anything, without changing what it holds", () => {
    withPathStates({}, () => {
      applyPathStates({ relay: "testers" });
      const before = currentPathStates();
      expect(pathStatesDiffer({ relay: "testers" })).toBe(false);
      expect(pathStatesDiffer({ relay: "open" })).toBe(true);
      expect(pathStatesDiffer({ relay: "off" })).toBe(true);
      expect(pathStatesDiffer(null)).toBe(false);
      expect(pathStatesDiffer({ relay: "testers", nonsense: "open" })).toBe(false);
      expect(pathStatesDiffer({ relay: "testers", btc_market: "testers" })).toBe(true);
      expect(pathStatesDiffer({ relay: "testers", btc_market: "off" })).toBe(false);
      expect(currentPathStates()).toEqual(before);
      applyPathStates({});
    });
  });
  test("an open page asks again on a timer and when the tab is shown, applies a change and reloads its forms", () => {
    expect(root).toMatch(/window\.setInterval\(\(\) => void check\(\), PATH_BROWSER_REFRESH_SECONDS \* 1_000\)/);
    expect(root).toContain('document.addEventListener("visibilitychange", onVisible)');
    expect(root).toMatch(/if \(stopped \|\| !pathStatesDiffer\(states\)\) return;\s+applyPathStates\(states\);\s+announcePathStates\(\);\s+await router\.invalidate\(\);/);
    expect(page).toContain("router.invalidate()");
  });
  test("a page render never writes the server's copy, and a failed load keeps what the page had", () => {
    expect(root).toContain('if (typeof window !== "undefined" && loadedPaths) applyPathStates(loadedPaths);');
    expect(root).not.toMatch(/applyPathStates\(Route\.useLoaderData\(\)/);
  });
});

describe("launch paths: the server's copy through a failed read and a recovery (SEEDS-016)", () => {
  // The real paths.server.ts against a stand-in database whose answers the test controls.
  const run = (body: string) => Bun.spawnSync(["bun", "-e", `
    import { mock } from "bun:test";
    const db = { rows: [], fail: false, rpc: "ok" };
    const table = { select: async () => (db.fail ? { data: null, error: { message: "down" } } : { data: db.rows, error: null }) };
    mock.module("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: () => table, rpc: async () => ({ data: db.rpc, error: null }) } }));
    const { refreshPaths, pathServerStatus, savePath } = await import("./src/lib/paths/paths.server.ts");
    const { pathState } = await import("./src/lib/paths/state.ts");
    const same = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(what + ": got " + JSON.stringify(a) + ", wanted " + JSON.stringify(b)); };
    const origError = console.error; console.error = () => {}; console.info = () => {};
    ${body}
    console.error = origError;
  `], { stdout: "pipe", stderr: "pipe" });

  test("before any good read the server decides by the starting states and says it has never read them", () => {
    const r = run(`
      db.fail = true;
      await refreshPaths(true);
      same(pathState("relay"), "testers", "relay default");
      same(pathState("withdraw"), "open", "withdraw default");
      const s = pathServerStatus();
      same(s.lastGoodReadAt, null, "never read");
      if (!s.failingSince) throw new Error("a failed first read must be reported");
    `);
    expect(r.stderr.toString()).toBe("");
    expect(r.exitCode).toBe(0);
  });
  test("a good read applies the saved switches; a later failed read keeps them and is reported; the next good read clears the report", () => {
    const r = run(`
      db.rows = [{ key: "relay", state: "open" }, { key: "withdraw", state: "off" }];
      await refreshPaths(true);
      same([pathState("relay"), pathState("withdraw")], ["open", "off"], "after a good read");
      same(pathServerStatus().failingSince, null, "no failure yet");
      // The owner switches Relay off, but this server can't read the table.
      db.rows = [{ key: "relay", state: "off" }, { key: "withdraw", state: "off" }];
      db.fail = true;
      await new Promise((r) => setTimeout(r, 5));
      await refreshPaths(true);
      same([pathState("relay"), pathState("withdraw")], ["open", "off"], "a failed read keeps the last good copy");
      if (!pathServerStatus().failingSince) throw new Error("the failed read must be reported");
      // Recovery.
      db.fail = false;
      await new Promise((r) => setTimeout(r, 5));
      await refreshPaths(true);
      same(pathState("relay"), "off", "after recovery");
      same(pathServerStatus().failingSince, null, "recovered");
    `);
    expect(r.stderr.toString()).toBe("");
    expect(r.exitCode).toBe(0);
  });
  test("a save reports whether this server now holds the new state, in both directions and when its re-read fails", () => {
    const r = run(`
      const admin = "11111111-1111-1111-1111-111111111111";
      db.rows = [{ key: "relay", state: "open" }];
      let saved = await savePath(admin, { key: "relay", state: "open", notes: "", tested: false });
      same(saved, { key: "relay", state: "open", serverHasIt: true }, "opened");
      db.rows = [{ key: "relay", state: "off" }];
      saved = await savePath(admin, { key: "relay", state: "off", notes: "", tested: false });
      same(saved, { key: "relay", state: "off", serverHasIt: true }, "switched off");
      same(pathState("relay"), "off", "the gate reads off at once");
      // Saved in the database, but the re-read fails: the server still holds "off" and must say so.
      db.fail = true;
      await new Promise((r) => setTimeout(r, 5));
      saved = await savePath(admin, { key: "relay", state: "open", notes: "", tested: false });
      same(saved, { key: "relay", state: "open", serverHasIt: false }, "unconfirmed save");
      same(pathState("relay"), "off", "the gate still reads the last good copy");
      // A refused save changes nothing and is an error.
      db.fail = false; db.rpc = "not_admin";
      let refused = false;
      try { await savePath(admin, { key: "relay", state: "open", notes: "", tested: false }); } catch { refused = true; }
      if (!refused) throw new Error("a refused save must throw");
    `);
    expect(r.stderr.toString()).toBe("");
    expect(r.exitCode).toBe(0);
  });
});
