/**
 * Launch paths: the current switch for each money path (pure; no I/O).
 *
 * Every gate in the app asks pathOpenTo(key, tester). The answer comes from a snapshot of the
 * launch_paths table: the server refreshes it before each request (paths.server.ts), the browser
 * gets it with the page and asks again while the page stays open. Where the table has no row, or
 * before the first read, the path's default in registry.ts applies (what production ran on
 * Dec 25 2026; four of them are "open"). After a good read, a failed read changes nothing.
 */
import { PATH_BY_KEY, type PathKey, type PathState } from "./registry";

let snapshot: Partial<Record<PathKey, PathState>> = {};

// Pages that draw from the snapshot (audit SEEDS-016). A component reads the switches while it
// renders, and nothing tells React when they change, so a page left open kept its old notice
// until something else redrew it. usePathStates (use-path-states.ts) subscribes a component
// here; the root route calls announcePathStates after it has applied a change.
const listeners = new Set<() => void>();
let version = 0;
let unannounced = false;
export function subscribePathStates(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
export function pathStatesVersion(): number { return version; }
/** Redraws every subscribed component if a gate answers differently since the last call. Never call it while rendering. */
export function announcePathStates(): void {
  if (!unannounced) return;
  unannounced = false;
  version++;
  for (const fn of [...listeners]) fn();
}

export function applyPathStates(states: Partial<Record<string, string>> | null | undefined): void {
  const next: Partial<Record<PathKey, PathState>> = {};
  for (const [key, state] of Object.entries(states ?? {})) {
    const def = PATH_BY_KEY[key as PathKey];
    if (!def || (state !== "off" && state !== "testers" && state !== "open")) continue;
    // A path that can't tell testers apart treats "testers" as off (see registry.testerStage).
    next[def.key] = state === "testers" && !def.testerStage ? "off" : state;
  }
  const before = currentPathStates();
  snapshot = next;
  const after = currentPathStates();
  if ((Object.keys(after) as PathKey[]).some((k) => after[k] !== before[k])) unannounced = true;
}

/** Every path's current state, in registry order. */
export function currentPathStates(): Record<PathKey, PathState> {
  return Object.fromEntries((Object.keys(PATH_BY_KEY) as PathKey[]).map((k) => [k, pathState(k)])) as Record<PathKey, PathState>;
}
/** True when `states` would change what any gate answers now. Unknown keys and values are ignored, as applyPathStates ignores them. */
export function pathStatesDiffer(states: Partial<Record<string, string>> | null | undefined): boolean {
  if (!states) return false;
  const before = snapshot, flag = unannounced;
  const now = currentPathStates();
  applyPathStates(states);
  const next = currentPathStates();
  snapshot = before;
  unannounced = flag;
  return (Object.keys(now) as PathKey[]).some((k) => now[k] !== next[k]);
}

export function pathState(key: PathKey): PathState {
  return snapshot[key] ?? PATH_BY_KEY[key].defaultState;
}

/** May this caller use the path? `tester` = admin or early-access member. */
export function pathOpenTo(key: PathKey, tester: boolean): boolean {
  const s = pathState(key);
  return s === "open" || (s === "testers" && tester);
}

/** Open to every member. */
export function pathOpen(key: PathKey): boolean {
  return pathState(key) === "open";
}

/** For the three-stage rule files (Monero, TRON USDT, new-chain sends). */
export function pathStage(key: PathKey): "review" | "testers" | "open" {
  const s = pathState(key);
  return s === "off" ? "review" : s;
}

/** Tests only: run `fn` with these states, then put the snapshot back. */
export function withPathStates<T>(states: Partial<Record<PathKey, PathState>>, fn: () => T): T {
  const before = snapshot;
  snapshot = { ...before, ...states };
  try { return fn(); } finally { snapshot = before; }
}
