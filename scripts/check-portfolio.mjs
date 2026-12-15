import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import checkCases from "./check-cases.cjs";
import checkLogin from "./check-login.cjs";
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ offline: true });
  const p = await ctx.newPage();
  p.setDefaultTimeout(6000);
  const external = [],
    errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (r) => {
    if (/^https?:/.test(r.url())) external.push(r.url());
  });
  p.on("websocket", (s) => external.push(s.url()));
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await p.goto(pathToFileURL(resolve("dist/index.html")).href);
  await p.getByText("Offline demo", { exact: true }).waitFor();
  await checkCases(p);
  await checkLogin(p);
  await click("Simulate alert");
  await p.locator(".evidence li").nth(4).waitFor();
  await p.locator("dialog select").selectOption("Resolved");
  await p.fill("textarea", "Practice alert reviewed.");
  await click("Save update");
  await click("Learn");
  await p.getByRole("button", { name: /Review case/ }).click();
  await p.getByText("Practice alert reviewed.").waitFor();
  await p.keyboard.press("Escape");
  await click("Sign out");
  await p.locator("select").selectOption("viewer");
  await click("Open demo");
  await p.locator("tbody tr").first().waitFor();
  assert.equal(await p.getByText("Simulate alert").count(), 0);
  await p.reload();
  await p.getByText("Simulate alert").waitFor();
  assert.equal(await p.getByText("Practice alert reviewed.").count(), 0);
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log(
    "Offline Chromium workflow passed with zero HTTP or WebSocket requests.",
  );
} finally {
  await browser.close();
}
