// The team PIN reset with a cut-off, in a signed-in admin browser. Add "go" to run the reset; without it the dialog is only tried.
import { chromium, G, S } from "./lib.mjs";
const b = await chromium.launch();
const ctx = await b.newContext({ storageState: `${S}/admin-state.json`, viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const say = (k, v) => console.log(`${k}: ${String(v).replace(/\s+/g, " ").trim().slice(0, 900)}`);
await p.goto(G + "/admin/communication/email", { waitUntil: "networkidle" });
const panel = p.locator("div", { has: p.getByText("Seeds PIN reset", { exact: true }) }).last();
await panel.waitFor();
say("panel", await panel.innerText());
await p.getByRole("button", { name: /Reset the PINs from before a time/ }).click();
const dialog = p.getByRole("dialog");
await dialog.waitFor();
await p.waitForTimeout(800);
say("dialog", await dialog.innerText());
const reset = dialog.getByRole("button", { name: /^Reset/ });
say("button before words", `${await reset.innerText()} disabled=${await reset.isDisabled()}`);
const time = dialog.locator("input").nth(0), words = dialog.locator("input").nth(2);
await time.fill("yesterday"); await p.waitForTimeout(300);
say("bad time", await dialog.locator("text=Give the time as").first().innerText().catch(() => "(no message)"));
await time.fill("2030-01-01 00:00"); await p.waitForTimeout(800);
say("future time", await dialog.getByText(/can't be in the future/).first().innerText().catch(() => "(no message)"));
await time.fill("2026-12-01 00:00"); await p.waitForTimeout(1500);
say("time before every PIN", (await dialog.innerText()).match(/No stored PIN[^.]*\./)?.[0] ?? "(no message)");
say("button", `${await reset.innerText()} disabled=${await reset.isDisabled()}`);
await time.fill("2026-12-25 19:10"); await p.waitForTimeout(1500);
await words.fill("RESET PINS"); await p.waitForTimeout(300);
say("ready", `${await reset.innerText()} disabled=${await reset.isDisabled()}`);
await p.screenshot({ path: `${S}/shots/a1-reset-dialog.png` });
if (process.argv[2] === "go") {
  await reset.click();
  await p.waitForTimeout(3500);
  say("toast", await p.locator("[data-sonner-toast]").first().innerText().catch(() => "(no toast)"));
  say("panel after", await panel.innerText());
  await p.screenshot({ path: `${S}/shots/a2-after-reset.png`, fullPage: true });
}
await ctx.storageState({ path: `${S}/admin-state.json` });
await b.close();
