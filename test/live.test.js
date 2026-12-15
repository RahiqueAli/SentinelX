import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:net";
import { once } from "node:events";
import { createApp } from "../server.js";
import { labConfig } from "../lab.js";

// Local sink for Nodemailer's SMTP dialogue. Never forwards a message.
async function inbox(t) {
  const messages = [];
  const sockets = new Set();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("error", () => socket.destroy());
    socket.setEncoding("utf8");
    socket.write("220 localhost ESMTP\r\n");
    let pending = "",
      body = null;
    socket.on("data", (chunk) => {
      const lines = (pending + chunk).split("\r\n");
      pending = lines.pop();
      for (const line of lines) {
        if (body !== null) {
          if (line !== ".") {
            body.push(line);
            continue;
          }
          messages.push(body.join("\n"));
          body = null;
          socket.write("250 received\r\n");
          server.emit("delivered");
        } else if (line === "DATA") {
          body = [];
          socket.write("354 send body\r\n");
        } else if (line === "QUIT") socket.end("221 bye\r\n");
        else socket.write("250 OK\r\n");
      }
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    for (const socket of sockets) socket.destroy();
    server.close();
  });
  return { server, messages };
}

test(
  "live lab sign-in audit and local email delivery",
  { timeout: 45000 },
  async (t) => {
    const box = await inbox(t);
    const config = labConfig();
    const lab = await createApp({
      ...config,
      SMTP_URL: "smtp://127.0.0.1:" + box.server.address().port,
      ALERT_FROM: "sentinel@example.invalid",
      ALERT_TO: "analyst@example.invalid",
    });
    t.after(() => lab.close());
    lab.server.listen(0, lab.host);
    await once(lab.server, "listening");
    const base = "http://127.0.0.1:" + lab.server.address().port + "/api/";
    const post = (route, body, headers = {}) =>
      fetch(base + route, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(body),
      });
    const session = await post("login", {
      role: "analyst",
      password: config.ANALYST_PASSWORD,
    });
    const cookie = session.headers.get("set-cookie").split(";")[0];
    const list = async () =>
      (await fetch(base + "events", { headers: { cookie } })).json();
    await t.test(
      "records only allowlisted fields and ignores forwarded IPs",
      async () => {
        const invalid = await post(
          "login",
          { role: "invalid-role", password: "private-token" },
          { "x-forwarded-for": "192.0.2.11" },
        );
        assert.equal(invalid.status, 401);
        const rows = await list();
        assert.deepEqual(
          rows.map((e) => [e.actor, e.kind, e.origin, e.ip]),
          [
            ["unknown", "failure", "Sign-in", "127.0.0.1"],
            ["analyst", "login", "Sign-in", "127.0.0.1"],
          ],
        );
        for (const secret of [
          config.ANALYST_PASSWORD,
          cookie,
          "private-token",
          "invalid-role",
        ])
          assert.ok(!JSON.stringify(rows).includes(secret));
      },
    );
    const auth = { authorization: "Bearer " + config.INGEST_KEY };
    const payload = {
      type: "privilege",
      ip: "192.0.2.11",
      host: "lab-01",
      actor: "lab-user",
    };
    await t.test(
      "invalid inputs and cross-origin writes are rejected",
      async () => {
        assert.equal(
          (await post("ingest", { ...payload, type: { toString: null } }, auth))
            .status,
          400,
        );
        assert.equal(
          (await post("ingest", payload, { ...auth, origin: "null" })).status,
          403,
        );
        assert.equal((await list()).length, 2);
      },
    );
    await t.test("critical API event reaches loopback SMTP inbox", async () => {
      assert.equal((await post("ingest", payload, auth)).status, 201);
      const delivery = once(box.server, "delivered", {
        signal: AbortSignal.timeout(8000),
      });
      const response = await post(
        "ingest",
        { ...payload, type: "malware" },
        auth,
      );
      assert.equal(response.status, 201);
      const { id } = await response.json();
      await delivery;
      assert.equal(box.messages.length, 1);
      const message = box.messages[0];
      assert.ok(message.includes("Subject: SentinelX critical event #" + id));
      assert.match(message, /Malware detected on lab-01/);
      assert.ok(!message.includes(config.INGEST_KEY));
    });
  },
);
