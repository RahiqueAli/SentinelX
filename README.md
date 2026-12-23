# SentinelX 2.0 · Alert correlation and incident review

A full-stack mini SIEM for investigating security events in a controlled lab. Follow a sign-in alert from the first failed login to a documented resolution, or compare a rule-based alert with a statistical outlier.

**[Start here](RELEASE.md)** for the interview walkthrough, test results and publishing guide. The release ZIP includes a browser-only preview called SentinelX-Demo.html. Open it directly for an offline demonstration. Use the server below to demonstrate authentication, persistence and WebSockets.

## Investigate and share findings

In **Event logs**, enter `kind:failure -host:lab` to find failed sign-ins outside one host. Combine exact field matches with spaces, or use quotes for a phrase. Open an event to find other activity from the same IP, host or account. **Export JSON** downloads all matches in the current window, including rows beyond the current page, within the 5,000 loaded events.

In **Event logs** or **Incidents**, expand **Saved searches & bookmarks**. Analysts can save the current query, severity, status, view and relative time window. To bookmark a specific event, open its details and add a note. Both roles can reopen shared findings. Only analysts can remove them. Notes and queries are shared, so keep credentials out of them. Demo and live collections are separate. The standalone offline version does not store shared entries.

The workflow draws on [Elastic saved queries](https://www.elastic.co/docs/explore-analyze/query-filter/tools/saved-queries) and [Microsoft Sentinel hunting bookmarks](https://learn.microsoft.com/en-us/azure/sentinel/bookmarks). SentinelX uses its own small search syntax.

## A case you can reproduce

Select **Cases → Replay 13 events** as a demo analyst. Ten failed sign-ins produce six alerts under the rolling five-minute rule. A successful login adds context. A permission change and a statistically unusual transfer add two more alerts. One case links the eight alerts while preserving all 13 original events.

![Case queue and four-stage synthetic investigation](investigations.png)

The 87.5% reduction shown on that case compares one entry with eight. The dashboard percentage covers the entire loaded queue and will differ. Neither number measures time saved or detector accuracy.

Open **Replay lab** to run the same counting rule over 16 labeled synthetic sessions. Change the threshold from five to six and compare the false alarms and misses. See the [engineering notes](ENGINEERING.md) for the assumptions, algorithms and concurrency design.

![Interactive backtest on synthetic examples](backtest.png)

## Login Security Lab

Choose **Login lab** in the sidebar or **Try login failures** on Overview. Select a fictional user and a network, then record sign-ins. Both counters use five failures in a rolling five-minute window. The IP rule mirrors the dashboard detector. The user rule is a practice comparison.

- **Two users, one IP** combines three failures for Asha and two for Ravi. Only the IP rule flags the fifth failure.
- **One user, two IPs** splits Asha's five failures between Campus and Home. Only the user rule flags the fifth failure.
- **Advance 6 minutes** clears both rolling counts. The practice log retains the original decisions for the last 100 events.

Each example starts a fresh exercise. Signing out, refreshing or resetting clears it. This lab takes no passwords and writes nothing to the incident queue. For auditing actual sign-ins to the local application, see [Live sign-in lab](#live-sign-in-lab).

![Five failures across two networks in the Login Security Lab](login-lab.png)

New to cybersecurity? Follow the [first lesson](FIRST-LESSON.md) and open **Learn** inside the dashboard. Try changing a sample threshold, trace a five-minute timeline, export a case and test your understanding with four practice questions. The preview and classifier share the threshold logic in rules.js. Changing the slider leaves the server configuration untouched.

![Practice case and rule preview](learn.png)

## Run locally

Use Node.js 24. On Windows, double-click **Start SentinelX.cmd** in the extracted folder. The launcher installs missing packages on first use and opens the local demo. Keep the terminal open. Press Ctrl+C to stop a server started there.

For a clean checkout, run these commands from the directory containing package.json. On Windows use npm.cmd if PowerShell blocks npm.ps1.

```sh
npm ci
npm run build
npm start
```

Open [the local case workspace](http://127.0.0.1:4320/#cases), select **Analyst** and click **Open demo**. The first database initialization can take several seconds. Rebuild after editing src. If port 4320 is busy, close the existing instance or set PORT before npm start. The v2 demo launcher always uses 4320. It uses a separate working directory for data so an older demo can remain open.

### Three-minute walkthrough

1. Choose **Last 6 hours**. Select a severity in the ring legend to filter events. Open an unusual transfer to inspect the features and score.
2. Choose **Simulate alert**. The server inserts five synthetic failed sign-ins, all from one example IP. The fifth failure in a rolling five-minute window qualifies as high severity. Each additional qualifying failure creates another incident.
3. Change the status to **Investigating**, add a note and save. Open **Incidents**, search for `case-demo`, reopen the row and resolve it with a second note. Reload and check the history.
4. Select **PDF report**. Reports cover the most recent 5,000 events independent of dashboard filters. Sign out and enter as **Viewer** to demonstrate read-only access. To compare both roles simultaneously, use a private window for the second session.

The demo binds to loopback, uses public role credentials internally, seeds simulated records and adds a simulated event every eight seconds while clients are connected. It reads no device logs. Demo state persists in cases-data. A new day of examples is seeded on startup if no demo records exist from the last 24 hours. Use fictional notes. Never expose demo mode through a tunnel or public proxy.

## Live sign-in lab

Double-click **Start Live Lab.cmd** on Windows, or run `npm run lab` after installing and building. It opens a separate workspace at [127.0.0.1 on port 4311](http://127.0.0.1:4311). Each launch creates two random passwords and an empty in-memory database. Keep the terminal private and use only the temporary credentials printed there.

1. Sign in as **Analyst** and open **Event logs**. The first row is your own successful sign-in. Click the row to verify that the source is **Sign-in**.
2. Open the same URL in a private browser window and sign in as **Viewer**. Watch the analyst window for a second row without refreshing. This demonstrates a real application event moving through PostgreSQL and Socket.IO.
3. Close the private window. Press Ctrl+C in the live lab terminal to discard its sessions, passwords and events. The simulated demo uses a separate database and cookie.

The live lab records successful and rejected sign-ins handled by SentinelX, including the role (or “unknown”), direct peer IP, host and time. Requests rejected before authentication, such as rate-limited requests, are excluded. Only a fixed set of fields enters the event pipeline. Passwords and raw headers are excluded. No device logs are read. Behind a proxy, the direct IP can identify the proxy rather than the end user. Authentication waits for the audit write, so an unavailable database also prevents sign-in.

## Architecture

```mermaid
flowchart LR
  A[Demo generator] --> C[Express event pipeline]
  B[Authorized JSON source] --> C
  L[Optional sign-in audit] --> C
  C --> D[Login correlation and rules]
  C --> E[Isolation Forest inference]
  F[Python training] -->|JSON trees| E
  D --> G[(PostgreSQL or PGlite)]
  E --> G
  G --> H[REST snapshots and PDF]
  C -->|After insert| I[Socket.IO]
  H --> J[React dashboard]
  I --> J
  J -->|Versioned incident update| G
  C -->|Critical API events| K[Optional SMTP]
```

- **server.js** handles Express routes, signed one-hour HTTP-only cookies, session revocation, role checks and Socket.IO authentication. Restarting invalidates all sessions.
- **store.js** creates the schema, indexes recent events and failed logins, and serializes writes in one process. A conditional SQL update checks the note count before appending history. A stale edit returns HTTP 409.
- **detect.js** validates normalized event data and scores transfers. High and critical events become incidents. The server assigns the timestamp on receipt.
- **src/app.jsx** renders React, Tailwind and Recharts views. Clients load a snapshot after connecting and merge socket events by ID. Filters, totals and IP activity use the newest 5,000 records. The database has no automatic deletion policy.
- **reports.js** creates PDF reports and optionally sends critical-event emails.

## Ingestion mode

Use a separate lab with authorized, sanitized telemetry. The default demo rejects external ingestion. Copy .env.example to .env and fill in independent random secrets. Generate each with `node -p "require('node:crypto').randomBytes(32).toString('hex')"`. Use hexadecimal for DB_PASSWORD to keep the connection URL valid. Keep .env private.

Run `node --env-file=.env server.js` after building to use embedded PostgreSQL in live-data. Set DATABASE_URL for an existing PostgreSQL server or run `docker compose up --build` with the supplied .env for the two-container configuration. Use a free port for ingestion. Compose binds the published port to localhost and persists database and report volumes. Use `docker compose down` to stop. The Windows launcher is for demo mode only.

For a sample event, run the following from a second terminal in the same directory while ingestion mode is running.

```sh
node --env-file=.env example.mjs
```

Send JSON to POST /api/ingest with an Authorization header containing Bearer followed by a space and the ingestion key. Required fields are type, actor, host and ip. Types are login, failure, blocked, privilege, malware, dns and transfer. For transfer include positive numeric kb and seconds. Actor and host accept up to 64 letters, digits, periods, underscores, @ or hyphens. Success returns 201 and an ID. Invalid payloads return 400, invalid credentials 403 and rate limiting 429. The limit is 120 requests per minute per client IP. For safe retries, supply an Idempotency-Key header. A repeated key and matching event return HTTP 200 and the original ID. Conflicting reuse returns 409. Use a unique key per source message.

The demo listens on port 4320. Ingestion and Compose default to 4310. If an older demo owns that port, stop it before running ingestion or use a different port and adjust your client.

Set AUDIT_SIGN_INS=true to enable the same sign-in logging in ingestion mode. Use a separate database for each workspace. API and sign-in events have distinct origins and independent failed-login counters. Disabling audit logging stops future audit writes and leaves prior records intact.

Set REPORT_HOURS to an integer from 1 to 500 to write PDFs in reports at this interval while running. The first runs after one interval. For optional email configure SMTP_URL, ALERT_FROM and ALERT_TO. Only critical API events trigger mail. Delivery failures are logged without retries.

### Deployment boundaries

This is a single-instance learning project. For a private cloud lab, run Compose on a Docker host such as EC2 with port 4310 accessible only via a private connection. Preserve WebSocket upgrades and the original Host header when using a reverse proxy. For HTTPS set SECURE_COOKIE=true. No cloud resources are provisioned here.

Before using real operational data, replace the two shared role accounts with individual identities, add retention and backup policies, protect secrets, review data handling and validate the model. A multi-instance deployment would also need shared sessions, distributed socket delivery and database-level coordination of event correlation. The app accepts normalized JSON rather than collecting raw OS logs. It does not block traffic or remediate threats.

## Verification

```sh
npm run portfolio
npm test
npx playwright install chromium --only-shell
npm run check:ui
npm run check:portfolio
npm run benchmark
npm run evaluate
```

The tests use temporary in-memory and on-disk PGlite databases. A loopback SMTP inbox captures an alert without forwarding it. The browser check exercises incident notes, reload, PDF download, mobile widths, role switching and live sign-in delivery across two independent browser sessions. Use GET /healthz for database readiness. The GitHub Actions verification workflow includes a separate Docker and PostgreSQL smoke test. The optional Pages workflow publishes only the generated offline simulation and requires a manual run.

## Model

The committed model runs in Node without Python. To retrain, use a Python 3.11 virtual environment, run `python -m pip install -r ml/requirements.txt`, then `python ml/train.py` and rerun the tests. The training script generates 4,000 synthetic sessions, fits 48 Isolation Forest trees and exports their split thresholds and adjusted path lengths. The 2% contamination setting determines the training cutoff. It does not estimate real fraud rates. The tests compare two scores against scikit-learn. A high anomaly score is a prompt to investigate.

See [Placement guide](PLACEMENTS.md) for interview talking points and a launch draft.
