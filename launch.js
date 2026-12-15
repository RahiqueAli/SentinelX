import { execFile } from "node:child_process";
import { labConfig } from "./lab.js";
const lab = process.argv.includes("--lab");
const port = lab ? 4311 : 4320;
const url = "http://127.0.0.1:" + port;
const running = await fetch(url + "/api/config", {
  signal: AbortSignal.timeout(2000),
})
  .then((r) => r.json())
  .catch(() => null);
if (running && (lab || !running.demo || !running.casesEnabled))
  throw Error(
    "Port " +
      port +
      " is already in use. Check the original terminal or stop the other instance first.",
  );
if (!running) {
  const { createApp } = await import("./server.js");
  const config = lab ? labConfig() : { DEMO: "true", DATA_DIR: "cases-data" };
  const app = await createApp(config);
  await new Promise((resolve, reject) =>
    app.server.once("error", reject).listen(port, app.host, resolve),
  );
  if (lab) {
    console.log(
      "Live lab | Temporary credentials. Keep this terminal private.",
    );
    console.log("Analyst password:", config.ANALYST_PASSWORD);
    console.log("Viewer password:", config.VIEWER_PASSWORD);
    console.log("The in-memory event log is cleared when the lab stops.");
  }
  process.once("SIGINT", async () => {
    await app.close();
    process.exit();
  });
}
console.log("Open " + url + " in your browser.");
if (process.platform === "win32" && !process.argv.includes("--no-open"))
  execFile("rundll32.exe", ["url.dll,FileProtocolHandler", url]);
