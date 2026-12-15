// Pure event-time projection shared by the API, React and the portable demo.
export const GAP_MS = 15 * 60 * 1000;
export const outcomes = [
  "Investigating",
  "Expected activity",
  "Escalated for review",
  "Confirmed simulation",
];
export function validReview(body) {
  return (
    !!body &&
    outcomes.includes(body.outcome) &&
    typeof body.note === "string" &&
    body.note.trim().length > 0 &&
    body.note.length <= 500 &&
    typeof body.revision === "string" &&
    body.revision.length <= 100
  );
}
export function createDecision(group, body, user, ts = Date.now()) {
  if (!group || group.revision !== body.revision) return null;
  if (body.outcome === "Confirmed simulation" && group.origin !== "Demo")
    return null;
  return {
    status: ["Investigating", "Escalated for review"].includes(body.outcome)
      ? "Investigating"
      : "Resolved",
    outcome: body.outcome,
    note: body.note.trim(),
    user,
    ts,
    caseId: group.id,
    linked: group.alerts.length,
  };
}
function summarize(items) {
  const alerts = items.filter((r) => r.status);
  if (!alerts.length) return null;
  const first = alerts[0],
    last = items.at(-1);
  const factors = [];
  const burst = alerts.find((e) => e.kind === "failure");
  const after = (row, kind) =>
    row &&
    items
      .slice(items.indexOf(row) + 1)
      .find((e) => e.kind === kind && (e.status || kind === "login"));
  const accepted = after(burst, "login");
  const elevated = alerts.find((e) => e.kind === "privilege");
  const transfer = alerts.find((e) => e.kind === "transfer");
  const chain = after(accepted, "privilege");
  const moved = after(chain, "transfer");
  if (burst) factors.push(["Repeated login failures", 25]);
  if (accepted) factors.push(["Successful login after failures", 20]);
  if (elevated) factors.push(["Permission change", 25]);
  if (transfer) factors.push(["Unusual transfer", 25]);
  if (moved) factors.push(["All four stages in order", 5]);
  if (alerts.some((e) => e.kind === "malware"))
    factors.push(["Malware report", 90]);
  const score = Math.min(
    100,
    factors.reduce((n, x) => n + x[1], 0),
  );
  const title = moved
    ? "Sign-in to unusual transfer"
    : chain
      ? "Sign-in followed by permission change"
      : accepted
        ? "Login after repeated failures"
        : alerts.length > 1 && new Set(alerts.map((a) => a.kind)).size > 1
          ? "Related security alerts"
          : first.title;
  const status = alerts.every((e) => e.status === "Resolved")
    ? "Resolved"
    : alerts.some((e) => e.status === "Investigating")
      ? "Investigating"
      : "Open";
  // Append-only history and immutable IDs make any intervening note increment the revision.
  const revision = [
    items[0].id,
    last.id,
    items.length,
    alerts.length,
    alerts.reduce((n, e) => n + e.history.length, 0),
  ].join(".");
  return {
    id: first.id,
    origin: first.origin,
    ip: first.ip,
    actor: first.actor,
    host: first.host,
    items,
    alerts,
    revision,
    score,
    factors,
    status,
    title,
    ts: last.ts,
    ordered: !!moved,
  };
}
export function correlate(events) {
  const current = new Map(),
    groups = [];
  for (const row of [...events].sort((a, b) => a.ts - b.ts || a.id - b.id)) {
    if (!row.status && !["login", "failure"].includes(row.kind)) continue;
    const key = JSON.stringify([row.origin, row.actor, row.ip, row.host]);
    let seq = current.get(key);
    if (!seq || row.ts - seq.at(-1).ts > GAP_MS) {
      seq = [];
      current.set(key, seq);
      groups.push(seq);
    }
    seq.push(row);
  }
  return groups
    .map(summarize)
    .filter(Boolean)
    .sort((a, b) => b.ts - a.ts || b.id - a.id);
}
export function replaySequence(label, ip) {
  const base = { ip, host: "finance-app", actor: label };
  return [
    ...Array.from({ length: 10 }, () => ({ ...base, type: "failure" })),
    { ...base, type: "login" },
    { ...base, type: "privilege" },
    { ...base, type: "transfer", kb: 50000, seconds: 9000 },
  ];
}
