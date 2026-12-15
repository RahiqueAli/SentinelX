import model from "./ml/model.json" with { type: "json" };
import { loginSeverity } from "./rules.js";
export function score(kb, seconds) {
  const features = [kb, seconds].map(Math.fround);
  let path = 0;
  for (let node of model.trees) {
    while (Array.isArray(node))
      node = node[features[node[0]] <= node[1] ? 2 : 3];
    path += node;
  }
  return 2 ** (-path / model.trees.length / model.scale);
}
export const types = {
  login: "Successful login",
  failure: "Failed login",
  blocked: "Connection blocked",
  privilege: "Privilege change",
  transfer: "Outbound transfer",
  malware: "Malware detected",
  dns: "DNS query",
};
export function classify(e, failures) {
  let title = types[e.type],
    severity = "Low",
    risk = null,
    reason = "Routine telemetry";
  if (e.type === "failure") {
    severity = loginSeverity(failures);
    reason = failures + " failed sign-ins from this IP in five minutes";
    if (severity === "High") {
      title = "Repeated login failures";
    }
  }
  if (e.type === "blocked") {
    severity = "Medium";
    reason = "Network policy denied the connection";
  }
  if (e.type === "privilege") {
    severity = "High";
    reason = "Review the change against approved access requests";
  }
  if (e.type === "malware") {
    severity = "Critical";
    reason = "Endpoint sensor reported a malware detection";
  }
  if (e.type === "transfer") {
    risk = score(e.kb, e.seconds);
    reason =
      e.kb +
      " KB in " +
      e.seconds +
      " seconds. Isolation Forest score " +
      risk.toFixed(3) +
      " (threshold " +
      model.threshold.toFixed(3) +
      ")";
    if (risk >= model.threshold) {
      title = "Unusual data transfer";
      severity = "High";
    }
  }
  return { title, severity, reason };
}
export function sample(i = Math.floor(Math.random() * 10000)) {
  const type =
    i % 181 === 0
      ? "malware"
      : i % 79 === 0
        ? "privilege"
        : i % 53 === 0
          ? "transfer"
          : [
              "login",
              "dns",
              "login",
              "blocked",
              "failure",
              "dns",
              "login",
              "transfer",
            ][i % 8];
  return {
    type,
    host: ["auth-01", "web-03", "vpn-02", "db-01", "edge-02"][i % 5],
    actor: ["alex", "priya", "svc-api", "sam", "devops", "maya", "lee"][i % 7],
    ip: ["192.0.2.", "198.51.100.", "203.0.113."][i % 3] + (1 + (i % 11)),
    kb: i % 53 ? 360 : 50000,
    seconds: i % 53 ? 57 : 9000,
  };
}
