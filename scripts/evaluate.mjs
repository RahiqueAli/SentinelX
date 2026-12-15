import { score } from "../detect.js";
import model from "../ml/model.json" with { type: "json" };
import assert from "node:assert/strict";
// Independent seeded generator. Labels refer to the generating distribution only.
let seed = 12793;
const random = () =>
  ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) + 0.5) / 4294967296;
const normal = () =>
  Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random());
const counts = { tp: 0, fp: 0, tn: 0, fn: 0 };
for (let i = 0; i < 2200; i++) {
  const shifted = i >= 2000;
  const kb = Math.exp(6 + 1.1 * normal() + (shifted ? 3 : 0));
  const seconds = Math.exp(4 + normal() + (shifted ? 2 : 0));
  const flagged = score(kb, seconds) >= model.threshold;
  counts[shifted ? (flagged ? "tp" : "fn") : flagged ? "fp" : "tn"]++;
}
const { tp, fp, tn, fn } = counts;
assert.equal(tp + fn, 200);
assert.equal(fp + tn, 2000);
console.log(
  JSON.stringify(
    {
      data: "synthetic distribution shift only",
      ...counts,
      precision: tp / (tp + fp),
      recall: tp / (tp + fn),
      falsePositiveRate: fp / (fp + tn),
    },
    null,
    2,
  ),
);
