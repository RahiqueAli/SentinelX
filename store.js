import pg from "pg";
import { PGlite } from "@electric-sql/pglite";
import { seedEvents } from "./seed.js";
import { classify } from "./detect.js";
import { WINDOW_MS } from "./rules.js";
import { correlate, createDecision } from "./correlation.js";
export async function openStore(url, path, demo) {
  const origins = demo ? ["Demo", "Demo"] : ["API", "Sign-in"];
  const db = url ? new pg.Pool({ connectionString: url }) : new PGlite(path);
  const rows = async (sql, args = []) => (await db.query(sql, args)).rows;
  await rows(`CREATE TABLE IF NOT EXISTS events(
id serial primary key, ts bigint not null, ip text not null, actor text not null, host text not null,
kind text not null, title text not null, severity text not null, reason text not null,
status text, origin text not null, history jsonb default '[]'::jsonb)`);
  await rows(
    "ALTER TABLE events ADD COLUMN IF NOT EXISTS delivery_key text, ADD COLUMN IF NOT EXISTS payload_hash text",
  );
  await rows(
    "CREATE UNIQUE INDEX IF NOT EXISTS unique_delivery ON events(delivery_key) WHERE delivery_key IS NOT NULL",
  );
  await rows(`CREATE TABLE IF NOT EXISTS hunt_library (
    id serial PRIMARY KEY, demo boolean NOT NULL, name text NOT NULL,
    criteria jsonb, event_id integer REFERENCES events(id) ON DELETE CASCADE,
    CHECK ((criteria IS NULL) <> (event_id IS NULL))
  )`);
  const fields =
    "id,ts,ip,actor,host,kind,title,severity,reason,status,origin,history";
  await rows("CREATE INDEX IF NOT EXISTS recent ON events(ts desc)");
  await rows(
    "CREATE INDEX IF NOT EXISTS failures ON events(ip,ts) WHERE kind='failure'",
  );
  function record(e, ts, origin, failures) {
    const { title, severity, reason } = classify(e, failures);
    return [
      ts,
      e.ip,
      e.actor,
      e.host,
      e.type,
      title,
      severity,
      reason,
      ["High", "Critical"].includes(severity) ? "Open" : null,
      origin,
    ];
  }
  const insert =
    "INSERT INTO events(ts,ip,actor,host,kind,title,severity,reason,status,origin) VALUES ";
  const tuple = (i) =>
    "(" +
    Array.from({ length: 10 }, (_, j) => "$" + (10 * i + j + 1)).join(",") +
    ")";
  if (
    demo &&
    !(
      await rows(
        "SELECT id FROM events WHERE origin='Demo' AND ts>$1 LIMIT 1",
        [Date.now() - 86400000],
      )
    ).length
  ) {
    const data = seedEvents(),
      seen = new Map();
    await rows(
      insert + data.map((_, i) => tuple(i)).join(","),
      data.flatMap(({ e, ts }) => {
        let window = [];
        if (e.type === "failure") {
          window = (seen.get(e.ip) || []).filter((t) => t >= ts - WINDOW_MS);
          window.push(ts);
          seen.set(e.ip, window);
        }
        return record(e, ts, "Demo", window.length);
      }),
    );
  }
  // Serialize the count and insert across requests on this single app instance.
  let pending = Promise.resolve();
  function serial(work) {
    const result = pending.then(work);
    pending = result.catch(() => {});
    return result;
  }
  function add(e, origin, delivery) {
    return serial(async () => {
      const ts = Date.now();
      const count =
        e.type === "failure"
          ? 1 +
            Number(
              (
                await rows(
                  "SELECT count(*) AS n FROM events WHERE kind='failure' AND ip=$1 AND ts >= $2 AND origin=$3",
                  [e.ip, ts - WINDOW_MS, origin],
                )
              )[0].n,
            )
          : 0;
      if (delivery) {
        const [created] = await rows(
          `INSERT INTO events(ts,ip,actor,host,kind,title,severity,reason,status,origin,delivery_key,payload_hash)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
          ON CONFLICT (delivery_key) WHERE delivery_key IS NOT NULL DO NOTHING RETURNING ${fields}`,
          [...record(e, ts, origin, count), delivery.key, delivery.payload],
        );
        if (created) return created;
        const [prior] = await rows(
          "SELECT id,payload_hash FROM events WHERE delivery_key=$1 AND origin=$2",
          [delivery.key, origin],
        );
        return prior?.payload_hash === delivery.payload
          ? { id: prior.id, duplicate: true }
          : { conflict: true };
      }
      return (
        await rows(
          insert + tuple(0) + " RETURNING " + fields,
          record(e, ts, origin, count),
        )
      )[0];
    });
  }
  const list = () =>
    rows(
      "SELECT " +
        fields +
        " FROM events WHERE origin IN ($1,$2) ORDER BY ts DESC,id DESC LIMIT 5000",
      origins,
    );
  function review(id, body, user) {
    return serial(async () => {
      // Rebuild membership from the trusted snapshot. Never accept a client list of row IDs.
      const group = correlate(await list()).find((g) => g.id === id);
      const entry = createDecision(group, body, user);
      if (!entry) return null;
      const wanted = group.alerts.map((e) => ({
        id: e.id,
        version: e.history.length,
      }));
      const updated = await rows(
        `WITH targets AS MATERIALIZED (
        SELECT e.id FROM events e
        JOIN jsonb_to_recordset($1::jsonb) AS w(id integer, version integer)
        ON e.id=w.id AND jsonb_array_length(e.history)=w.version
        WHERE e.status IS NOT NULL AND e.origin=$2
        ORDER BY e.id FOR UPDATE OF e
      )
      UPDATE events SET status=$3, history=history || $4::jsonb
      WHERE id IN (SELECT id FROM targets) AND (SELECT count(*) FROM targets)=$5
      RETURNING ${fields}`,
        [
          JSON.stringify(wanted),
          group.origin,
          entry.status,
          JSON.stringify([entry]),
          wanted.length,
        ],
      );
      return updated.length === wanted.length ? updated : null;
    });
  }
  return {
    add,
    scenario: (inputs) =>
      serial(async () => {
        if (!demo) throw Error("Scenarios require demo mode");
        // A fresh example address per run and a single INSERT keep the replay isolated.
        const ts = Date.now();
        let failures = 0;
        const batch = await rows(
          insert +
            inputs.map((_, i) => tuple(i)).join(",") +
            " RETURNING " +
            fields,
          inputs.flatMap((e) =>
            record(e, ts, "Demo", e.type === "failure" ? ++failures : 0),
          ),
        );
        return batch.sort((a, b) => a.id - b.id);
      }),
    review,
    list,
    library: () =>
      rows(
        `SELECT h.id,h.name,h.criteria,
      CASE WHEN e.id IS NOT NULL THEN json_build_object(
        'id',e.id,'title',e.title,'ts',e.ts,'ip',e.ip,'actor',e.actor,'host',e.host,
        'kind',e.kind,'severity',e.severity,'reason',e.reason,'status',e.status,
        'origin',e.origin,'history',e.history) END AS event
      FROM hunt_library h LEFT JOIN events e ON e.id=h.event_id
      WHERE h.demo=$1 AND (h.event_id IS NULL OR e.origin IN ($2,$3))
      ORDER BY h.id DESC`,
        [demo, ...origins],
      ),
    saveEntry: (name, criteria, event) =>
      rows(
        `INSERT INTO hunt_library(demo,name,criteria,event_id)
      SELECT $1,$2,$3::jsonb,$4::integer WHERE $4::integer IS NULL OR EXISTS
      (SELECT 1 FROM events WHERE id=$4 AND origin IN ($5,$6)) RETURNING id`,
        [
          demo,
          name,
          criteria ? JSON.stringify(criteria) : null,
          event,
          ...origins,
        ],
      ),
    removeEntry: (id) =>
      rows("DELETE FROM hunt_library WHERE id=$1 AND demo=$2 RETURNING id", [
        id,
        demo,
      ]),
    health: () => rows("SELECT 1"),
    update: async (id, status, note, user, version) =>
      serial(
        async () =>
          (
            await rows(
              "UPDATE events SET status=$2, history=history || $3::jsonb WHERE id=$1 AND origin IN ($5,$6) AND status IS NOT NULL AND jsonb_array_length(history)=$4 RETURNING " +
                fields,
              [
                id,
                status,
                JSON.stringify([{ status, note, user, ts: Date.now() }]),
                version,
                ...origins,
              ],
            )
          )[0],
      ),
    close: () => (url ? db.end() : db.close()),
  };
}
