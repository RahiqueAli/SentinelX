import React, { useState, useMemo } from "react";
import {
  Play,
  Download,
  Layers,
  ShieldAlert,
  KeyRound,
  UserRoundCheck,
  Fingerprint,
  ArrowUpFromLine,
  ArrowRight,
  ChevronRight,
  Check,
  Search,
  Activity,
  ChartNoAxesColumn,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { correlate, outcomes } from "../correlation.js";
import { evaluate, examples } from "../replay.js";
import { api } from "./client.js";

const fmt = (t) => new Date(+t).toTimeString().slice(0, 8);
const percent = (x) => (x == null ? "—" : (x * 100).toFixed(1) + "%");
function download(name, payload) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function Stat({ label, value, detail, tone }) {
  return (
    <div>
      <small>{label}</small>
      <strong style={{ color: tone }}>{value}</strong>
      <small>{detail}</small>
    </div>
  );
}
const types = {
  failure: ["Failed sign-in", KeyRound],
  login: ["Signed in", UserRoundCheck],
  privilege: ["Access change", Fingerprint],
  transfer: ["Transfer", ArrowUpFromLine],
  malware: ["Malware report", ShieldAlert],
};
function Sequence({ group, open }) {
  const blocks = [];
  for (const row of group.items) {
    if (row.kind !== blocks.at(-1)?.kind)
      blocks.push({ kind: row.kind, rows: [] });
    blocks.at(-1).rows.push(row);
  }
  return (
    <div className="sequence">
      {blocks.map(({ kind, rows }, i) => {
        const [name, Icon] = types[kind] || [kind, Activity];
        const row = rows.at(-1);
        return (
          <React.Fragment key={row.id}>
            {i > 0 && <ChevronRight size={14} />}
            <button
              className={"phase " + (kind === "login" ? "accepted" : kind)}
              onClick={() => open(row)}
              title="Inspect the last event of this stage"
            >
              <Icon />
              <b>{name}</b>
              <small>
                {rows.length > 1 ? rows.length + " attempts" : "#" + row.id}
              </small>
            </button>
          </React.Fragment>
        );
      })}
    </div>
  );
}
function CaseDetail({ group: g, edit, open, mergeBatch, pin }) {
  const [note, setNote] = useState(""),
    [outcome, choose] = useState(outcomes[0]),
    [busy, wait] = useState(false),
    [saved, message] = useState(""),
    [revision, accept] = useState(g.revision),
    [error, err] = useState("");
  const changed = revision !== g.revision;
  const history = new Map();
  for (const alert of g.alerts)
    for (const h of alert.history)
      history.set(
        h.caseId ? JSON.stringify(h) : alert.id + JSON.stringify(h),
        h,
      );
  async function save(ev) {
    ev.preventDefault();
    if (!note.trim()) return err("Enter a review note first.");
    wait(true);
    err("");
    message("");
    try {
      const result = await api(
        "cases/" + g.id,
        { revision, outcome, note },
        "PATCH",
      );
      const updated = new Map(result.map((row) => [row.id, row]));
      const [next] = correlate(g.items.map((e) => updated.get(e.id) || e));
      accept(next.revision);
      mergeBatch(result);
      setNote("");
      message(
        "Saved on " +
          result.length +
          " linked alert" +
          (result.length === 1 ? "" : "s") +
          ".",
      );
    } catch (ex) {
      err(ex.message);
    } finally {
      wait(false);
    }
  }
  return (
    <section className="panel case-detail">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="lesson-label">
            CASE #{g.id} · {g.origin} · {g.status}
          </div>
          <h2>{g.title}</h2>
          <p className="entity">
            {g.actor} &nbsp; / &nbsp; {g.host} &nbsp; / &nbsp; {g.ip}
          </p>
        </div>
        <div className="risk-ring" style={{ "--risk": g.score + "%" }}>
          <div>
            <b>{g.score}</b>
            <small>Priority</small>
          </div>
        </div>
      </div>
      <Sequence group={g} open={open} />
      <div className="reason-strip">
        <ShieldCheck size={18} />
        <div>
          <b>
            {g.ordered
              ? "Four stages in order"
              : g.alerts.length +
                " linked alert" +
                (g.alerts.length === 1 ? "" : "s")}
          </b>
          <p>
            {g.ordered
              ? "A login followed repeated failures. Permissions changed before an unusual transfer. Verify the account owner and approved work."
              : "Events share an account, IP, host and source. Check the original records before deciding what happened."}
          </p>
        </div>
      </div>
      <div className="case-facts">
        <div>
          <small>Events</small>
          <b>{g.items.length}</b>
        </div>
        <div>
          <small>Alerts</small>
          <b>{g.alerts.length}</b>
        </div>
        <div>
          <small>Fewer entries</small>
          <b>{percent(1 - 1 / g.alerts.length)}</b>
        </div>
        <div>
          <small>Last event</small>
          <b>{fmt(g.ts)}</b>
        </div>
      </div>
      <details className="case-fold">
        <summary>Why this priority score?</summary>
        {g.factors.map(([label, n]) => (
          <div className="line" key={label}>
            {label}
            <b>+{n}</b>
          </div>
        ))}
        <p>
          Each factor contributes once, capped at 100. These weights set review
          order. They do not estimate the probability of a breach.
        </p>
      </details>
      <details className="case-fold">
        <summary>Evidence · {g.items.length} records</summary>
        <div className="case-scroll">
          {g.items.map((r) => (
            <button key={r.id} onClick={() => open(r)}>
              <time>{fmt(r.ts)}</time>
              <span>
                #{r.id} · {r.title}
              </span>
              <ChevronRight />
            </button>
          ))}
        </div>
      </details>
      {history.size > 0 && (
        <details className="case-fold">
          <summary>Review history · {history.size}</summary>
          {Array.from(history.values())
            .sort((a, b) => b.ts - a.ts)
            .map((h, i) => (
              <article key={i}>
                <b>
                  {h.outcome || h.status} · {h.user}
                </b>
                <p>{h.note}</p>
                {new Date(h.ts).toLocaleString()}
              </article>
            ))}
        </details>
      )}
      {edit && (
        <form className="review" onFocus={() => pin(g.id)} onSubmit={save}>
          <div className="flex items-center justify-between gap-3">
            <h3>Case decision</h3>
            <small>
              Applies to {g.alerts.length} alert
              {g.alerts.length === 1 ? "" : "s"}
            </small>
          </div>
          <select
            aria-label="Case decision"
            value={outcome}
            onChange={(e) => choose(e.target.value)}
          >
            {outcomes
              .filter(
                (o) => g.origin === "Demo" || o !== "Confirmed simulation",
              )
              .map((o) => (
                <option key={o}>{o}</option>
              ))}
          </select>
          <textarea
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              message("");
            }}
            maxLength={500}
            required
            placeholder="Document the evidence behind your decision…"
            aria-label="Case review note"
          />
          {changed && !busy ? (
            <div role="alert">
              Case changed. Check the evidence and history again.
              <button
                type="button"
                className="btn"
                onClick={() => {
                  accept(g.revision);
                  err("");
                  message("");
                }}
              >
                Use latest revision
              </button>
            </div>
          ) : (
            <button disabled={busy} className="primary">
              <Check />
              {busy ? "Saving…" : "Save case decision"}
            </button>
          )}
          {saved && !changed && <p role="status">{saved}</p>}
          {error && <p role="alert">{error}</p>}
        </form>
      )}
      <button
        className="link case-file"
        onClick={() =>
          download("SentinelX-investigation-" + g.id, {
            schema: "sentinelx.investigation.v2",
            scope: "Latest 5000 events, 15-minute inactivity gap",
            exportedAt: new Date().toISOString(),
            ...g,
            alerts: g.alerts.map((r) => r.id),
          })
        }
      >
        <Download />
        Export investigation
      </button>
      <small>Includes addresses, account details and notes.</small>
    </section>
  );
}
export function Cases({ events, edit, demo, open, mergeBatch, enabled }) {
  const groups = useMemo(() => correlate(events), [events]);
  const [id, select] = useState(null),
    [query, filter] = useState(""),
    [mode, show] = useState("All"),
    [error, err] = useState(""),
    [busy, wait] = useState(false),
    [sort, order] = useState("Priority");
  const count = groups.reduce((n, g) => n + g.alerts.length, 0);
  const list = groups.filter(
    (g) =>
      (mode === "All" ||
        (mode === "Grouped" && g.alerts.length > 1) ||
        (mode === "Active" && g.status !== "Resolved") ||
        g.status === mode) &&
      [g.actor, g.host, g.ip, g.id, g.title]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  if (sort === "Priority")
    list.sort((a, b) => b.score - a.score || b.ts - a.ts);
  const active = list.find((g) => g.id === id) || list[0];
  async function run() {
    wait(true);
    err("");
    try {
      const batch = await api("scenario", {});
      mergeBatch(batch);
      select(batch.find((r) => r.status).id);
      show("All");
      filter("");
      order("Newest");
    } catch (ex) {
      err(ex.message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <div className="case-toolbar">
        <p>
          Same account, host, IP and source · Split after 15 minutes of
          inactivity
        </p>
        {edit && demo && enabled && (
          <button className="primary" disabled={busy} onClick={run}>
            <Play />
            {busy ? "Replaying…" : "Replay 13 events"}
          </button>
        )}
      </div>
      {!enabled && (
        <p role="alert">
          Older demo server. Open the v2 launcher to enable case updates and
          replay.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <section className="panel case-stats">
        <Stat label="Raw alerts" value={count} detail="High and critical" />
        <Stat
          label="Review cases"
          value={groups.length}
          detail="Including single alerts"
          tone="var(--mint)"
        />
        <Stat
          label="Fewer queue entries"
          value={count ? percent(1 - groups.length / count) : "—"}
          detail={count - groups.length + " combined"}
        />
        <Stat
          label="Four-stage cases"
          value={groups.filter((g) => g.ordered).length}
          detail="Ordered sequences"
          tone="#ffb07b"
        />
      </section>
      <div className="case-grid">
        <section className="panel queue">
          <div className="flex justify-between items-center">
            <h2>Case queue</h2>
            <small>{list.length} shown</small>
          </div>
          <label className="search">
            <Search />
            <input
              aria-label="Find a case"
              value={query}
              onChange={(e) => filter(e.target.value)}
              placeholder="Account, IP or case…"
            />
          </label>
          <div className="case-filters">
            <select
              aria-label="Case filter"
              value={mode}
              onChange={(e) => show(e.target.value)}
            >
              {["All", "Grouped", "Active", "Resolved"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <select
              aria-label="Sort cases"
              value={sort}
              onChange={(e) => order(e.target.value)}
            >
              <option>Priority</option>
              <option>Newest</option>
            </select>
          </div>
          <div className="queue-list">
            {list.map((g) => (
              <button
                key={g.id}
                className={active === g ? "selected-case" : ""}
                onClick={() => select(g.id)}
              >
                <span className={"priority " + (g.score >= 80 ? "hot" : "")}>
                  {g.score}
                </span>
                <div>
                  <b>{g.title}</b>
                  <small>
                    #{g.id} · {g.actor} · {g.status}
                  </small>
                </div>
                <ChevronRight />
              </button>
            ))}
            {!list.length && <p>No cases match these filters.</p>}
          </div>
        </section>
        {active ? (
          <CaseDetail
            key={active.id}
            group={active}
            pin={select}
            edit={edit && enabled}
            open={open}
            mergeBatch={mergeBatch}
          />
        ) : (
          <section className="panel">
            <h2>Waiting for a case</h2>
            <p>
              High and critical alerts appear here. Clear your filters or replay
              a demo sequence.
            </p>
          </section>
        )}
      </div>
      <p className="foot">
        Latest {events.length.toLocaleString()} records · Groups are
        recalculated from the latest 5,000 events. A case may lose older
        evidence as the window moves.
      </p>
    </>
  );
}

const names = {
  TP: "Flagged correctly",
  FP: "False alarm",
  FN: "Missed",
  TN: "Cleared correctly",
};
export function Replay() {
  const [threshold, limit] = useState(5),
    [minutes, windowSize] = useState(5),
    [only, filter] = useState(false);
  const result = evaluate(threshold, minutes * 60000),
    base = evaluate();
  const data = only
    ? result.rows.filter((r) => ["FN", "FP"].includes(r.outcome))
    : result.rows;
  return (
    <div className="replay">
      <div className="lab-grid">
        <section className="panel controls">
          <div className="lesson-label">
            <Activity size={16} />
            Rule backtest · Synthetic data
          </div>
          <h2>Repeated login failures</h2>
          <p>
            Compare settings on the same 16 labeled sessions. Server rules stay
            unchanged.
          </p>
          <label>
            Failure threshold <b>{threshold} attempts</b>
            <input
              aria-label="Failure threshold"
              type="range"
              min="2"
              max="12"
              value={threshold}
              onChange={(e) => limit(+e.target.value)}
            />
          </label>
          <label>
            Rolling window <b>{minutes} min</b>
            <input
              aria-label="Rolling window"
              type="range"
              min="1"
              max="15"
              value={minutes}
              onChange={(e) => windowSize(+e.target.value)}
            />
          </label>
          <button
            className="link"
            onClick={() => {
              limit(5);
              windowSize(5);
              filter(false);
            }}
          >
            <RotateCcw />
            Restore server settings
          </button>
        </section>
        <section className="panel">
          <div className="lesson-label">
            <ChartNoAxesColumn size={16} />
            Session outcomes
          </div>
          <div className="matrix">
            {["TP", "FP", "FN", "TN"].map((k) => (
              <div key={k} className={k}>
                <strong>{result[k]}</strong>
                {names[k]}
              </div>
            ))}
          </div>
          <div className="quality">
            {[
              ["Precision", "precision", "Flagged sessions that needed review"],
              ["Recall", "recall", "Review sessions the rule caught"],
            ].map(([name, k, help]) => (
              <div key={k}>
                <b>
                  {name} · {percent(result[k])}
                </b>
                <small>{help}</small>
                <div>
                  <span style={{ width: percent(result[k] || 0) }} />
                </div>
                <small>Default {percent(base[k])}</small>
              </div>
            ))}
          </div>
        </section>
      </div>
      <section className="panel list">
        <div className="tools flex flex-wrap items-center justify-between">
          <h2>Session results</h2>
          <button className="btn" onClick={() => filter(!only)}>
            {only ? "Show all sessions" : "Show errors only"}
          </button>
          <button
            className="link"
            onClick={() =>
              download("SentinelX-rule-review", {
                synthetic: true,
                rule: "failure",
                threshold,
                minutes,
                examples,
                result,
                base,
              })
            }
          >
            <Download />
            Export comparison
          </button>
        </div>
        <div className="overflow-x-auto">
          <table>
            <thead>
              <tr>
                {["Session", "Expected", "Peak count", "Alerts", "Outcome"].map(
                  (k) => (
                    <th key={k}>{k}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {data.map((r) => (
                <tr key={r.name}>
                  <td>{r.name}</td>
                  <td>{r.label ? "Review" : "Routine"}</td>
                  <td>{r.peak}</td>
                  <td>{r.alerts}</td>
                  <td>
                    <span className={r.outcome}>{names[r.outcome]}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!data.length && <p className="tools">No errors in these examples.</p>}
      </section>
      <p className="foot">
        Each session is independent. A session counts as flagged if any attempt
        meets the rule. These hand-labeled examples illustrate trade-offs and
        cannot establish real-world accuracy.
      </p>
    </div>
  );
}
