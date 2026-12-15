import { io } from "socket.io-client";
export const portable = false;
export function connect() {
  return io({ transports: ["websocket"] });
}
export async function api(path, body, method) {
  const res = await fetch("/api/" + path, {
    method: method || (body ? "POST" : "GET"),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok)
    throw Error(
      {
        401: "Sign in again or check your password.",
        409: "Incident changed. Close and reopen for the latest notes.",
        429: "Too many requests. Try again in one minute.",
      }[res.status] || "Request failed (" + res.status + ")",
    );
  return res.json();
}
