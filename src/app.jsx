import React, { useState as state, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Library, BookmarkForm } from "./Library.jsx";
import { compileSearch } from "./hunt.js";
import { Learn, Evidence } from "./learn.jsx";
import { Cases, Replay } from "./investigations.jsx";
import { LoginLab } from "./LoginLab.jsx";
import { initialPractice, practiceReducer } from "./login-practice.js";
import { api, connect, portable } from "./client.js";
import {
  AreaChart,
  Area,
  ResponsiveContainer,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ShieldAlert,
  LayoutDashboard,
  ScrollText,
  Radio,
  Activity,
  TriangleAlert,
  Search,
  Download,
  LogOut,
  FlaskConical,
  X,
  ChevronRight,
  Clock3,
  Globe,
  ArrowRight,
  Check,
  Workflow,
  ShieldCheck,
  BookOpen,
  Layers,
  ChartNoAxesColumn,
  Fingerprint,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
const colors = {
  Critical: "#fc7085",
  High: "#ffac67",
  Medium: "#9d91ff",
  Low: "#39ddba",
};
const pages = [
  "Overview",
  "Event logs",
  "Incidents",
  "IP activity",
  "Detections",
  "Learn",
  "Cases",
  "Replay lab",
  "Login Security Lab",
];
const icons = [
  LayoutDashboard,
  ScrollText,
  ShieldAlert,
  Globe,
  Workflow,
  BookOpen,
  Layers,
  ChartNoAxesColumn,
  Fingerprint,
];
const routes = { "#learn": 5, "#cases": 6, "#replay": 7, "#login-lab": 8 };
const time = (t) => new Date(+t).toTimeString().slice(0, 8);
const num = (n) => n.toLocaleString("en-US");
function Brand() {
  return (
    <div className="brand flex items-center">
      <ShieldCheck size={29} />
      Sentinel<span>X</span>
    </div>
  );
}
function Login({ demo, auditSignIns, onLogin, googleClientId, nonce }) {
  const googleButton = useRef(null);
  useEffect(() => {
    if (!googleClientId) return;
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onerror = () =>
      err("Google sign-in unavailable. Use your password or try the demo.");
    script.onload = () => {
      if (!googleButton.current) return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        nonce,
        auto_select: false,
        callback: async ({ credential }) => {
          try {
            const result = await api("google", { credential });
            onLogin(result.role);
          } catch {
            err(
              "Google sign-in failed. Use the authorized account or refresh and retry.",
            );
          }
        },
      });
      window.google.accounts.id.renderButton(googleButton.current, {
        theme: "filled_black",
        size: "large",
        text: "signin_with",
        width: Math.min(340, googleButton.current.clientWidth),
      });
    };
    document.head.append(script);
    return () => script.remove();
  }, [googleClientId, nonce]);
  const [role, set] = state("analyst"),
    [error, err] = state("");
  async function submit(e) {
    e.preventDefault();
    try {
      onLogin(
        (
          await api("login", {
            role,
            password: demo ? role + "-demo" : e.target.password.value,
          })
        ).role,
      );
    } catch (ex) {
      err(ex.message);
    }
  }
  return (
    <div className="login grid place-items-center">
      <form onSubmit={submit} className="panel">
        <Brand />
        <h1>Security operations</h1>
        <p>
          {demo
            ? portable
              ? "Offline simulation. Roles are for practice. Reloading clears the session."
              : "Local demo with simulated security events."
            : auditSignIns
              ? "Sign-in results, roles and peer IP addresses are logged in this workspace."
              : "Sign in to your workspace."}
        </p>
        {googleClientId && (
          <div className="google-entry">
            <div ref={googleButton} />
            <div className="signin-divider">or use a password</div>
          </div>
        )}
        <label>
          Workspace role
          <select value={role} onChange={(e) => set(e.target.value)}>
            <option value="analyst">Analyst · investigate and resolve</option>
            <option value="viewer">Viewer · read only</option>
          </select>
        </label>
        {!demo && (
          <input
            aria-label="Password"
            autoComplete="current-password"
            name="password"
            type="password"
            placeholder="Password"
            required
          />
        )}
        <button className="primary">
          {demo ? "Open demo" : "Sign in"}
          <ArrowRight />
        </button>
        {error && <p role="alert">{error}</p>}
        {!demo && (
          <div className="instant">
            <a className="btn" href="/demo.html">
              <FlaskConical size={16} />
              Try instant demo
              <ArrowRight size={15} />
            </a>
            <small>Sample events only. No account required.</small>
          </div>
        )}
      </form>
    </div>
  );
}
function trend(rows, hours, n) {
  const end = Date.now(),
    step = (hours * 3600000) / n;
  const bins = Array.from({ length: n }, (_, i) => ({
    label: time(end - step * (n - i)).slice(0, 5),
    Events: 0,
    Incidents: 0,
  }));
  for (const e of rows) {
    const b = bins[n - 1 - Math.max(0, Math.floor((end - e.ts) / step))];
    if (b) {
      b.Events++;
      if (e.status) b.Incidents++;
    }
  }
  return bins;
}
function Card({ name, Icon, rows, color, hours, value, onClick }) {
  const values = trend(rows, hours, 24).map((b) => b.Events);
  const max = Math.max(1, ...values);
  const points = values
    .map((v, i) => [i * 4, 30 - (v / max) * 27].join(","))
    .join(" ");
  return (
    <button className="panel metric" style={{ "--c": color }} onClick={onClick}>
      <div className="flex items-center gap-2">
        <Icon size={17} />
        {name}
      </div>
      <div className="flex items-center justify-between">
        <strong>{num(value ?? rows.length)}</strong>
        {value == null ? (
          <svg width="84" height="34" viewBox="0 0 92 34">
            <polygon
              points={"0,34 " + points + " 92,34"}
              fill={color}
              opacity=".09"
            />
            <polyline
              points={points}
              stroke={color}
              strokeWidth="1.8"
              fill="none"
            />
          </svg>
        ) : (
          <span className="muted">View IPs ↗</span>
        )}
      </div>
    </button>
  );
}
function Charts({ rows, hours, filter }) {
  let end = 0;
  const parts = Object.entries(colors).map(([name, color]) => {
    const count = rows.filter((e) => e.severity === name).length;
    const start = end;
    end += (100 * count) / (rows.length || 1);
    return { name, color, count, stop: color + " " + start + "% " + end + "%" };
  });
  return (
    <div className="charts grid gap-4">
      <section className="panel">
        <div className="flex items-center justify-between">
          <h2>Event volume</h2>
          <span className="legend">
            <i />
            Events <i />
            Incidents
          </span>
        </div>
        <div className="graph">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={trend(rows, hours, 48)}
              margin={{ top: 10, right: 16, left: -24, bottom: 0 }}
            >
              <defs>
                <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#31dfb3" stopOpacity=".33" />
                  <stop offset="100%" stopColor="#31dfb3" stopOpacity=".01" />
                </linearGradient>
              </defs>
              <CartesianGrid
                vertical={false}
                stroke="#263142"
                strokeDasharray="4 5"
              />
              <XAxis
                dataKey="label"
                minTickGap={28}
                tickMargin={11}
                axisLine={false}
                tickLine={false}
              />
              <YAxis allowDecimals={false} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{
                  background: "#101923",
                  border: "1px solid #334153",
                  borderRadius: 10,
                }}
              />
              <Area
                type="monotone"
                dataKey="Events"
                isAnimationActive={false}
                strokeWidth={2}
                stroke="#39ddba"
                fill="url(#fill)"
              />
              <Area
                type="monotone"
                dataKey="Incidents"
                isAnimationActive={false}
                strokeWidth={2}
                stroke="#a593ff"
                fill="none"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>
      <section className="panel">
        <h2>Severity breakdown</h2>
        <div className="split flex items-center justify-around gap-5">
          <div
            className="ring"
            style={{
              background: rows.length
                ? "conic-gradient(" + parts.map((p) => p.stop).join(",") + ")"
                : "#233143",
            }}
          >
            <div>
              <b>{num(rows.length)}</b>Events
            </div>
          </div>
          <div className="grow">
            {parts.map((p) => (
              <button
                key={p.name}
                onClick={() => filter(p.name)}
                className="part"
              >
                <i style={{ background: p.color }} />
                {p.name}
                <b>{num(p.count)}</b>
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
function Badge({ e }) {
  return (
    <span className="badge" style={{ "--c": colors[e.severity] }}>
      <i />
      {e.severity}
    </span>
  );
}
function Table({ items, open }) {
  return (
    <div className="overflow-x-auto">
      <table>
        <thead>
          <tr>
            {[
              "Time",
              "Event",
              "Severity",
              "Source IP",
              "Host",
              "Status",
              "",
            ].map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((e) => (
            <tr key={e.id} onClick={() => open(e)}>
              <td title={new Date(+e.ts).toLocaleString()}>{time(e.ts)}</td>
              <td>
                <button>{e.title}</button>
              </td>
              <td>
                <Badge e={e} />
              </td>
              <td>{e.ip}</td>
              <td>{e.host}</td>
              <td>{e.status || "—"}</td>
              <td>
                <ChevronRight size={15} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!items.length && (
        <p className="p-8 text-center">
          No matching events in this time range.
        </p>
      )}
    </div>
  );
}
function Drawer({ e, events, close, edit, save, bookmark, pivot }) {
  const ref = useRef(),
    [error, err] = state("");
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(ev) => {
        if (ev.target === ref.current) close();
      }}
    >
      <section>
        <div className="drawer-top flex justify-between items-center">
          <span className="eyebrow">
            {e.status ? "Incident" : "Event"} #{e.id}
          </span>
          <button onClick={close} aria-label="Close">
            <X />
          </button>
        </div>
        <h1>{e.title}</h1>
        <Badge e={e} />
        <p>{e.reason}</p>
        {Object.entries({
          Recorded: new Date(+e.ts).toLocaleString(),
          "Source IP": e.ip,
          Host: e.host,
          Account: e.actor,
          Origin: e.origin,
          Status: e.status || "Logged",
        }).map(([k, v]) => (
          <div className="line" key={k}>
            {k}
            <b>{v}</b>
          </div>
        ))}
        <div className="hunt-row pivots">
          {["ip", "actor", "host"].map((k) => (
            <button key={k} className="link" onClick={() => pivot(k, e[k])}>
              Find same {k === "ip" ? "IP" : k}
            </button>
          ))}
        </div>
        {edit && !portable && <BookmarkForm event={e} save={bookmark} />}
        <Evidence event={e} events={events} />
        {e.history.map((h, i) => (
          <article key={i}>
            <b>
              {h.status} · {h.user}
            </b>
            <p>{h.note}</p>
            {new Date(h.ts).toLocaleString()}
          </article>
        ))}
        {e.status && edit && (
          <form
            onSubmit={async (ev) => {
              ev.preventDefault();
              try {
                await save(Object.fromEntries(new FormData(ev.target)));
              } catch (ex) {
                err(ex.message);
              }
            }}
          >
            <label>
              Incident status
              <select name="status" defaultValue={e.status}>
                <option>Open</option>
                <option>Investigating</option>
                <option>Resolved</option>
              </select>
            </label>
            <textarea
              name="note"
              placeholder="Add investigation notes…"
              required
              maxLength={500}
            />
            <button className="primary">
              <Check />
              Save update
            </button>
            {error && <p role="alert">{error}</p>}
          </form>
        )}
      </section>
    </dialog>
  );
}
function Workspace({ demo, auditSignIns, role, logout, casesEnabled }) {
  const [practice, dispatch] = React.useReducer(
    practiceReducer,
    initialPractice,
  );
  const [events, set] = state([]),
    [page, go] = state(routes[window.location.hash] || 0),
    [online, live] = state(false),
    [hours, range] = state(24),
    [q, search] = state(""),
    [severity, filter] = state(""),
    [status, stage] = state(""),
    [selected, open] = state(null),
    [limit, more] = state(30),
    [error, err] = state("");
  const edit = role === "analyst";
  const [entries, setEntries] = state([]);
  const latest = useRef(0);
  async function refreshLibrary() {
    const seq = ++latest.current;
    try {
      const data = await api("library");
      if (seq === latest.current) setEntries(data);
    } catch (ex) {
      if (seq === latest.current) err(ex.message);
    }
  }
  function mergeBatch(batch) {
    set((prev) => {
      const next = new Map(prev.map((e) => [e.id, e]));
      for (const row of batch) {
        const old = next.get(row.id);
        if (!old || old.history.length <= row.history.length)
          next.set(row.id, row);
      }
      return Array.from(next.values())
        .sort((a, b) => b.ts - a.ts || b.id - a.id)
        .slice(0, 5000);
    });
  }
  const merge = (e) => mergeBatch([e]);
  useEffect(() => {
    const socket = connect();
    let buffer = null;
    if (!portable) socket.on("library", refreshLibrary);
    socket.on("connect", async () => {
      if (!portable) refreshLibrary();
      const queue = [];
      buffer = queue;
      try {
        const data = await api("events");
        if (buffer !== queue || !socket.connected) return;
        set(data);
        if (queue.length) mergeBatch(queue);
        buffer = null;
        live(socket.connected);
        err("");
      } catch (ex) {
        err(ex.message);
      }
    });
    socket.on("event", (e) => (buffer ? buffer.push(e) : merge(e)));
    socket.on("batch", (batch) =>
      buffer ? buffer.push(...batch) : mergeBatch(batch),
    );
    socket.on("disconnect", (why) => {
      live(false);
      if (why === "io server disconnect") logout();
    });
    socket.on("connect_error", (ex) => {
      live(false);
      if (ex.message === "Unauthorized") logout();
    });
    const tick = setInterval(() => set((prev) => [...prev]), 30000);
    return () => {
      socket.disconnect();
      clearInterval(tick);
    };
  }, []);
  const rows = events.filter((e) => Date.now() - e.ts < hours * 3600000);
  const incidents = rows.filter((e) => e.status),
    active = incidents.filter((e) => e.status !== "Resolved");
  const counts = new Map();
  for (const e of rows) counts.set(e.ip, (counts.get(e.ip) || 0) + 1);
  const ips = Array.from(counts, ([ip, count]) => ({ ip, count })).sort(
    (a, b) => b.count - a.count,
  );
  const matches = compileSearch(q);
  const items = (page === 2 ? incidents : rows).filter(
    (e) =>
      (!severity || e.severity === severity) &&
      (!status ||
        (status === "Active"
          ? e.status && e.status !== "Resolved"
          : e.status === status)) &&
      matches(e),
  );
  function nav(p, s = "", v = "", query = "") {
    if (!portable || location.protocol === "https:")
      history.replaceState(
        null,
        "",
        Object.keys(routes).find((key) => routes[key] === p) ||
          location.pathname,
      );
    go(p);
    search(query);
    stage(v);
    filter(s);
    more(30);
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    const jump = () => nav(routes[location.hash] || 0);
    window.addEventListener("hashchange", jump);
    return () => window.removeEventListener("hashchange", jump);
  }, []);
  async function simulate() {
    try {
      const e = await api("demo", {});
      merge(e);
      open(e);
    } catch (ex) {
      err(ex.message);
    }
  }
  return (
    <div className="shell">
      <aside>
        <Brand />
        <div className="eyebrow">Workspace</div>
        <nav>
          {[0, 6, 1, 2, 3, 4, 7, 8, 5].map((i) => {
            const name = pages[i];
            const Icon = icons[i];
            return (
              <button
                className={page === i ? "current" : ""}
                key={name}
                onClick={() => nav(i)}
              >
                <Icon />
                {i === 8 ? "Login lab" : name}
                {i === 2 && <em>{active.length}</em>}
              </button>
            );
          })}
        </nav>
        <footer>
          <div className="flex items-center gap-3">
            <span className="avatar">{edit ? "AN" : "VI"}</span>
            <div className="grow capitalize">
              {role}
              <small>{demo ? "Demo workspace" : "Operations"}</small>
            </div>
            <button
              aria-label="Sign out"
              onClick={async () => {
                if (portable && location.pathname === "/demo.html") {
                  location.assign("/");
                  return;
                }
                await api("logout", {});
                logout();
              }}
            >
              <LogOut />
            </button>
          </div>
        </footer>
      </aside>
      <main>
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Radio size={17} />
            <span>
              {portable
                ? "Offline demo"
                : online
                  ? "Live stream"
                  : "Connecting…"}
            </span>
            <small>
              {demo
                ? "Simulated data"
                : auditSignIns
                  ? "Sign-in logging on"
                  : "API events"}
            </small>
          </div>
          <div className="flex gap-2">
            {demo && edit && page !== 8 && (
              <button className="btn" onClick={simulate}>
                <FlaskConical />
                Simulate alert
              </button>
            )}
            {page === 8 ? (
              <span className="practice-label">
                <FlaskConical /> Practice only
              </span>
            ) : portable ? (
              <button className="btn primary" onClick={() => window.print()}>
                Print view
              </button>
            ) : (
              <a
                className="btn primary"
                href="/api/report"
                title="Latest 5,000 events across all time ranges"
              >
                <Download />
                PDF report
              </a>
            )}
          </div>
        </header>
        <div className="content">
          {error && <p role="alert">{error}</p>}
          <div className="heading flex items-center justify-between">
            <div>
              <h1>{page ? pages[page] : "Security overview"}</h1>
              <p>
                {
                  [
                    "Monitor event traffic and investigate suspicious activity.",
                    "Search activity by computer, account, event or IP address.",
                    "Review high and critical events and document your findings.",
                    "Explore traffic volume by source address.",
                    "How recorded activity becomes an incident.",
                    "Start with a sign-in alert. Learn how to read the evidence and explain your conclusion.",
                    "Group related alerts, review the sequence and record one decision.",
                    "Measure how a rule change affects false alarms and missed sessions.",
                    "Compare failed sign-ins by IP address and by user. Practice events stay in this tab and never enter your incident queue.",
                  ][page]
                }
              </p>
            </div>
            {page < 4 && (
              <label className="period">
                <Clock3 />
                <select
                  aria-label="Time range"
                  value={hours}
                  onChange={(e) => range(+e.target.value)}
                >
                  {[1, 6, 12, 24, 72].map((n) => (
                    <option key={n} value={n}>
                      Last {n} hour{n > 1 ? "s" : ""}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {page === 0 && (
            <>
              <div className="quick-actions">
                <button onClick={() => nav(6)}>
                  <Layers />
                  Investigate linked alerts <ArrowRight />
                </button>
                <button onClick={() => nav(7)}>
                  <ChartNoAxesColumn />
                  Backtest a rule
                </button>
                <button onClick={() => nav(8)}>
                  <Fingerprint />
                  Try login failures
                </button>
                <button onClick={() => nav(5)}>
                  <BookOpen />
                  First investigation
                </button>
              </div>
              <div className="metrics grid grid-cols-2 xl:grid-cols-4 gap-4">
                <Card
                  Icon={Activity}
                  name="Total events"
                  color={colors.Low}
                  rows={rows}
                  hours={hours}
                  onClick={() => nav(1)}
                />
                <Card
                  Icon={ShieldAlert}
                  name="Active incidents"
                  color={colors.High}
                  rows={active}
                  hours={hours}
                  onClick={() => nav(2, "", "Active")}
                />
                <Card
                  Icon={TriangleAlert}
                  name="Critical events"
                  color={colors.Critical}
                  rows={rows.filter((e) => e.severity === "Critical")}
                  hours={hours}
                  onClick={() => nav(1, "Critical")}
                />
                <Card
                  Icon={Globe}
                  name="Unique IPs"
                  color={colors.Medium}
                  rows={rows}
                  value={ips.length}
                  hours={hours}
                  onClick={() => nav(3)}
                />
              </div>
              <Charts rows={rows} hours={hours} filter={(s) => nav(1, s)} />
            </>
          )}
          {page <= 2 && (
            <section className="panel list">
              <div className="tools flex items-center gap-3 flex-wrap">
                {page === 0 ? (
                  <>
                    <h2 className="grow">Recent incidents</h2>
                    <button className="link" onClick={() => nav(2)}>
                      View all <ArrowRight />
                    </button>
                  </>
                ) : (
                  <>
                    <label className="search grow">
                      <Search />
                      <input
                        placeholder="Search events…"
                        aria-label="Search events"
                        maxLength={512}
                        value={q}
                        onChange={(e) => search(e.target.value)}
                      />
                    </label>
                    <select
                      aria-label="Severity"
                      value={severity}
                      onChange={(e) => filter(e.target.value)}
                    >
                      <option value="">All severities</option>
                      {Object.keys(colors).map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                    {page === 2 && (
                      <select
                        aria-label="Status"
                        value={status}
                        onChange={(e) => stage(e.target.value)}
                      >
                        <option value="">All statuses</option>
                        {["Active", "Open", "Investigating", "Resolved"].map(
                          (s) => (
                            <option key={s}>{s}</option>
                          ),
                        )}
                      </select>
                    )}
                  </>
                )}
              </div>
              {page > 0 && (
                <Library
                  entries={entries}
                  edit={edit}
                  portable={portable}
                  items={items}
                  criteria={{ q, page, severity, status, hours }}
                  reset={() => nav(page)}
                  apply={(x) => {
                    range(x.hours);
                    nav(x.page, x.severity, x.status, x.q);
                  }}
                  open={(e) => open(events.find((row) => row.id === e.id) || e)}
                  save={(data) => api("library", data)}
                  remove={(id) => api("library/" + id, {}, "DELETE")}
                />
              )}
              <Table
                items={
                  page === 0 ? incidents.slice(0, 6) : items.slice(0, limit)
                }
                open={open}
              />
              {page > 0 && (
                <div className="tools flex justify-between">
                  <span>
                    {num(items.length)}{" "}
                    {items.length === 1 ? "match" : "matches"}
                  </span>
                  {limit < items.length && (
                    <button className="link" onClick={() => more(limit + 50)}>
                      Load more
                    </button>
                  )}
                </div>
              )}
            </section>
          )}
          {page === 3 && (
            <section className="panel">
              {ips.map(({ ip, count }) => (
                <button
                  key={ip}
                  className="ip"
                  onClick={() => nav(1, "", "", "ip:" + ip)}
                >
                  <span>{ip}</span>
                  <div>
                    <i style={{ width: (100 * count) / ips[0].count + "%" }} />
                  </div>
                  {count}
                  <ChevronRight />
                </button>
              ))}
              {!ips.length && "No IP activity"}
            </section>
          )}
          {page === 4 && (
            <div className="grid gap-4">
              {[
                [
                  "Repeated login failures",
                  "Five or more failures from one IP within five minutes create a high-severity incident for each qualifying event.",
                ],
                [
                  "Unusual data transfer",
                  "An Isolation Forest compares volume and duration to a synthetic baseline. A high score prompts review.",
                ],
                [
                  "Privilege change",
                  "Every access elevation event is marked high for analyst review.",
                ],
                [
                  "Malware detected",
                  "Every malware report from an endpoint sensor creates a critical incident.",
                ],
              ].map(([name, desc]) => (
                <section className="panel" key={name}>
                  <h2>{name}</h2>
                  <p>{desc}</p>
                </section>
              ))}
            </div>
          )}
          {page === 5 && (
            <Learn
              canSimulate={demo && edit}
              simulate={simulate}
              open={open}
              viewLogs={() => nav(1)}
              latest={events.find(
                (row) =>
                  row.origin === "Demo" &&
                  row.actor === "case-demo" &&
                  row.kind === "failure" &&
                  row.status,
              )}
            />
          )}
          {page === 6 && (
            <Cases
              events={events}
              edit={edit}
              demo={demo}
              open={open}
              mergeBatch={mergeBatch}
              enabled={casesEnabled}
            />
          )}
          {page === 7 && <Replay />}
          {page === 8 && <LoginLab practice={practice} dispatch={dispatch} />}
          {page < 4 && (
            <p className="foot">
              Latest {num(events.length)} of up to 5,000 events · Times shown
              locally ·{" "}
              {portable
                ? "Practice changes reset on reload"
                : "PDF includes all loaded time ranges"}
            </p>
          )}
        </div>
      </main>
      {selected && (
        <Drawer
          e={selected}
          bookmark={(data) => api("library", data)}
          pivot={(key, value) => {
            open(null);
            nav(1, "", "", key + ":" + JSON.stringify(value));
          }}
          events={events}
          close={() => open(null)}
          edit={edit}
          save={async (data) => {
            if (!data.note.trim()) throw Error("Add a note before saving.");
            merge(
              await api(
                "incidents/" + selected.id,
                { ...data, version: selected.history.length },
                "PATCH",
              ),
            );
            open(null);
          }}
        />
      )}
    </div>
  );
}
function App() {
  const [config, set] = state(null);
  useEffect(() => {
    api("config")
      .then(set)
      .catch(() => set({ error: true }));
  }, []);
  if (!config) return null;
  if (config.error) return <p>Server unavailable. Reload to reconnect.</p>;
  const change = (role) => set({ ...config, role });
  return config.role ? (
    <Workspace
      {...config}
      logout={() => (config.demo ? change(null) : location.reload())}
    />
  ) : (
    <Login {...config} onLogin={change} />
  );
}
createRoot(document.getElementById("root")).render(<App />);
