import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { labConfig } from "../lab.js";
import { createApp } from "../server.js";
import { smoke } from "../scripts/smoke.mjs";
import { openStore } from "../store.js";
import { saveReport } from "../reports.js";
test("rejects invalid modes and overlapping secrets before startup", async () => {
  await assert.rejects(createApp({ DEMO: "typo" }), /DEMO/);
  await assert.rejects(
    createApp({ DEMO: "true", DATABASE_URL: "invalid" }),
    /external database/,
  );
  const config = labConfig();
  await assert.rejects(
    createApp({ ...config, ANALYST_PASSWORD: config.INGEST_KEY }),
    /distinct/,
  );
});
test(
  "local disk restart preserves ingested incident, report and role isolation",
  { timeout: 60000 },
  async (t) => {
    const dir = await mkdtemp(join(tmpdir(), "sx-release-"));
    t.after(() =>
      rm(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 }),
    );
    const path = join(dir, "data");
    const env = { ...labConfig(), DATA_DIR: path, AUDIT_SIGN_INS: "false" };
    const app = await createApp(env);
    try {
      app.server.listen(0, app.host);
      await once(app.server, "listening");
      await smoke("http://127.0.0.1:" + app.server.address().port, env);
    } finally {
      await app.close();
    }
    const store = await openStore(null, path, false);
    try {
      const events = await store.list();
      assert.equal(events.length, 1);
      assert.equal(events[0].title, "Unusual data transfer");
      const folder = join(dir, "reports");
      const saved = await saveReport(store.list, folder);
      const buffer = await readFile(saved);
      assert.equal(buffer.subarray(0, 4).toString(), "%PDF");
      assert.match(buffer.subarray(-12).toString(), /%%EOF/);
      await assert.rejects(
        saveReport(async () => {
          throw Error("read failed");
        }, folder),
        /read failed/,
      );
      assert.equal((await readdir(folder)).length, 1);
    } finally {
      await store.close();
    }
  },
);
