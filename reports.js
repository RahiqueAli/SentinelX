import PDFDocument from "pdfkit";
import nodemailer from "nodemailer";
import fs from "node:fs";
import { pipeline } from "node:stream/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { correlate } from "./correlation.js";
export function report(events, out) {
  const doc = new PDFDocument({ margin: 44 });
  const completion = pipeline(doc, out);
  doc.fillColor("#193970").fontSize(23).text("SentinelX   /   Security report");
  doc
    .moveDown()
    .fontSize(11)
    .text(
      new Date().toUTCString() +
        "   |   Latest " +
        events.length +
        " events   |   " +
        events.filter((x) => x.origin === "Demo").length +
        " synthetic",
    );
  const incidents = events.filter((e) => e.status);
  const cases = correlate(events);
  doc
    .moveDown()
    .fontSize(11)
    .text(
      incidents.length +
        " alerts grouped into " +
        cases.length +
        " cases. " +
        cases.filter((c) => c.ordered).length +
        " four-stage sequences.",
    );
  doc
    .moveDown()
    .text(
      ["Critical", "High", "Medium", "Low"]
        .map((s) => s + "   " + events.filter((e) => e.severity === s).length)
        .join("      "),
    );
  doc
    .moveDown()
    .fontSize(15)
    .text("Incident register  /  " + incidents.length);
  for (const e of incidents) {
    if (doc.y > 644) doc.addPage();
    doc
      .moveDown()
      .fontSize(11)
      .fillColor("#193970")
      .text(
        "#" +
          e.id +
          "    " +
          e.title +
          "    /    " +
          e.severity +
          "    /    " +
          e.status,
      );
    doc
      .fontSize(9)
      .fillColor("#344054")
      .text(
        new Date(+e.ts).toISOString() +
          "    " +
          e.ip +
          "    " +
          e.host +
          "    " +
          e.origin,
      )
      .text(e.reason);
  }
  doc.end();
  return completion;
}
export async function saveReport(list, folder = "reports") {
  const events = await list();
  await fs.promises.mkdir(folder, { recursive: true });
  const path = join(
    folder,
    "security-" + Date.now() + "-" + randomUUID() + ".pdf",
  );
  const temp = path + ".part";
  try {
    await report(
      events,
      fs.createWriteStream(temp, { flags: "wx", mode: 0o600 }),
    );
    await fs.promises.rename(temp, path);
    return path;
  } catch (error) {
    await fs.promises.rm(temp, { force: true });
    throw error;
  }
}
export function notifications(env, list) {
  const mail =
    env.SMTP_URL && env.ALERT_TO && env.ALERT_FROM
      ? nodemailer.createTransport(env.SMTP_URL)
      : null;
  const send = (subject, text) =>
    mail
      ?.sendMail({ from: env.ALERT_FROM, to: env.ALERT_TO, subject, text })
      .catch(() => console.error("SMTP delivery failed"));
  const timer =
    env.REPORT_HOURS &&
    Number(env.REPORT_HOURS) >= 1 &&
    Number(env.REPORT_HOURS) <= 500
      ? setInterval(
          async () => {
            try {
              await saveReport(list);
            } catch {
              console.error("Report generation failed");
            }
          },
          Number(env.REPORT_HOURS) * 3600000,
        )
      : null;
  return {
    stop: () => clearInterval(timer),
    alert: (e) => {
      if (e.origin === "API" && e.severity === "Critical")
        send(
          "SentinelX critical event #" + e.id,
          e.title + " on " + e.host + " at " + new Date(+e.ts).toUTCString(),
        );
    },
  };
}
