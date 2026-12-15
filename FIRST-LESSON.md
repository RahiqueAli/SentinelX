# Your first SentinelX investigation

Start the demo with **Start SentinelX.cmd**. Open [Learn](http://127.0.0.1:4320/#learn), choose **Analyst** and click **Open demo** if prompted. You can finish this lesson without any real accounts or security data.

## 1. Think about your college portal

Imagine you forget your password and submit it five times. You see five error messages. Someone responsible for the portal sees five records containing the time, account and network address. Each attempt is an **event**. The collection of records is a **log**.

The person checking those records is a **security analyst**. A SIEM (Security Information and Event Management system) gathers those records and helps the analyst decide which ones need attention. SentinelX is a small version you can run locally.

## 2. Find the evidence

Click **Run practice case** once. Open the evidence timeline. Read the records from the top down.

| What you see | What it means |
| --- | --- |
| case-demo | The simulated account name |
| vpn-02 | The label of the example computer or service |
| 192.0.2.240 | The example network address recorded for the requests |
| Five failures | The fifth attempt met the rule for a high alert |
| Open | An analyst still needs to review this case |

Each run adds five simulated events. If you run it twice within five minutes, you may see ten failures. The current rule creates another case for every qualifying attempt. Open Cases and search for case-demo to see the related alerts grouped together.

**Did anyone get in?** You cannot tell from failed attempts. Close the case, choose **Event logs**, then search for `case-demo`. Look for a successful login and compare the time, account and address. Even if there was a success, you still have to establish who used the account. Several students can share one campus network address.

## 3. Make a decision

Reopen the case in **Learn**, change its status to **Investigating**, write a note and select **Save update**. A good first note would be “Five failed sign-ins came from the same address. I will check whether the account owner was trying to sign in.”

In this exercise, you know you generated the events. Reopen the case and resolve it with “Verified that I generated these records in the practice exercise.” Closing a case saves your review. It does not lock an account or change network settings.

Open it again and choose **Download case JSON**. JSON is a structured text format. Find the selected record, the saved notes and the timeline. The timeline only covers the preceding five minutes up to the selected event, using the latest 5,000 loaded records. Review later events separately. Keep files containing real account details, addresses or notes private.

## 4. Change one thing

In **Rule preview**, use the slider to compare three thresholds on the same five example failures.

| Threshold | High alerts | Why |
| --- | ---: | --- |
| 4 | 2 | Attempts four and five qualify |
| 5 | 1 | Only the fifth qualifies |
| 6 | 0 | Five attempts are below six |

The slider changes the example only. Lowering a threshold can create more work for analysts. Raising it can leave a worrying pattern unflagged. A harmless event that raises a warning is a **false positive**. Try explaining this trade-off before taking the four-question quiz.

## 5. Connect it to the code

| File | Question to answer in an interview |
| --- | --- |
| server.js | How do incoming events reach the server? Which role can save notes? |
| store.js | How does PostgreSQL count recent failures from one address and source? How are simultaneous edits handled? |
| rules.js and detect.js | Where is the threshold defined? Why is the fifth failure marked high? |
| src/app.jsx | How does the dashboard update without refreshing? |
| src/evidence.js | Which records appear in the timeline? What gets exported? |
| ml/train.py | What examples did the model learn from? |

**The login alert uses a counting rule.** Machine learning handles a different question. A model called Isolation Forest compares how much data went out and how long the transfer took with examples generated for training. An unusually large backup may deserve a check even when it was planned. The model cannot tell whether somebody stole data.

## 6. Rehearse your interview explanation

“SentinelX collects application events and shows them in a live dashboard. I can show you what happens when five sign-ins fail from one address in five minutes. The server creates a case and the analyst can review the timeline and save notes. The demo uses generated data. A separate live lab records the app’s own sign-ins.”

Then explain a limitation in your own words. Try the example of two students sharing an IP address. Be ready to show the relevant code, discuss how you used coding assistance and identify what you changed or validated yourself.

