/**
 * A page left open is drawn again when a switch changes (audit SEEDS-016).
 *
 * A component reads the switches while it renders, through pathOpenTo and the rules built on it.
 * Found in a signed-in browser: the open page received the new state within seconds, and the
 * notice on screen stayed as it was until something else redrew the component.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { announcePathStates, applyPathStates, pathState, pathStatesDiffer, pathStatesVersion, subscribePathStates } from "./state";

afterAll(() => { applyPathStates({}); announcePathStates(); });

describe("the switch store tells subscribed components about a change", () => {
  test("a change is announced once, to every subscriber, and not again", () => {
    applyPathStates({}); announcePathStates();
    let a = 0, b = 0;
    const offA = subscribePathStates(() => { a++; });
    const offB = subscribePathStates(() => { b++; });
    const v = pathStatesVersion();
    expect(pathState("btc_market")).toBe("off");
    applyPathStates({ btc_market: "open" });
    expect([a, b]).toEqual([0, 0]); // applying happens while a page renders; nothing is told yet
    announcePathStates();
    expect([a, b, pathStatesVersion()]).toEqual([1, 1, v + 1]);
    announcePathStates();
    expect([a, b, pathStatesVersion()]).toEqual([1, 1, v + 1]);
    offA();
    applyPathStates({ btc_market: "off" });
    announcePathStates();
    expect([a, b]).toEqual([1, 2]);
    offB();
  });

  test("the same answers again, or a state no gate reads differently, announce nothing", () => {
    applyPathStates({ btc_market: "testers" }); announcePathStates();
    let n = 0;
    const off = subscribePathStates(() => { n++; });
    applyPathStates({ btc_market: "testers" });
    applyPathStates({ btc_market: "testers", withdraw: "open" }); // withdraw is open by default
    applyPathStates({ btc_market: "testers", not_a_path: "open", pin: "sideways" });
    announcePathStates();
    expect(n).toBe(0);
    off();
  });

  test("asking whether states differ changes nothing and announces nothing", () => {
    applyPathStates({}); announcePathStates();
    let n = 0;
    const off = subscribePathStates(() => { n++; });
    expect(pathStatesDiffer({ btc_market: "open" })).toBe(true);
    expect(pathState("btc_market")).toBe("off");
    announcePathStates();
    expect(n).toBe(0);
    off();
  });

  test("a change applied twice before the announcement is announced once", () => {
    applyPathStates({}); announcePathStates();
    let n = 0;
    const off = subscribePathStates(() => { n++; });
    applyPathStates({ btc_market: "open" });
    applyPathStates({ btc_market: "open" });
    announcePathStates();
    expect(n).toBe(1);
    off();
  });
});

// ---------------------------------------------------------------------------------------------
// Which page files draw from the switches. Worked out from the source: every exported rule that
// reads the switches, directly or through another rule, and every .tsx file that names one.

const SRC = join(import.meta.dir, "..", "..");
const walk = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? walk(path) : [path];
});
const withoutComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const files = walk(SRC).filter((f) => /\.tsx?$/.test(f) && !f.includes(".test."));
const BASE = ["pathOpenTo", "pathOpen", "pathStage", "pathState", "currentPathStates"];
const names = (list: Iterable<string>, text: string) => [...list].filter((n) => new RegExp(`(?<![\\w.])${n}\\b`).test(text));

function readers(): Set<string> {
  type Unit = { file: string; name: string; exported: boolean; body: string };
  const units: Unit[] = [];
  for (const file of files) {
    // Rules a browser can run: not server files, and not the store itself.
    if (!file.endsWith(".ts") || /\.(server|functions)\.ts$/.test(file) || file.endsWith(join("paths", "state.ts")) || file.includes(`${join("src", "integrations")}`)) continue;
    const text = withoutComments(readFileSync(file, "utf8"));
    const starts = [...text.matchAll(/^(export )?(?:async )?(?:function\*?|const|let) (\w+)/gm)];
    starts.forEach((m, i) => units.push({ file, name: m[2]!, exported: Boolean(m[1]), body: text.slice(m.index! + m[0].length, starts[i + 1]?.index ?? text.length) }));
  }
  const exported = new Set<string>();
  const local = new Map<string, Set<string>>();
  for (let changed = true; changed; ) {
    changed = false;
    for (const u of units) {
      const mine = local.get(u.file) ?? new Set<string>();
      if (u.exported ? exported.has(u.name) : mine.has(u.name)) continue;
      const known = [...BASE, ...exported, ...mine].filter((n) => n !== u.name);
      if (names(known, u.body).length === 0) continue;
      if (u.exported) exported.add(u.name); else local.set(u.file, mine.add(u.name));
      changed = true;
    }
  }
  return exported;
}

describe("every page file that draws from the switches is drawn again on a change", () => {
  const all = readers();
  const pages = files.filter((f) => f.endsWith(".tsx")).map((file) => {
    const text = withoutComments(readFileSync(file, "utf8"));
    return { file: file.slice(SRC.length + 1), uses: names([...BASE, ...all], text), subscribed: text.includes("usePathStates()") };
  }).filter((p) => p.uses.length > 0);

  test("the analysis finds the rules and pages it should", () => {
    for (const rule of ["nativeBtcMarketStage", "retiredMarketProblem", "swapPairForCoinSymbol", "depositStates", "rowActions", "availableSwapOptions", "sendBlocker", "p2pMirrorStage"]) expect(all.has(rule)).toBe(true);
    const found = pages.map((p) => p.file);
    for (const page of ["components/trade/TradeTerminal.tsx", "routes/swap.tsx", "routes/_authenticated/account.balances.index.tsx", "components/p2p/desk.tsx"]) expect(found).toContain(page);
    expect(pages.length).toBeGreaterThanOrEqual(12);
  });

  test("each of them calls usePathStates()", () => {
    // A new page that reads a switch while it renders fails here until its component calls
    // usePathStates() at the top (src/lib/paths/use-path-states.ts).
    expect(pages.filter((p) => !p.subscribed).map((p) => `${p.file} reads ${p.uses.join(", ")}`)).toEqual([]);
  });

  test("the root route announces a change after it applies one, on both ways in", () => {
    const root = withoutComments(readFileSync(join(SRC, "routes", "__root.tsx"), "utf8"));
    // On the timer and on coming back to the tab.
    expect(root).toMatch(/applyPathStates\(states\);\s*announcePathStates\(\);\s*await router\.invalidate\(\);/);
    // When a page load brought new states: after the render, never during it.
    expect(root).toMatch(/useEffect\(\(\) => \{ announcePathStates\(\); \}\);/);
  });
});
