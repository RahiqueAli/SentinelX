import { WINDOW_MS } from "../rules.js";

export function collectEvidence(selected, loaded) {
  // Use a snapshot of the selected record. Another analyst might edit it
  // while this drawer is open. Order equal timestamps by insertion ID.
  const start = Number(selected.ts) - WINDOW_MS;
  const prior = loaded
    .filter(
      (row) =>
        row.ip === selected.ip &&
        row.origin === selected.origin &&
        row.id < selected.id &&
        Number(row.ts) >= start &&
        Number(row.ts) <= Number(selected.ts),
    )
    .sort((a, b) => a.ts - b.ts || a.id - b.id);
  const items = [...prior, selected];
  return {
    items,
    partial:
      loaded.length >= 5000 && Number(loaded[loaded.length - 1].ts) >= start,
    failures: items.filter((row) => row.kind === "failure").length,
  };
}

export function caseFile(selected, evidence) {
  return {
    schema: "sentinelx.case.v1",
    exportedAt: new Date().toISOString(),
    source: selected.origin,
    simulated: selected.origin === "Demo",
    selected,
    scope:
      "Same origin and IP in the five minutes up to the selected event, from the latest 5,000 records. Times in Unix milliseconds.",
    possiblyIncomplete: evidence.partial,
    timeline: evidence.items.map(
      ({ id, ts, kind, title, ip, host, actor, severity }) => ({
        id,
        ts: Number(ts),
        kind,
        title,
        ip,
        host,
        actor,
        severity,
      }),
    ),
  };
}
