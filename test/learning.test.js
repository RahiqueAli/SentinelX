import test from "node:test";
import assert from "node:assert/strict";
import { collectEvidence, caseFile } from "../src/evidence.js";
import { loginSeverity, WINDOW_MS } from "../rules.js";
import { classify } from "../detect.js";

const event = {
  id: 10,
  ts: "600000",
  ip: "192.0.2.7",
  host: "lab",
  actor: "alex",
  kind: "failure",
  origin: "Demo",
  history: [{ note: "selected" }],
};

test("practice thresholds do not modify the classifier", () => {
  assert.equal(loginSeverity(5, 6), "Medium");
  assert.equal(loginSeverity(4, 4), "High");
  const input = {
    type: event.kind,
    ip: event.ip,
    host: event.host,
    actor: event.actor,
  };
  assert.equal(classify(input, 4).severity, "Medium");
  assert.equal(classify(input, 5).severity, "High");
});

test("timeline keeps the inclusive five-minute boundary and separates sources", () => {
  const previous = { ...event, ts: "300000", id: 1 };
  const evidence = collectEvidence(event, [
    { ...event, id: 11 },
    { ...event, id: 9, ts: "600001" },
    event,
    { ...event, id: 8, origin: "API" },
    { ...event, id: 7, ip: "192.0.2.9" },
    { ...event, id: 6 },
    { ...event, id: 4, kind: "login" },
    previous,
    { ...previous, id: 0, ts: "299999" },
  ]);
  assert.equal(WINDOW_MS, 300000);
  assert.deepEqual(
    evidence.items.map((e) => e.id),
    [1, 4, 6, 10],
  );
  assert.equal(evidence.failures, 3);
  assert.equal(evidence.partial, false);
});

test("case export includes saved notes only for the selected record", () => {
  const previous = { ...event, id: 1, history: [{ note: "unrelated" }] };
  const result = caseFile(event, collectEvidence(event, [event, previous]));
  assert.ok(result.simulated);
  assert.equal(result.selected.history[0].note, "selected");
  assert.equal(result.timeline.length, 2);
  assert.ok(!JSON.stringify(result).includes("unrelated"));
});

test("warn when the snapshot limit may hide related events", () => {
  const loaded = Array.from({ length: 5000 }, (_, i) => ({
    ...event,
    id: 5000 - i,
  }));
  assert.equal(collectEvidence(loaded[0], loaded).partial, true);
});
