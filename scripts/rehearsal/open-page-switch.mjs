// SEEDS-016: a member's page stays open while an admin changes a switch.
import { chromium, signedIn, G, S, db } from "./lib.mjs";
const b = await chromium.launch();
const say = (k, v) => console.log(`${k}: ${String(v).replace(/\s+/g, " ").trim().slice(0, 700)}`);
// The member: an ordinary account, page opened once and never reloaded.
const mctx = await signedIn(b, "member3");
const m = await mctx.newPage();
const seen = [];
// The answer is in the framework's own encoding: a list of keys and a list of values, side by side.
const stateIn = (node) => { if (!node || typeof node !== "object") return null; if (Array.isArray(node.k) && Array.isArray(node.v) && node.k.includes("p2p_btc")) return node.v[node.k.indexOf("p2p_btc")]?.s ?? null; for (const v of Object.values(node)) { const got = stateIn(v); if (got) return got; } return null; };
m.on("response", async (r) => { try { if (!r.url().includes("/_serverFn/")) return; const state = stateIn(JSON.parse(await r.text())); if (state) seen.push({ at: Date.now(), state }); } catch {} });
await m.goto(G + "/p2p", { waitUntil: "networkidle" });
const opened = Date.now();
const loads = () => m.evaluate(() => performance.getEntriesByType("navigation").length + ":" + Math.round(performance.timeOrigin));
const origin = await loads();
say("member page open", `${m.url()} (document ${origin})`);

// The admin: changes "Bitcoin on P2P" in another browser session.
const actx = await b.newContext({ storageState: `${S}/admin-state.json`, viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 2 });
const a = await actx.newPage();
await a.goto(G + "/admin/markets/paths", { waitUntil: "networkidle" });
const row = a.locator("div.px-4.py-3", { has: a.getByText("Bitcoin on P2P", { exact: true }) });
say("row before", await row.locator("button").first().innerText());
await row.locator("button").first().click();
await row.locator("textarea").fill("Rehearsal on made-up accounts: switched off to watch an open page follow.");
await row.locator("fieldset label").filter({ hasText: /^\s*Off/ }).first().click();
await row.getByRole("button", { name: "Save" }).click();
const saved = Date.now();
await a.waitForTimeout(2500);
say("admin told", (await a.locator("[data-sonner-toast]").allInnerTexts()).join(" || "));
say("row after", await row.locator("button").first().innerText());
say("server check", (await a.locator("main").innerText()).match(/Server check:[^|\n]*/)?.[0]);
await a.screenshot({ path: `${S}/shots/e1-paths-saved.png`, fullPage: true });
say("stored", JSON.stringify(await db("launch_paths?select=key,state&key=eq.p2p_btc")));
say("history lines kept", (await db("launch_path_events?select=*&key=eq.p2p_btc")).length);

// The member does nothing. The open page must ask again by itself within the minute.
const deadline = saved + 75_000;
while (Date.now() < deadline && !seen.some((s) => s.at > saved && s.state === "off")) await m.waitForTimeout(1000);
const hit = seen.find((s) => s.at > saved && s.state === "off");
say("open page learned the new state", hit ? `yes, ${Math.round((hit.at - saved) / 1000)} s after the save, with no reload (document ${await loads()}, same as before: ${(await loads()) === origin})` : "NO, not within 75 s");
say("page open for", `${Math.round((Date.now() - opened) / 1000)} s`);

// Second way: the member comes back to the tab. Switch it back to early access first.
await row.locator("fieldset label").filter({ hasText: /Admins and early access/ }).first().click();
await row.locator("textarea").fill("Rehearsal: back to early access.");
await row.getByRole("button", { name: "Save" }).click();
const saved2 = Date.now();
await a.waitForTimeout(1500);
await m.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
const until = Date.now() + 15_000;
while (Date.now() < until && !seen.some((s) => s.at > saved2 && s.state === "testers")) await m.waitForTimeout(250);
const hit2 = seen.find((s) => s.at > saved2 && s.state === "testers");
say("on coming back to the tab", hit2 ? `asked again at once and got "early access" ${Math.round((hit2.at - saved2) / 100) / 10} s after the save` : "NO answer within 15 s");
say("stored at the end", JSON.stringify(await db("launch_paths?select=key,state&key=eq.p2p_btc")));
await b.close();
