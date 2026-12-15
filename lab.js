import { randomBytes } from "node:crypto";

// The live lab must never inherit a local database URL or SMTP settings.
export function labConfig() {
  return {
    DEMO: "false",
    HOST: "127.0.0.1",
    AUDIT_SIGN_INS: "true",
    DATA_DIR: "memory://",
    ANALYST_PASSWORD: randomBytes(18).toString("base64url"),
    VIEWER_PASSWORD: randomBytes(18).toString("base64url"),
    INGEST_KEY: randomBytes(32).toString("hex"),
  };
}
