import test from "node:test";
import assert from "node:assert/strict";
import { compileSearch } from "../src/hunt.js";
test("exact fields, IPv6, exclusions, phrases and free text", () => {
  const e = {
    ip: "2001:db8::1",
    host: "api-3",
    id: 12,
    title: "Login failure",
    actor: "Test",
    kind: "failure",
  };
  for (const q of [
    "",
    "ip:2001:db8::1",
    "kind:failure -host:api-2",
    'title:"Login failure" actor:test',
    "LOGIN api",
    "id:12",
  ])
    assert.ok(compileSearch(q)(e), q);
  for (const q of [
    "ip:2001:db8::",
    "-actor:Test",
    "id:1",
    "title:Login",
    "kind:failure host:api",
  ])
    assert.ok(!compileSearch(q)(e), q);
});
