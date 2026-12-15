import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
// Use only against a local disposable test database. Inserts one marked test row.
export async function smoke(base, env) {
  const call = (path, data, headers = {}) =>
    fetch(base + path, {
      method: data ? "POST" : "GET",
      headers: { "content-type": "application/json", ...headers },
      body: data ? JSON.stringify(data) : undefined,
      redirect: "error",
    });
  assert.equal((await call("/healthz")).status, 200);
  assert.equal((await call("/api/config").then((r) => r.json())).demo, false);
  assert.equal((await call("/api/events")).status, 401);
  const login = await call("/api/login", {
    role: "viewer",
    password: env.VIEWER_PASSWORD,
  });
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const received = await call(
    "/api/ingest",
    {
      type: "transfer",
      host: "smoke-test",
      actor: "test",
      ip: "192.0.2.55",
      kb: 50000,
      seconds: 9000,
    },
    { authorization: "Bearer " + env.INGEST_KEY },
  );
  assert.equal(received.status, 201);
  const { id } = await received.json();
  const events = await call("/api/events", null, { cookie }).then((r) =>
    r.json(),
  );
  const row = events.find((e) => e.id === id);
  assert.equal(row.status, "Open");
  assert.equal(row.title, "Unusual data transfer");
  assert.equal((await call("/api/logout", {}, { cookie })).status, 200);
  assert.equal((await call("/api/events", null, { cookie })).status, 401);
  console.log(
    "Health, authentication, ingestion, transfer scoring and logout passed.",
  );
}
if (import.meta.url === pathToFileURL(process.argv[1]).href)
  await smoke("http://127.0.0.1:4310", process.env);
