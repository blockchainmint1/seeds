// SEEDS-016: what a member sees on a page left open, across both directions of a switch, when one
// refresh fails, and on coming back to the tab. The BTC / TSD book is used because its page shows
// a notice that depends on the switch. Rehearsal database only: the book is opened and closed again.
import { chromium, signedIn, G, S, db, users } from "./lib.mjs";
const say = (k, v) => console.log(`${k}: ${String(v).replace(/\s+/g, " ").trim().slice(0, 400)}`);
const set = async (state) => {
  const r = await db("rpc/set_launch_path", { method: "POST", body: JSON.stringify({ _actor: users.admin, _key: "btc_market", _state: state, _notes: "Rehearsal on made-up accounts: an open page is watched.", _tested: false }) });
  if (r !== "ok") throw new Error("switch not saved: " + r);
  await new Promise((r) => setTimeout(r, 6500)); // the server reads the switches again within 5 seconds
};
const b = await chromium.launch();
const ctx = await signedIn(b, "member3");
const m = await ctx.newPage();
const errors = [];
m.on("pageerror", (e) => errors.push(String(e)));
await m.goto(G + "/trade/btc-tsd", { waitUntil: "networkidle" });
const doc = () => m.evaluate(() => performance.getEntriesByType("navigation").length + ":" + Math.round(performance.timeOrigin));
const first = await doc();
const notice = async () => ((await m.locator("p[role=status]").allInnerTexts())[0] ?? "(no notice: the order form is offered)");
const back = () => m.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
const until = async (test, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await test()) return true; await m.waitForTimeout(250); } return false; };
const paused = (t) => t.includes("order book is paused");
say("start, book off", await notice());

// 1. The switch is opened, and the page's next refresh fails.
await set("open");
let refused = 0;
await m.route("**/_serverFn/**", (route) => { refused++; return route.abort("failed"); });
await back();
await m.waitForTimeout(3000);
say("refresh failed", `${refused} request(s) from the page failed; the page still shows: ${await notice()}`);
say("page after the failed refresh", `same document ${(await doc()) === first}, page errors ${errors.length}, form usable ${await m.locator("body").isVisible()}`);
// 2. The next refresh works.
await m.unroute("**/_serverFn/**");
await back();
say("off to open, after the next refresh", (await until(async () => !paused(await notice()), 15000)) ? await notice() : "NOT UPDATED: " + (await notice()));
await m.screenshot({ path: `${S}/shots/g1-open-page-now-open.png` });
// Something the member has typed must survive the redraw.
const field = m.locator("input[inputmode=decimal], input[type=number], input[type=text]").first();
const typed = (await field.count()) ? (await field.fill("0.125"), true) : false;
// 3. The other direction, by coming back to the tab.
await set("off");
await back();
say("open to off, on coming back to the tab", (await until(async () => paused(await notice()), 15000)) ? await notice() : "NOT UPDATED: " + (await notice()));
say("what the member had typed", typed ? `still there after the redraw: ${(await field.inputValue()) === "0.125"}` : "no field on this page to type in");
// 4. And to early access, left alone: the page asks by itself within the minute.
await set("testers");
const t0 = Date.now();
const ok = await until(async () => (await notice()).includes("early-access accounts only"), 75000);
say("off to early access, page left alone", ok ? `${await notice()} (${Math.round((Date.now() - t0) / 1000)} s after the server had it)` : "NOT UPDATED: " + (await notice()));
await set("off");
say("same document throughout", `${(await doc()) === first}; page errors ${errors.length}`);
say("stored at the end", JSON.stringify(await db("launch_paths?select=key,state&key=eq.btc_market")));
await b.close();
