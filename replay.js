import { WINDOW_MS, loginSeverity } from "./rules.js";
// Each row is a separate, labeled synthetic session. Labels never enter the detector.
export const examples = [
  ["Routine sign-in", false, 1, 10],
  ["Password reset", false, 4, 110],
  ["Campus Wi-Fi", false, 8, 240],
  ["Slow retries", false, 6, 540],
  ["Saved password", false, 5, 90],
  ["Returning user", false, 2, 45],
  ["Shared lab", false, 7, 620],
  ["Typing errors", false, 3, 55],
  ["Review A", true, 10, 140],
  ["Review B", true, 6, 200],
  ["Review C", true, 4, 100],
  ["Review D", true, 12, 650],
  ["Review E", true, 7, 175],
  ["Review F", true, 5, 550],
  ["Review G", true, 9, 340],
  ["Review H", true, 6, 45],
].map(([name, label, count, span]) => ({
  name,
  label,
  times: Array.from({ length: count }, (_, i) =>
    Math.round((i * span * 1000) / Math.max(1, count - 1)),
  ),
}));
export function evaluate(threshold = 5, windowMs = WINDOW_MS, data = examples) {
  const stats = { TP: 0, FP: 0, FN: 0, TN: 0 };
  const rows = data.map(({ name, label, times }) => {
    let start = 0,
      peak = 0,
      alerts = 0;
    for (let i = 0; i < times.length; i++) {
      while (start < i && times[i] - times[start] > windowMs) start++;
      const count = i - start + 1;
      peak = Math.max(peak, count);
      if (loginSeverity(count, threshold) === "High") alerts++;
    }
    const outcome = label ? (alerts ? "TP" : "FN") : alerts ? "FP" : "TN";
    stats[outcome]++;
    return { name, label, peak, alerts, outcome };
  });
  const { TP, FP, FN } = stats;
  return {
    ...stats,
    rows,
    alerts: rows.reduce((n, r) => n + r.alerts, 0),
    precision: TP + FP ? TP / (TP + FP) : null,
    recall: TP + FN ? TP / (TP + FN) : null,
  };
}
