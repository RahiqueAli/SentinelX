import test from "node:test";
import assert from "node:assert/strict";
import {
  initialPractice,
  counts,
  practiceReducer,
} from "../src/login-practice.js";

const act = (state, type, value) => practiceReducer(state, { type, value });
test("a shared network can trigger only the IP rule", () => {
  const state = act(initialPractice, "shared");
  assert.deepEqual(counts(state), { ip: 5, user: 2 });
  assert.equal(state.history[0].userLevel, "Medium");
  assert.equal(state.history[0].ipLevel, "High");
  assert.equal(counts(act(state, "user", "Asha")).user, 3);
});
test("one user on multiple networks can trigger only the preview", () => {
  const state = act(initialPractice, "roaming");
  assert.deepEqual(counts(state), { ip: 2, user: 5 });
  assert.equal(state.history[0].userLevel, "High");
  assert.equal(state.history[0].ipLevel, "Medium");
  const success = act(state, "success");
  assert.deepEqual(counts(success), counts(state));
  assert.equal(success.history[0].userLevel, "Low");
  const later = act(success, "advance");
  assert.deepEqual(counts(later), { ip: 0, user: 0 });
  assert.equal(later.history[1].userLevel, "High");
  assert.equal(act(later, "reset").history.length, 0);
});
test("lab log truncation preserves the full inclusive five-minute window", () => {
  let state = initialPractice;
  for (let i = 0; i < 301; i++) state = act(state, "failure");
  assert.equal(state.history.length, 100);
  assert.deepEqual(counts(state), { user: 301, ip: 301 });
  assert.deepEqual(counts(act(state, "success")), { user: 300, ip: 300 });
  assert.equal(initialPractice.failures.length, 0);
});
