# How the investigation engine works

## The design decision

The event ledger keeps individual alerts so an analyst can inspect the original records. The Cases screen builds a grouped view over up to 5,000 recent rows. This keeps single-event editing and the original incident dashboard usable in parallel with bulk review.

```mermaid
flowchart LR
  I[JSON or app sign-in] --> K[Validate and check delivery key]
  K --> D[Classify event]
  D --> E[(PostgreSQL events)]
  E --> S[REST snapshot and Socket.IO updates]
  S --> G[Group by identity and inactivity]
  G --> T[Timeline and priority]
  T --> R[Analyst decision]
  R --> V[Rebuild membership and check revision]
  V -->|Match| W[Atomic SQL update]
  W --> E
  V -->|Changed| C[409 and re-review]
```

### Correlation

1. Sort by server timestamp and then event ID. For the same millisecond the insertion ID breaks ties.
2. Keep sign-ins, failures and high or critical alerts. Index streams by the exact tuple of origin, account, address and host. More than 15 minutes between relevant events starts a new group.
3. Exclude groups with no alert. The first alert ID identifies the case in this snapshot. A dynamic group can change as the oldest rows leave the window. Export important reviews before records age out.
4. Look for an ordered subsequence of a repeated-failure alert, successful login, permission change and anomalous transfer. Each stage can be inspected in the underlying timeline. This is a review prompt, not evidence that the same person caused every event.
5. Compute a capped priority score from distinct signals. Repeated failures add 25, a subsequent sign-in 20, a privilege change 25, an unusual transfer 25, a complete ordered sequence 5 and a malware report 90. These are illustrative weights. They are independent of the Isolation Forest score.

Sorting costs O(n log n). Group construction and scanning are linear in the number of records in the snapshot. Grouping avoids merging unrelated accounts on a shared network, but it may split related activity if an address or host changes. The original failure detector still counts by origin and IP over five minutes, so high alerts can occur across separate accounts.

### Concurrent edits

The full app accepts PATCH /api/cases/:id with an outcome, a note and the revision from GET /api/cases. Only analysts can write. The server rebuilds the group from stored events. A revision encodes the first and last event IDs, event and alert counts, and the sum of append-only history lengths. The server never accepts an arbitrary client list of alert IDs.

All mutations use one process-local queue. A single SQL statement locks target rows in ID order, verifies their individual history lengths and updates all rows only if every version matches. A mismatch returns 409. The UI retains the draft and offers a way to review the newer state. The original detector labels remain available after resolution. The latest note and case ID are persisted on each linked alert. Case membership is derived, so this does not provide permanent case identifiers or a tamper-proof audit log.

Multiple application instances would need shared session state and database-level serialization for case membership and rolling-window counts. Queries and note storage also need bounded retention as the data grows.

### Retry-safe ingestion

A producer may supply an Idempotency-Key of 1–96 ASCII letters, digits, dots, underscores, colons or hyphens. Use one unique key per logical event in this database. The server hashes the key and the normalized fields that affect the event. A partial unique index prevents duplicate rows. A first insert returns 201, an identical retry returns 200 with the original ID and a different payload under the same key returns 409. A retry does not emit another socket notification or send another email. Requests without a key continue to create new events. This protects against accidental resubmission, without guaranteeing delivery to external mail systems.

### Reproducible results

Run npm test, npm run check:ui and npm run check:portfolio after building both versions. The tests cover concurrent delivery, stale decisions, single-event edits during review, identity boundaries, chronology, exports and browser workflows.

The demo creates 13 synthetic events. The first four failures are below the alert threshold. Failures five through ten create six alerts. A successful sign-in adds context, then a permission change and an unusual transfer add two alerts. All eight alerts qualify for one group. Seven fewer queue entries divided by eight gives 87.5% for this fixture alone.

| Threshold over five minutes | Flagged correctly | False alarms | Missed | Cleared correctly | Precision | Recall |
|---|---:|---:|---:|---:|---:|---:|
| 4 | 7 | 3 | 1 | 5 | 70% | 87.5% |
| 5 | 6 | 2 | 2 | 6 | 75% | 75% |
| 6 | 6 | 1 | 2 | 7 | 85.7% | 75% |
| 7 | 3 | 1 | 5 | 7 | 75% | 37.5% |

The Replay lab applies a two-pointer sliding window to each of 16 hand-labeled synthetic sessions. A session is flagged if any attempt reaches the threshold. Precision measures how many flagged sessions were labeled for review. Recall measures how many sessions labeled for review were flagged. These examples cannot establish production performance. The lab only changes its preview. The separate npm run evaluate command tests the transfer model on synthetic distribution shifts.
