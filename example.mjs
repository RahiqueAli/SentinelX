const response = await fetch("http://127.0.0.1:4310/api/ingest", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Authorization: "Bearer " + process.env.INGEST_KEY,
  },
  body: JSON.stringify({
    type: "transfer",
    actor: "lab-user",
    host: "lab-01",
    ip: "192.0.2.10",
    kb: 50000,
    seconds: 9000,
  }),
});
console.log(response.status, await response.text());
if (!response.ok) process.exitCode = 1;
