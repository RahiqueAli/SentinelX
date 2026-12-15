# SentinelX 2.0 | Placement guide

## CV entry

**SentinelX | Security event correlation and investigation platform**

React, Node.js, Express, PostgreSQL, Socket.IO, Python, scikit-learn, Playwright

- Built a full-stack investigation dashboard that grouped eight related alerts into one review case in a 13-event simulation while retaining the full evidence timeline.
- Implemented retry-safe ingestion with a PostgreSQL unique index and optimistic concurrency checks for atomic case updates. Tested simultaneous reviews and duplicate deliveries.
- Developed a rule backtesting tool for 16 labeled synthetic sessions and integrated an Isolation Forest trained on 4,000 generated transfer records.

Use only claims you can explain and reproduce. Link the source and interactive preview after publishing. Describe your use of coding assistance accurately.

## LinkedIn draft

Eight alerts landed in my dashboard. How many investigations should that create?

My first version of SentinelX showed every alert separately. In a practice session, repeated sign-in failures filled the queue with similar entries. I wanted to see related events together without losing the original evidence.

With coding assistance, I built a case view that groups activity by account, host, IP address and source. In this simulated example, 13 events generated eight alerts and one investigation. The timeline shows a successful login after repeated failures, followed by a permission change and an unusual transfer.

I also added a replay lab. On 16 labeled examples, raising the threshold from five failures to six removed one false alarm. Raising it to seven missed three additional sessions that needed review.

That trade-off is my favorite part of the demo. A quieter dashboard can still miss important activity.

The video shows synthetic events. The project uses React, Node.js, PostgreSQL, Socket.IO and scikit-learn.

#FullStackDevelopment #Cybersecurity #PostgreSQL #BuildInPublic

## Posting checklist

Attach SentinelX-Walkthrough.mp4. Add the public repository and demo URLs only after you test both in a private browser window. Use the original video or investigations.png. Keep private notes and live lab credentials off screen.

## Interview practice

**Why are eight alerts grouped into one case?**

The fifth through tenth failed sign-ins raise six alerts. The login supplies context. The permission change and transfer each add another alert. All share the same account, computer, IP address and source with no gap over 15 minutes. This creates one review entry. It does not prove the account was compromised.

**How do you avoid counting the same event twice?**

The sender can attach a unique delivery key. PostgreSQL accepts one insert for that key. A matching retry returns the original event ID. Reusing the key with different event details returns a conflict. Six concurrent identical deliveries were tested.

**How does a case decision stay consistent?**

The server checks the group's revision, rebuilds membership and locks the original alert rows. One statement updates every member only when all versions match. The UI asks for a fresh review after a conflict. The current architecture assumes a single application writer.

**Which number should I quote?**

The simulated case groups eight alerts into one entry, a reduction of seven out of eight. The dashboard summary includes all loaded examples, so it shows a different percentage. Do not claim that analysts saved 87.5% of their working time.

**How would you improve the project further?**

Collect authorized, labeled data, compare the grouping strategy with analyst decisions, and measure review time. Add durable case membership for activity older than the 5,000-record snapshot.

**Can you show me a real event?**
Launch the live lab, sign in as Analyst and open Event logs. Use a private window to sign in as Viewer. Show the second row arriving live. Point out the direct IP and role, and explain why the password, headers and free-form usernames are excluded. Keep the terminal and temporary credentials out of screen recordings.

**Why use both HTTP and WebSockets?**
HTTP loads a consistent starting list and handles commands with response codes. The socket carries changes. On reconnect the client reloads the list and merges buffered changes by event ID.

**How do you prevent lost updates?**
The client submits the history length it saw. SQL appends a note only if that length still matches. A second update based on the old value receives 409. Demonstrate this with the same incident open in two tabs.

**Why can this detector produce false positives?**
A shared network address can represent many legitimate users. An unusual backup can look like an outlier. An analyst should review context before acting. Evaluate precision and recall on labeled held-out data before tuning.

**Where would this design bottleneck?**
The event writer serializes work in one process. The client loads up to 5,000 rows. At larger volumes, move aggregation and pagination into SQL, partition incoming work by source and use durable queues.

**What did you verify?**
Run npm test and npm run check:ui before your interview. Explain the difference between matching two reference scores and validating detection accuracy.

**How can I make the project my own?**
Compare the existing grouping rule with an alternative on labeled examples. Document where each one splits or merges the wrong activity. Explain the coding tools you used and which changes you designed, reviewed and tested yourself.
