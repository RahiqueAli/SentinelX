import { isIP } from "node:net";
import { types } from "./detect.js";
export function valid(e) {
  return (
    e &&
    typeof e.type === "string" &&
    Object.hasOwn(types, e.type) &&
    typeof e.ip === "string" &&
    isIP(e.ip) &&
    [e.host, e.actor].every(
      (v) => typeof v === "string" && /^[a-zA-Z0-9@._-]{1,64}$/.test(v),
    ) &&
    (e.type !== "transfer" ||
      [e.kb, e.seconds].every((n) => Number.isFinite(n) && n > 0 && n <= 1e10))
  );
}
