import React from "react";
import {
  Clock3,
  FastForward,
  Globe,
  UserRound,
  RotateCcw,
  CircleX,
  CircleCheck,
  Play,
} from "lucide-react";
import { LOGIN_LIMIT, WINDOW_MS, loginSeverity } from "../rules.js";
import { users, networks, counts } from "./login-practice.js";

const clock = (ms) => new Date(ms + 9 * 3600000).toISOString().slice(11, 19);
const columns = [
  "Time",
  "User",
  "IP address",
  "Sign-in",
  "IP rule",
  "User preview",
];

function Meter({ icon: Icon, label, scope, value, color }) {
  const high = loginSeverity(value) === "High";
  return (
    <section
      className="panel sign-meter"
      style={{ "--accent": high ? "#ffac67" : color }}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2">
          <Icon size={18} />
          {label}
        </h2>
        <b>{high ? "High alert" : "Below threshold"}</b>
      </div>
      <p>{scope}</p>
      <strong>{value}</strong> {value === 1 ? "failure" : "failures"}
      <div className="sign-scale" aria-hidden="true">
        {Array.from({ length: LOGIN_LIMIT }, (_, i) => (
          <i key={i} className={i < value ? "filled" : ""} />
        ))}
      </div>
    </section>
  );
}

function explain({ user, history, now }, n) {
  if (!history.length)
    return "Start with a failed login or load an example. Each click advances the practice clock by one second.";
  if (now - history[0].time > WINDOW_MS)
    return "The earlier events are outside the five-minute window. The log keeps their original ratings.";
  if (n.ip >= LOGIN_LIMIT && n.user >= LOGIN_LIMIT)
    return "Both thresholds are met. Check whether the same sign-ins contributed to each count. An alert alone cannot confirm a break-in.";
  if (n.ip >= LOGIN_LIMIT)
    return "Only the IP rule is high for this selection. People sharing a network can trigger one alert together.";
  if (n.user >= LOGIN_LIMIT)
    return (
      "Only the user rule is high for " +
      user +
      ". A user’s failures can span multiple networks."
    );
  return "Both counts are below the threshold. Try changing the user or network to compare their recent activity.";
}

export function LoginLab({ practice, dispatch }) {
  const { user, ip, now, history } = practice;
  const n = counts(practice);
  const act = (type) => () => dispatch({ type });
  const select = (type) => (e) => dispatch({ type, value: e.target.value });
  return (
    <div className="sign-lab">
      <section className="panel">
        <div className="sign-line">
          <h2>Practice a sign-in</h2>
          <span className="sign-time">
            <Clock3 size={16} /> {clock(now)}
          </span>
          <button className="link" onClick={act("reset")}>
            <RotateCcw />
            Reset
          </button>
        </div>
        <div className="sign-pair">
          <label>
            Practice user
            <select value={user} onChange={select("user")}>
              {users.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <label>
            Network
            <select value={ip} onChange={select("ip")}>
              {Object.entries(networks).map(([name, address]) => (
                <option key={name} value={address}>
                  {name} · {address}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="sign-line">
          <button className="btn primary" onClick={act("failure")}>
            <CircleX />
            Record failed login
          </button>
          <button className="btn" onClick={act("success")}>
            <CircleCheck />
            Record successful login
          </button>
          <button className="btn" onClick={act("advance")}>
            <FastForward />
            Advance 6 minutes
          </button>
        </div>
        <div className="sign-line sign-examples">
          <span>Start a fresh example</span>
          <button className="link" onClick={act("shared")}>
            <Play />
            Two users, one IP
          </button>
          <button className="link" onClick={act("roaming")}>
            <Play />
            One user, two IPs
          </button>
        </div>
      </section>
      <div className="sign-pair">
        <Meter
          icon={Globe}
          label="IP rule"
          scope={ip + " · All users"}
          value={n.ip}
          color="var(--mint)"
        />
        <Meter
          icon={UserRound}
          label="User rule · Preview"
          scope={user + " · All networks"}
          value={n.user}
          color="#b6a4ff"
        />
      </div>
      <div className="sign-note" role="status" aria-atomic="true">
        <span className="sr-only">
          {n.ip} IP failures, {n.user} user failures.{" "}
        </span>
        {history[0]?.time === now &&
          !history[0].failed &&
          "Successful login. Earlier failures still count. "}
        {explain(practice, n)}
      </div>
      <section className="panel list">
        <div className="tools sign-line">
          <h2>Practice log</h2>
          <span>
            Latest 100 · {LOGIN_LIMIT} failures in {WINDOW_MS / 60000} minutes
            trigger a high alert
          </span>
        </div>
        {history.length ? (
          <div className="sign-scroll">
            <table aria-label="Practice log">
              <thead>
                <tr>
                  {columns.map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {history.map((row) => (
                  <tr key={row.time}>
                    {[
                      clock(row.time),
                      row.user,
                      row.ip,
                      row.failed ? "Failed" : "Successful",
                      row.ipLevel,
                      row.userLevel,
                    ].map((value, i) => (
                      <td
                        key={columns[i]}
                        data-label={columns[i]}
                        data-rating={i >= 4 ? value : undefined}
                      >
                        {value}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="sign-empty">
            Your first practice sign-in will appear here.
          </p>
        )}
      </section>
      <p className="foot">
        The dashboard uses the IP rule. The user rule runs only here. No
        passwords are requested. Reloading clears the lab.
      </p>
    </div>
  );
}
