import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { OAuth2Client } from "google-auth-library";
import { createApp } from "../server.js";
import { labConfig } from "../lab.js";

test("Google login enforces the configured audience, verified email and browser nonce", async (t) => {
  const env = {
    ...labConfig(),
    GOOGLE_CLIENT_ID: "client.apps.googleusercontent.com",
    GOOGLE_ANALYST_EMAIL: "owner@gmail.com",
  };
  const app = await createApp(env);
  t.after(() => app.close());
  app.server.listen(0, app.host);
  await once(app.server, "listening");
  const base = "http://127.0.0.1:" + app.server.address().port + "/api/";
  const config = await fetch(base + "config");
  const { nonce, googleClientId } = await config.json();
  assert.equal(googleClientId, env.GOOGLE_CLIENT_ID);
  assert.ok(nonce);
  const cookie = config.headers.get("set-cookie").split(";")[0];
  const login = (credential, session = cookie) =>
    fetch(base + "google", {
      method: "POST",
      headers: { cookie: session, "content-type": "application/json" },
      body: JSON.stringify({ credential, role: "viewer" }),
    });
  const claims = {
    nonce,
    email_verified: true,
    email: env.GOOGLE_ANALYST_EMAIL,
  };
  const cases = {
    wrong: { email: "other@gmail.com" },
    unverified: { email_verified: false },
    replay: { nonce: "other" },
    valid: {},
  };
  t.mock.method(
    OAuth2Client.prototype,
    "verifyIdToken",
    async ({ idToken, audience }) => {
      assert.equal(audience, env.GOOGLE_CLIENT_ID);
      if (!Object.hasOwn(cases, idToken)) throw Error("Invalid token");
      return { getPayload: () => ({ ...claims, ...cases[idToken] }) };
    },
  );
  assert.equal((await login("valid", "")).status, 401);
  for (const bad of ["invalid", "wrong", "unverified", "replay"])
    assert.equal((await login(bad)).status, 401);
  const valid = await login("valid");
  assert.equal(valid.status, 200);
  assert.equal((await valid.json()).role, "analyst");
  const session = valid.headers
    .getSetCookie()
    .find((s) => s.startsWith("sx_live="))
    .split(";")[0];
  assert.equal(
    (await fetch(base + "events", { headers: { cookie: session } })).status,
    200,
  );
});
