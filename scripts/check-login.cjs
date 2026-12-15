const assert = require("node:assert/strict");
module.exports = async function checkLogin(p) {
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const newest = () =>
    p.locator(".sign-scroll tbody tr").first().locator("td").allTextContents();
  await click("Try login failures");
  await p.getByRole("heading", { name: "Login Security Lab" }).waitFor();
  await click("Two users, one IP");
  assert.deepEqual((await newest()).slice(-2), ["High", "Medium"]);
  await click("One user, two IPs");
  assert.deepEqual((await newest()).slice(-2), ["Medium", "High"]);
  await click("Reset");
  await p.getByLabel("Practice user").selectOption("Sam");
  await p.getByRole("combobox", { name: "Network" }).selectOption("192.0.2.20");
  for (let i = 0; i < 5; i++) await click("Record failed login");
  assert.deepEqual((await newest()).slice(1), [
    "Sam",
    "192.0.2.20",
    "Failed",
    "High",
    "High",
  ]);
  await click("Record successful login");
  assert.deepEqual((await newest()).slice(-3), ["Successful", "Low", "Low"]);
  await click("Advance 6 minutes");
  assert.deepEqual(await p.locator(".sign-meter strong").allTextContents(), [
    "0",
    "0",
  ]);
  await click("Event logs");
  await p.getByPlaceholder("Search events…").fill("192.0.2.20");
  assert.equal(
    await p.locator("tbody").getByText("Failed login", { exact: true }).count(),
    0,
  );
  await click("Login lab");
  assert.equal(await p.locator(".sign-scroll tbody tr").count(), 6);
  await click("Reset");
  await click("Overview");
  console.log("Login lab passed for both rules, clock, history and reset.");
};
