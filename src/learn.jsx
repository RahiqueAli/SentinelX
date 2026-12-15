import React, { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Download,
  FlaskConical,
  ListTree,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { LOGIN_LIMIT, loginSeverity } from "../rules.js";
import { collectEvidence, caseFile } from "./evidence.js";

const explanations = {
  failure: [
    "A sign-in failed. Several failures can come from a person mistyping a password or from separate users sharing an address.",
    "Compare the accounts and computers in the timeline. Check for a later successful sign-in in Event logs.",
  ],
  transfer: [
    "This records data sent out of a system. The model compares the amount and duration to generated examples. Its score measures how unusual the transfer looks.",
    "Check whether an expected job, such as a backup, explains the transfer. The score is not a probability of theft.",
  ],
  privilege: [
    "Someone’s permissions changed. An administrator may have approved the change.",
    "Look for an approved request for this account and computer.",
  ],
  malware: [
    "A source reported possible harmful software. SentinelX displays that report.",
    "Check the original report and ask the device owner or security team to verify it.",
  ],
  login: [
    "The application accepted a sign-in. This alone cannot tell us who used the account.",
    "Look for earlier failures from the same address. Compare the account and computer.",
  ],
  dns: [
    "A device requested the network address for a name. This is common when opening websites.",
    "This record does not include the requested name. You would need the original log to review it.",
  ],
  blocked: [
    "A network policy denied a connection. A configuration issue can also cause this.",
    "Check what the application was expected to access and review the source log.",
  ],
};

export function Evidence({ event, events }) {
  const [expanded, expand] = useState(false);
  const evidence = collectEvidence(event, events);
  const { items, failures, partial } = evidence;
  const [meaning, next] = explanations[event.kind] || [
    "Review the source record.",
    "Check the surrounding activity.",
  ];
  const visible = expanded ? items : items.slice(-5);
  function download() {
    const file = JSON.stringify(caseFile(event, evidence), null, 2);
    const url = URL.createObjectURL(
      new Blob([file], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download =
      "SentinelX-" +
      (event.origin === "Demo" ? "demo-" : "") +
      "case-" +
      event.id +
      ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  return (
    <div className="evidence">
      <details className="explain" open={!!event.status}>
        <summary>What does this mean?</summary>
        <p>{meaning}</p>
        <p>
          <b>Next check</b> · {next}
        </p>
      </details>
      <h2>
        <ListTree size={17} /> Evidence timeline
      </h2>
      <p>
        Same IP and source, from five minutes before this event through the
        selected row.
      </p>
      {event.kind === "failure" && (
        <b className="fail-count">
          {failures} failed {failures === 1 ? "sign-in" : "sign-ins"} shown ·{" "}
          {LOGIN_LIMIT} trigger a high alert
        </b>
      )}
      {partial && (
        <p className="caution">
          Earlier records may be outside the 5,000-event limit.
        </p>
      )}
      {items.length > 5 && (
        <button className="link" onClick={() => expand(!expanded)}>
          {expanded
            ? "Show latest five"
            : "Show all " + items.length + " records"}
        </button>
      )}
      <ol>
        {visible.map((row) => (
          <li
            key={row.id}
            className={event.id === row.id ? "selected-event" : ""}
          >
            <time>
              {new Date(+row.ts).toTimeString().slice(0, 8)}
              <small>#{row.id}</small>
            </time>
            <div>
              <b>{row.title}</b>
              <small>
                {row.actor} · {row.host}
                {row.id === event.id ? " · Selected" : ""}
              </small>
            </div>
          </li>
        ))}
      </ol>
      <button className="link" onClick={download}>
        <Download />
        Download case JSON
      </button>
      <small>Includes account, address and saved notes. Keep it private.</small>
    </div>
  );
}

const terms = [
  [
    "SIEM",
    "Security Information and Event Management. A tool that brings activity records together so an analyst can spot patterns and investigate them.",
  ],
  [
    "Event and log",
    "An event is something that happened, like a failed sign-in. A log records events with details such as time and account.",
  ],
  [
    "IP address and host",
    "An IP address identifies a network connection here. Several people can share it. The host is the name of the computer or service in the record.",
  ],
  [
    "Alert and incident",
    "An alert calls attention to a pattern. An incident is a case to review. SentinelX opens a case for every high or critical event.",
  ],
  [
    "Severity",
    "How urgently a record deserves review. A high severity label alone cannot establish that someone accessed an account.",
  ],
  [
    "False positive",
    "A warning that turns out to have a harmless explanation. For example, the account owner forgot their password.",
  ],
  [
    "Anomaly",
    "Activity that differs from the examples a model learned from. A large scheduled backup could look unusual even when approved.",
  ],
  [
    "Analyst and viewer",
    "An analyst can investigate and update a case. A viewer can inspect records and download reports. The server checks these permissions.",
  ],
];
const questions = [
  [
    "What do five failed sign-ins from one address in five minutes establish?",
    [
      "An account was accessed.",
      "The sign-in rule was met.",
      "Five people tried to sign in.",
    ],
    1,
    "The records show failures. They tell us neither who tried nor whether anyone later got in.",
  ],
  [
    "Two students share a campus network. Why might their failures be counted together?",
    [
      "They may share a public IP address.",
      "They must have the same password.",
      "Every host is the same computer.",
    ],
    0,
    "This rule groups events by source and IP. An address can represent several people.",
  ],
  [
    "An approved backup gets flagged as unusual. What explains this?",
    [
      "All backups are dangerous.",
      "The score proves theft.",
      "Normal work can look unusual to the model.",
    ],
    2,
    "The model only sees volume and duration. An approved task can cause a false positive.",
  ],
  [
    "Which note best summarizes the simulated case?",
    [
      "A hacker definitely broke in.",
      "Five failed demo sign-ins met the rule. The records show no successful access in this example.",
      "Everything is safe because the status says Resolved.",
    ],
    1,
    "Good notes separate the facts you observed from claims you cannot verify. Resolving a case records a decision.",
  ],
];
function Quiz() {
  const [answers, set] = useState([]),
    [index, move] = useState(0);
  const score = answers.filter((a, i) => questions[i][2] === a).length;
  const done = index === questions.length;
  const [prompt, options, correct, why] = questions[index] || [];
  const picked = answers[index];
  return (
    <section className="panel quiz">
      <div className="lesson-label">
        Knowledge check ·{" "}
        {done ? "Results" : index + 1 + " of " + questions.length}
      </div>
      {done ? (
        <>
          <h2>
            {score} of {questions.length} correct
          </h2>
          <p>
            {score === questions.length
              ? "Now explain the sign-in rule aloud without reading the screen."
              : "Review the terms and try the questions again."}
          </p>
          <button
            className="btn"
            onClick={() => {
              set([]);
              move(0);
            }}
          >
            <RotateCcw />
            Try again
          </button>
        </>
      ) : (
        <>
          <h2>{prompt}</h2>
          {options.map((text, i) => (
            <button
              key={text}
              disabled={picked !== undefined}
              className={
                "answer " +
                (picked === undefined
                  ? ""
                  : i === correct
                    ? "right"
                    : picked === i
                      ? "wrong"
                      : "")
              }
              onClick={() => set([...answers, i])}
            >
              <span>{"ABC"[i]}</span>
              {text}
              {picked !== undefined && i === correct && <Check />}
            </button>
          ))}
          {picked !== undefined && (
            <div role="status">
              <p>
                <b>{picked === correct ? "Correct. " : "Look again. "}</b>
                {why}
              </p>
              <button className="link" onClick={() => move(index + 1)}>
                {index === questions.length - 1
                  ? "Show score"
                  : "Next question"}
                <ArrowRight />
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
function Playground() {
  const [limit, change] = useState(LOGIN_LIMIT);
  const high = loginSeverity(5, limit) === "High";
  return (
    <section className="panel playground">
      <div className="lesson-label">
        <SlidersHorizontal size={16} /> Rule preview
      </div>
      <h2>When should an alert appear?</h2>
      <p>
        Five failed attempts came from one address in five minutes. Move the
        threshold to see which attempts would open a case.
      </p>
      <div className="attempts">
        {[1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className={loginSeverity(i, limit) === "High" ? "raised" : ""}
          >
            <b>{i}</b>
            <small>{i >= limit ? "High" : "Logged"}</small>
          </div>
        ))}
      </div>
      <label>
        Alert threshold <b>{limit} failures</b>
        <input
          aria-label="Alert threshold"
          type="range"
          min="2"
          max="8"
          step="1"
          value={limit}
          onChange={(e) => change(+e.target.value)}
        />
      </label>
      <p aria-live="polite">
        {high
          ? 6 -
            limit +
            " high alert" +
            (limit === 5 ? "" : "s") +
            " · First at attempt " +
            limit +
            "."
          : "No high alerts · Five attempts are below the threshold."}
      </p>
      <button className="link" onClick={() => change(LOGIN_LIMIT)}>
        <RotateCcw />
        Reset to {LOGIN_LIMIT}
      </button>
      <small>Practice only. The server rule stays at {LOGIN_LIMIT}.</small>
    </section>
  );
}
export function Learn({ canSimulate, simulate, latest, open, viewLogs }) {
  return (
    <div className="lessons">
      <section className="panel lesson-start">
        <div className="lesson-label">
          <BookOpen size={16} /> First investigation · 3 min
        </div>
        <h2>Did someone get in?</h2>
        <p>
          Imagine you forgot your college portal password. Five failed attempts
          could be yours. How would an analyst decide what happened?
        </p>
        <ol>
          {[
            [
              "Read the event",
              "Find the account, computer and time in the record.",
            ],
            [
              "Check the pattern",
              "Count failed attempts from the same address in the evidence timeline.",
            ],
            [
              "Explain your decision",
              "Look for later sign-ins. Write down what you know and what you still need to verify.",
            ],
          ].map(([title, desc], i) => (
            <li key={title}>
              <span>{i + 1}</span>
              <div>
                <b>{title}</b>
                <p>{desc}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap gap-3">
          {latest && (
            <button className="primary" onClick={() => open(latest)}>
              Review case #{latest.id} <ArrowRight />
            </button>
          )}
          {canSimulate && (
            <button className={latest ? "btn" : "primary"} onClick={simulate}>
              <FlaskConical />
              Run practice case
            </button>
          )}
          {!canSimulate && (
            <button className="btn" onClick={viewLogs}>
              Explore event logs
              <ChevronRight />
            </button>
          )}
        </div>
        {canSimulate && (
          <small>
            Running a case adds five simulated failures to your demo.
          </small>
        )}
      </section>
      <Playground />
      <Quiz />
      <section className="panel glossary">
        <div className="lesson-label">Quick reference</div>
        <h2>Security terms in plain English</h2>
        {terms.map(([name, desc]) => (
          <details key={name}>
            <summary>{name}</summary>
            <p>{desc}</p>
          </details>
        ))}
      </section>
    </div>
  );
}
