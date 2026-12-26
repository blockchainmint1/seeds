import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import { readFileSync } from "node:fs";
export const S = process.env.REHEARSAL_DIR;
if (!S) throw new Error("Set REHEARSAL_DIR to the folder setup.sh made.");
export const G = "http://127.0.0.1:8000";
const env = Object.fromEntries(readFileSync(`${S}/selfhost/apps/seeds/.env`, "utf8").split("\n").filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
export const ANON = env.ANON_KEY, SERVICE = env.SERVICE_ROLE_KEY;
export const users = Object.fromEntries(readFileSync(`${S}/users.txt`, "utf8").trim().split("\n").map((l) => l.split(" ")));
export async function session(name) {
  const r = await fetch(`${G}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "content-type": "application/json" }, body: JSON.stringify({ email: `${name}@rehearsal.test`, password: "Rehearsal-pass-1" }) });
  if (!r.ok) throw new Error("sign-in failed " + r.status + " " + (await r.text()));
  return r.json();
}
/** A browser context signed in as one made-up account, the way the app itself keeps a session. */
export async function signedIn(browser, name, opts = {}) {
  const s = await session(name);
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: opts.scale ?? 1 });
  await ctx.addInitScript(([k, v]) => { try { if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch {} }, ["sb-127-auth-token", JSON.stringify(s)]);
  return ctx;
}
export const db = async (path, init = {}) => {
  const r = await fetch(`${G}/rest/v1/${path}`, { ...init, headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}`, "content-type": "application/json", ...(init.headers ?? {}) } });
  const t = await r.text();
  if (!r.ok) throw new Error(`${path}: ${r.status} ${t}`);
  return t ? JSON.parse(t) : null;
};
export const sink = async (path, body) => (await fetch(`http://127.0.0.1:8025${path}`, body ? { method: "POST", body: JSON.stringify(body) } : undefined)).json();
export { chromium };
