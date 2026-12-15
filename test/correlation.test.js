import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { io } from "socket.io-client";
import { createApp } from "../server.js";
import { correlate, GAP_MS, replaySequence } from "../correlation.js";
import { evaluate } from "../replay.js";
import { classify } from "../detect.js";

function fixture() {
  return replaySequence("student", "192.0.2.55").map((e, i) => {
    const fields = classify(e, i + 1);
    return {
      ...e,
      ...fields,
      id: i + 1,
      ts: String(i * 1000),
      kind: e.type,
      origin: "Demo",
      history: [],
      status: ["High", "Critical"].includes(fields.severity) ? "Open" : null,
    };
  });
}
test("13 events, eight alerts and one ordered case, even in reverse input order", () => {
  const groups = correlate(fixture().reverse());
  assert.equal(groups.length, 1);
  const [g] = groups;
  assert.equal(g.items.length, 13);
  assert.equal(g.alerts.length, 8);
  assert.equal(g.score, 100);
  assert.ok(g.ordered);
});
test("isolate origins, addresses, accounts, hosts and inactivity boundaries", () => {
  const item = fixture().at(-1);
  for (const field of ["ip", "origin", "actor", "host"])
    assert.equal(
      correlate([item, { ...item, id: 15, [field]: "different" }]).length,
      2,
    );
  for (const [gap, n] of [
    [GAP_MS, 1],
    [GAP_MS + 1, 2],
  ])
    assert.equal(
      correlate([item, { ...item, id: 15, ts: +item.ts + gap }]).length,
      n,
    );
  const rows = fixture();
  rows[10].ts = 99999;
  assert.equal(correlate(rows)[0].ordered, false);
});
test("replay uses inclusive event windows and handles zero predicted alerts", () => {
  const data = [{ name: "x", label: true, times: [0, 300000] }];
  assert.equal(evaluate(2, 300000, data).TP, 1);
  assert.equal(evaluate(2, 299999, data).FN, 1);
  assert.equal(evaluate(3, 300000, data).precision, null);
});
test(
  "analyst can review a group once, stale bulk writes cannot partially succeed",
  { timeout: 45000 },
  async (t) => {
    const app = await createApp({ DATA_DIR: "memory://", SIMULATE: "false" });
    app.server.listen(0, app.host);
    await once(app.server, "listening");
    t.after(() => app.close());
    const base = "http://127.0.0.1:" + app.server.address().port + "/api/";
    const call = (route, cookie = "", body, method = body ? "POST" : "GET") =>
      fetch(base + route, {
        method,
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    const login = async (role) =>
      (await call("login", "", { role, password: role + "-demo" })).headers
        .get("set-cookie")
        .split(";")[0];
    const analyst = await login("analyst"),
      viewer = await login("viewer");
    assert.equal((await call("cases")).status, 401);
    assert.equal((await call("scenario", viewer, {})).status, 403);
    const socket = io(new URL(base).origin, {
      extraHeaders: { cookie: viewer },
      transports: ["websocket"],
    });
    t.after(() => socket.disconnect());
    await once(socket, "connect", { signal: AbortSignal.timeout(6000) });
    const replayed = once(socket, "batch", {
      signal: AbortSignal.timeout(6000),
    });
    const batch = await (await call("scenario", analyst, {})).json();
    assert.equal((await replayed)[0].length, 13);
    const [g] = correlate(batch);
    const cases = async () =>
      (await (await call("cases", viewer)).json()).find((c) => c.id === g.id);
    assert.equal((await cases()).alerts.length, 8);
    const save = (user, revision) =>
      call(
        "cases/" + g.id,
        user,
        {
          note: "Checked test scenario",
          outcome: "Confirmed simulation",
          revision,
        },
        "PATCH",
      );
    assert.equal((await save(viewer, g.revision)).status, 403);
    assert.equal(
      (
        await call(
          "incidents/" + g.id,
          analyst,
          { version: 0, status: "Investigating", note: "Reviewing" },
          "PATCH",
        )
      ).status,
      200,
    );
    assert.equal((await save(analyst, g.revision)).status, 409);
    const current = await cases();
    const notification = once(socket, "batch", {
      signal: AbortSignal.timeout(6000),
    });
    const outcomes = await Promise.all([
      save(analyst, current.revision),
      save(analyst, current.revision),
    ]);
    assert.deepEqual(outcomes.map((r) => r.status).sort(), [200, 409]);
    const [updates] = await notification;
    assert.equal(updates.length, 8);
    assert.ok(updates.every((row) => row.status === "Resolved"));
    const stored = await (await call("events", viewer)).json();
    const members = stored.filter((e) => current.alerts.includes(e.id));
    assert.equal(members.length, 8);
    for (const row of members) {
      assert.equal(row.history.length, row.id === g.id ? 2 : 1);
      assert.equal(row.status, "Resolved");
      assert.equal(row.history.at(-1).caseId, g.id);
    }
    assert.equal((await cases()).status, "Resolved");
  },
);
