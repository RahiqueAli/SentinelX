// In-memory adapter for the downloadable portfolio demo only.
// Never connect to a real API, collect credentials, or persist browser data.
import { classify, sample } from "../detect.js";
import { seedEvents } from "../seed.js";
import { WINDOW_MS } from "../rules.js";
import {
  correlate,
  createDecision,
  validReview,
  replaySequence,
} from "../correlation.js";
export const portable = true;
const records = [];
let role = "analyst",
  nextId = 1,
  notify = () => {};
function add(event, ts = Date.now()) {
  let failures = 1;
  if (event.type === "failure") {
    for (const prior of records) {
      if (ts - prior.ts > WINDOW_MS) break;
      if (prior.ip === event.ip && prior.kind === "failure") failures++;
    }
  }
  const { title, severity, reason } = classify(event, failures);
  const row = {
    id: nextId++,
    ts,
    ip: event.ip,
    host: event.host,
    actor: event.actor,
    kind: event.type,
    title,
    severity,
    reason,
    origin: "Demo",
    history: [],
    status: ["High", "Critical"].includes(severity) ? "Open" : null,
  };
  records.unshift(row);
  if (records.length > 5000) records.pop();
  notify(row);
  return row;
}
for (const { e, ts } of seedEvents()) add(e, ts);
export function connect() {
  const handlers = {};
  const timer = setInterval(() => add(sample()), 8000);
  const connection = {
    connected: true,
    on(key, callback) {
      handlers[key] = callback;
    },
    disconnect() {
      clearInterval(timer);
      connection.connected = false;
      notify = () => {};
    },
  };
  notify = (row) => handlers.event?.(row);
  queueMicrotask(() => {
    if (connection.connected) handlers.connect?.();
  });
  return connection;
}
export async function api(path, body) {
  if (path === "config") return { demo: true, role, casesEnabled: true };
  if (path === "login") return { role: (role = body.role) };
  if (path === "logout") {
    role = null;
    return {};
  }
  if (path === "events") return records.slice();
  if (role !== "analyst")
    throw Error("Choose Analyst to edit a practice case.");
  if (path === "scenario") {
    return replaySequence(
      "audit-" + nextId,
      "2001:db8::" +
        (nextId >>> 16).toString(16) +
        ":" +
        (nextId & 65535).toString(16),
    ).map((e) => add(e));
  }
  if (path.startsWith("cases/")) {
    const group = correlate(records).find(
      (g) => g.id === Number(path.split("/")[1]),
    );
    const decision = validReview(body) && createDecision(group, body, role);
    if (!decision) throw Error("Case changed. Review the latest evidence.");
    const ids = new Set(group.alerts.map((e) => e.id)),
      updated = [];
    records.forEach((row, i) => {
      if (ids.has(row.id))
        updated.push(
          (records[i] = {
            ...row,
            status: decision.status,
            history: [...row.history, decision],
          }),
        );
    });
    return updated;
  }
  if (path === "demo") {
    let row;
    for (let i = 0; i < 5; i++)
      row = add({
        type: "failure",
        host: "vpn-02",
        actor: "case-demo",
        ip: "192.0.2.240",
      });
    return row;
  }
  if (path.startsWith("incidents/")) {
    const index = records.findIndex(
      (row) => row.id === Number(path.split("/")[1]),
    );
    const row = records[index];
    if (!row?.status || row.history.length !== body.version)
      throw Error("Please reopen this case.");
    const { status, note } = body;
    return (records[index] = {
      ...row,
      status,
      history: [
        ...row.history,
        { ts: Date.now(), status, note: note.trim(), user: role },
      ],
    });
  }
  throw Error("Unsupported action in the offline demo.");
}
