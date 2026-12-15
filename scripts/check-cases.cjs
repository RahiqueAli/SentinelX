const assert = require("node:assert/strict");
module.exports = async function checkCases(p, screenshots = false) {
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await click("Cases");
  await click("Replay 13 events");
  await p.getByText("Four stages in order", { exact: true }).waitFor();
  assert.equal(await p.locator(".phase").count(), 4);
  assert.ok((await p.locator(".sequence").boundingBox()).height < 240);
  assert.equal(await p.locator(".case-facts b").nth(1).textContent(), "8");
  await p.mouse.move(0, 0);
  if (screenshots) await p.screenshot({ path: "investigations.png" });
  const file = p.waitForEvent("download");
  await click("Export investigation");
  const result = JSON.parse(
    require("node:fs").readFileSync(await (await file).path(), "utf8"),
  );
  assert.equal(result.alerts.length, 8);
  assert.equal(result.items.length, 13);
  assert.ok(result.ordered);
  await p.locator(".phase.transfer").click();
  await p.getByRole("heading", { name: "Unusual data transfer" }).waitFor();
  await p.keyboard.press("Escape");
  await p
    .getByLabel("Case decision", { exact: true })
    .selectOption("Confirmed simulation");
  await p
    .getByLabel("Case review note")
    .fill("Validated all four stages of the training sequence.");
  await click("Save case decision");
  await p.getByText("Saved on 8 linked alerts.").waitFor();
  await p.getByText("Review history · 1").click();
  await p
    .getByText("Validated all four stages of the training sequence.")
    .waitFor();
  await p.getByLabel("Case filter").selectOption("Resolved");
  await p.getByLabel("Find a case").fill(result.actor);
  assert.equal(await p.locator(".queue-list button").count(), 1);
  await click("Replay lab");
  const r = p.getByLabel("Failure threshold");
  await r.press("ArrowRight");
  await p.mouse.move(0, 0);
  if (screenshots) await p.screenshot({ path: "backtest.png" });
  await click("Show errors only");
  const outcomes = await p.locator(".replay tbody tr").count();
  assert.ok(outcomes > 0 && outcomes < 16);
  await click("Restore server settings");
  assert.equal(await p.locator(".replay tbody tr").count(), 16);
  await click("Overview");
  console.log(
    "Case replay, evidence export, group decision and backtest passed.",
  );
};
