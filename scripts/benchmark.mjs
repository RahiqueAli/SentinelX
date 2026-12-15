import { once } from "node:events";
import { createApp } from "../server.js";
import { labConfig } from "../lab.js";
import { sample } from "../detect.js";
import assert from "node:assert/strict";
const config = { ...labConfig(), AUDIT_SIGN_INS: "false" };
const app = await createApp(config);
app.server.listen(0, app.host);
await once(app.server, "listening");
try {
  const base = "http://127.0.0.1:" + app.server.address().port + "/api/";
  const elapsed = [];
  const start = performance.now();
  for (let batch = 0; batch < 10; batch++) {
    await Promise.all(
      Array.from({ length: 10 }, async (_, i) => {
        const t = performance.now();
        const response = await fetch(base + "ingest", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: "Bearer " + config.INGEST_KEY,
          },
          body: JSON.stringify(sample(batch * 10 + i)),
        });
        assert.equal(response.status, 201);
        await response.json();
        elapsed.push(performance.now() - t);
      }),
    );
  }
  const duration = performance.now() - start;
  const login = await fetch(base + "login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ role: "viewer", password: config.VIEWER_PASSWORD }),
  });
  const events = await fetch(base + "events", {
    headers: { cookie: login.headers.get("set-cookie").split(";")[0] },
  }).then((r) => r.json());
  assert.equal(new Set(events.map((e) => e.id)).size, 100);
  elapsed.sort((a, b) => a - b);
  console.log(
    JSON.stringify({
      environment: "127.0.0.1, in-memory PGlite, 10 batches of 10",
      node: process.version,
      uniqueEvents: events.length,
      elapsedMs: Math.round(duration),
      medianMs: elapsed[49].toFixed(1),
      p95Ms: elapsed[94].toFixed(1),
    }),
  );
} finally {
  await app.close();
}
