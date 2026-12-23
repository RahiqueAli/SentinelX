const { chromium } = require("playwright");
(async () => {
  const assert = require("node:assert/strict");
  const { createApp } = await import("./server.js");
  const app = await createApp({ DATA_DIR: "memory://", SIMULATE: "false" });
  app.server.listen(0, app.host);
  await require("node:events").once(app.server, "listening");
  const b = await chromium
    .launch({ channel: process.env.SX_BROWSER || undefined })
    .catch(async (e) => {
      await app.close();
      throw e;
    });
  try {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 960 } });
    const p = await ctx.newPage();
    p.setDefaultTimeout(5000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text());
    });
    const click = (s) => p.getByText(s, { exact: true }).first().click();
    await p.goto("http://127.0.0.1:" + app.server.address().port);
    await click("Open demo");
    await p.waitForSelector("tbody tr");
    await p.waitForTimeout(550);
    if (process.env.SCREENSHOTS) await p.screenshot({ path: "overview.png" });
    await click("Event logs");
    await p.getByLabel("Search events").fill("kind:failure");
    await p.locator("tbody tr").first().click();
    await p.getByLabel("Shared bookmark note").fill("Verify login history");
    await click("Bookmark event");
    await p.getByText("Saved in Event logs and Incidents.").waitFor();
    await p.keyboard.press("Escape");
    await p.locator(".shelf summary").click();
    await p.getByLabel("Search name").fill("Failures");
    await click("Save current search");
    await p.locator(".hunt-entry").filter({ hasText: "Failures" }).waitFor();
    await click("Clear filters");
    await p.locator(".hunt-entry").filter({ hasText: "Failures" }).click();
    assert.equal(
      await p.getByLabel("Search events").inputValue(),
      "kind:failure",
    );
    const exportFile = p.waitForEvent("download");
    await p.getByRole("button", { name: /Export .*JSON/ }).click();
    const matches = JSON.parse(
      require("node:fs").readFileSync(await (await exportFile).path(), "utf8"),
    );
    assert.ok(matches.length > 0 && matches.every((e) => e.kind === "failure"));
    await p
      .locator(".hunt-entry")
      .filter({ hasText: "Verify login history" })
      .click();
    await click("Find same IP");
    assert.match(await p.getByLabel("Search events").inputValue(), /^ip:/);
    await click("Overview");
    await require("./scripts/check-cases.cjs")(p, !!process.env.SCREENSHOTS);
    await require("./scripts/check-login.cjs")(p);
    await click("Simulate alert");
    await p.getByText("Evidence timeline").waitFor();
    assert.equal(await p.locator(".evidence li").count(), 5);
    const caseDownload = p.waitForEvent("download");
    await click("Download case JSON");
    const file = JSON.parse(
      require("node:fs").readFileSync(
        await (await caseDownload).path(),
        "utf8",
      ),
    );
    assert.equal(file.timeline.length, 5);
    assert.equal(file.simulated, true);
    if (process.env.SCREENSHOTS) await p.screenshot({ path: "timeline.png" });
    await p.locator("dialog select").selectOption("Resolved");
    await p.fill("textarea", "Verified simulated login alert.");
    await click("Save update");
    await p.waitForSelector("dialog", { state: "hidden" });
    await p.reload();
    await p.waitForSelector("tbody tr");
    await p.locator("tbody tr").first().click();
    await p.getByText("Verified simulated login alert.").waitFor();
    await p.keyboard.press("Escape");
    const dl = p.waitForEvent("download");
    await click("PDF report");
    console.log((await dl).suggestedFilename());
    await click("Learn");
    assert.equal(new URL(p.url()).hash, "#learn");
    await p.reload();
    await p.getByRole("button", { name: /Review case/ }).waitFor();
    await p.getByText("Rule preview").waitFor();
    if (process.env.SCREENSHOTS)
      await p.screenshot({ path: "learn.png", fullPage: true });
    await p.getByLabel("Alert threshold").press("ArrowRight");
    await p.getByText(/No high alerts/).waitFor();
    await click("Reset to 5");
    await p.getByText(/1 high alert · First at attempt 5/).waitFor();
    await click("False positive");
    await p.getByText(/A warning that turns/).waitFor();
    for (const [n, answer] of [1, 0, 2, 1].entries()) {
      await p.locator(".answer").nth(answer).click();
      await click(n === 3 ? "Show score" : "Next question");
    }
    await p.getByText("4 of 4 correct").waitFor();
    await click("Try again");
    await p.locator(".answer").first().click();
    await p.getByText("Look again.").waitFor();
    await p.getByRole("button", { name: /Review case/ }).click();
    await p.getByText("Verified simulated login alert.").waitFor();
    await p.keyboard.press("Escape");
    await click("Run practice case");
    await p.locator("dialog").getByText("Evidence timeline").waitFor();
    await click("Show all 10 records");
    assert.equal(await p.locator(".evidence li").count(), 10);
    await p.keyboard.press("Escape");
    await p.setViewportSize({ width: 390, height: 844 });
    for (const s of [
      "Overview",
      "Event logs",
      "Incidents",
      "IP activity",
      "Detections",
      "Cases",
      "Replay lab",
      "Login lab",
      "Learn",
    ]) {
      await p.locator("nav button").filter({ hasText: s }).click();
      assert.equal(await p.evaluate(() => document.body.scrollWidth), 390, s);
      if (process.env.SCREENSHOTS && s === "Overview")
        await p.screenshot({ path: "phone.png", fullPage: true });
    }
    await p.getByLabel("Sign out").click();
    await p.locator("select").selectOption("viewer");
    await click("Open demo");
    await p.getByRole("button", { name: /Review case/ }).waitFor();
    assert.equal(await p.getByText("Simulate alert").count(), 0);
    assert.equal(await p.getByText("Run practice case").count(), 0);
    await click("Cases");
    assert.equal(await p.getByText("Replay 13 events").count(), 0);
    assert.equal(await p.getByText("Save case decision").count(), 0);
    await click("Learn");
    await click("Explore event logs");
    await p.waitForSelector("tbody tr");
    const { labConfig } = await import("./lab.js");
    const config = labConfig();
    const lab = await createApp(config);
    lab.server.listen(0, lab.host);
    await require("node:events").once(lab.server, "listening");
    try {
      const live = await p.context().newPage();
      live.setDefaultTimeout(8000);
      live.on("pageerror", (e) => errors.push(e.message));
      const url = "http://127.0.0.1:" + lab.server.address().port;
      await live.goto(url);
      const demoCalls = [];
      const track = (request) => {
        if (request.url().includes("/api/")) demoCalls.push(request.url());
      };
      live.on("request", track);
      await live.getByRole("link", { name: "Try instant demo" }).click();
      await live.getByText("Offline demo").waitFor();
      await live.waitForSelector("tbody tr");
      await live.getByText("Simulate alert").click();
      await live.locator("dialog").waitFor();
      await live.keyboard.press("Escape");
      live.off("request", track);
      assert.deepEqual(demoCalls, []);
      await live.getByRole("button", { name: "Sign out" }).click();
      await live.getByPlaceholder("Password").waitFor();
      assert.equal((await live.request.get(url + "/api/events")).status(), 401);
      await live.getByPlaceholder("Password").fill(config.ANALYST_PASSWORD);
      await live.getByRole("button", { name: "Sign in" }).click();
      await live.getByText("Sign-in logging on").waitFor();
      await live
        .locator("nav button")
        .filter({ hasText: "Event logs" })
        .click();
      await live.getByText("Successful login", { exact: true }).click();
      await live
        .locator("dialog")
        .getByText("Sign-in", { exact: true })
        .waitFor();
      await live.keyboard.press("Escape");
      const other = await b.newPage();
      await other.goto(url);
      await other.locator("select").selectOption("viewer");
      await other.getByPlaceholder("Password").fill(config.VIEWER_PASSWORD);
      await other.getByRole("button", { name: "Sign in" }).click();
      await live.locator("tbody tr").nth(1).waitFor();
      const rows = await (await live.request.get(url + "/api/events")).json();
      assert.deepEqual(
        rows.map((row) => row.actor),
        ["viewer", "analyst"],
      );
      assert.ok(
        rows.every(
          (row) => row.origin === "Sign-in" && row.host === "sentinelx",
        ),
      );
      assert.ok(!JSON.stringify(rows).includes(config.ANALYST_PASSWORD));
      await p.reload();
      await p.getByText("Simulated data").waitFor();
      await other.close();
      await live.close();
      console.log("Live lab and independent demo sessions passed");
    } finally {
      await lab.close();
    }
    assert.deepEqual(errors, []);
    console.log("Browser checks passed");
  } finally {
    await b.close();
    await app.close();
  }
})();
