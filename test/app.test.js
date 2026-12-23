import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../server.js";
import { score } from "../detect.js";
import model from "../ml/model.json" with { type: "json" };
import { io } from "socket.io-client";
import { once } from "node:events";

test("model matches sklearn reference scores", () => {
  for (const [i, x] of [
    [400, 60],
    [50000, 9000],
  ].entries())
    assert.ok(Math.abs(score(...x) - model.checks[i]) < 1e-10);
  assert.ok(
    score(400, 60) < model.threshold && score(50000, 9000) > model.threshold,
  );
});
test("demo cannot bind externally", () =>
  assert.rejects(createApp({ HOST: "0.0.0.0" })));
test("API integration", { timeout: 45000 }, async (t) => {
  const key = "x".repeat(36);
  const app = await createApp({
    DATA_DIR: "memory://",
    DEMO: "false",
    INGEST_KEY: key,
    ANALYST_PASSWORD: key + "a",
    VIEWER_PASSWORD: key + "v",
  });
  t.after(() => app.close());
  app.server.listen(0, app.host);
  await once(app.server, "listening");
  const base = "http://127.0.0.1:" + app.server.address().port;
  const call = (path, body, headers = {}, method = body ? "POST" : "GET") =>
    fetch(base + "/api/" + path, {
      headers: { "content-type": "application/json", ...headers },
      method,
      body: JSON.stringify(body),
    });
  const login = async (role) => ({
    cookie: (await call("login", { role, password: key + role[0] })).headers
      .get("set-cookie")
      .split(";")[0],
  });
  const viewer = await login("viewer"),
    analyst = await login("analyst");
  const auth = { authorization: "Bearer " + key };
  await t.test("access boundaries", async () => {
    assert.equal((await call("events")).status, 401);
    assert.equal((await call("demo", {}, analyst)).status, 403);
    assert.equal((await call("ingest", {}, viewer)).status, 403);
    assert.equal((await call("ingest", { ip: "bad" }, auth)).status, 400);
    assert.equal(
      (await call("login", { role: "viewer", password: "bad" })).status,
      401,
    );
  });
  const socket = io(base, { extraHeaders: viewer, transports: ["websocket"] });
  t.after(() => socket.disconnect());
  await once(socket, "connect");
  const event = once(socket, "event");
  await t.test("concurrent correlation and socket delivery", async () => {
    const responses = await Promise.all(
      Array.from({ length: 5 }, () =>
        call(
          "ingest",
          { type: "failure", ip: "192.0.2.1", actor: "test", host: "local" },
          auth,
        ),
      ),
    );
    assert.ok(responses.every((r) => r.status === 201));
    assert.equal((await event)[0].severity, "Medium");
    const rows = await (await call("events", undefined, viewer)).json();
    assert.equal(rows.length, 5);
    assert.equal(rows.filter((r) => r.status === "Open").length, 1);
  });
  await t.test(
    "shared library authorization, validation, retrieval and removal",
    async () => {
      const criteria = {
        q: "kind:failure -host:test",
        page: 1,
        hours: 6,
        severity: "Medium",
        status: "",
      };
      const data = { name: "Failures", criteria };
      assert.equal((await call("library")).status, 401);
      assert.equal((await call("library", data, viewer)).status, 403);
      assert.equal(
        (await call("library", { name: "x", event: 999 }, analyst)).status,
        404,
      );
      assert.equal(
        (
          await call(
            "library",
            { name: "x", criteria: { ...criteria, hours: 0 } },
            analyst,
          )
        ).status,
        400,
      );
      assert.equal((await call("library", data, analyst)).status, 201);
      assert.equal(
        (await call("library", { name: "Review source", event: 5 }, analyst))
          .status,
        201,
      );
      const [mark, search] = await (
        await call("library", undefined, viewer)
      ).json();
      assert.deepEqual(search.criteria, criteria);
      assert.equal(mark.event.id, 5);
      assert.equal(mark.event.ip, "192.0.2.1");
      assert.equal(
        (await call("library/" + mark.id, {}, viewer, "DELETE")).status,
        403,
      );
      for (const item of [mark, search])
        assert.equal(
          (await call("library/" + item.id, {}, analyst, "DELETE")).status,
          200,
        );
      assert.deepEqual(
        await (await call("library", undefined, viewer)).json(),
        [],
      );
    },
  );
  await t.test("permissions and conflicting edits", async () => {
    const edit = (user) =>
      call(
        "incidents/5",
        { status: "Resolved", note: "Reviewed", version: 0 },
        user,
        "PATCH",
      );
    assert.equal((await edit(viewer)).status, 403);
    assert.equal((await edit(analyst)).status, 200);
    assert.equal((await edit(analyst)).status, 409);
    assert.equal(
      (await (await call("events", undefined, viewer)).json())[0].history[0]
        .note,
      "Reviewed",
    );
  });
  await t.test(
    "retry keys prevent duplicate events and reject conflicting payloads",
    async () => {
      const headers = { ...auth, "Idempotency-Key": "device.42:message-7" };
      const data = {
        type: "failure",
        host: "device-42",
        actor: "demo",
        ip: "192.0.2.7",
      };
      const attempts = await Promise.all(
        Array.from({ length: 6 }, () => call("ingest", data, headers)),
      );
      assert.deepEqual(
        attempts.map((r) => r.status).sort(),
        [200, 200, 200, 200, 200, 201],
      );
      const ids = await Promise.all(
        attempts.map(async (r) => (await r.json()).id),
      );
      assert.equal(new Set(ids).size, 1);
      assert.equal(
        (await call("ingest", { ...data, actor: "other" }, headers)).status,
        409,
      );
      const events = await (await call("events", undefined, viewer)).json();
      assert.equal(events.filter((r) => r.ip === data.ip).length, 1);
      assert.equal(events[0].severity, "Medium");
      assert.ok(!("delivery_key" in events[0]));
    },
  );
  await t.test("PDF and logout", async () => {
    assert.equal(
      (await (await call("report", undefined, viewer)).text()).slice(0, 4),
      "%PDF",
    );
    await call("logout", {}, viewer);
    assert.equal((await call("events", undefined, viewer)).status, 401);
  });
});
