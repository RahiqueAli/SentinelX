import { OAuth2Client } from "google-auth-library";
import express from "express";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { randomBytes, timingSafeEqual, createHash } from "node:crypto";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";
import { rateLimit } from "express-rate-limit";
import { openStore } from "./store.js";
import { sample } from "./detect.js";
import { valid } from "./validate.js";
import { correlate, validReview, replaySequence } from "./correlation.js";
import { notifications, report } from "./reports.js";
import { pathToFileURL } from "node:url";
const hash = (s) => createHash("sha256").update(s).digest();
const match = (a, b) =>
  typeof a === "string" && !!b && timingSafeEqual(hash(a), hash(b));
export async function createApp(env) {
  if (env.DEMO !== undefined && !["true", "false"].includes(env.DEMO))
    throw Error("DEMO must be true or false");
  const demo = env.DEMO !== "false";
  if (demo && env.DATABASE_URL)
    throw Error("Use DEMO=false with an external database");
  const googleClientId =
    !demo && env.GOOGLE_CLIENT_ID && env.GOOGLE_ANALYST_EMAIL
      ? env.GOOGLE_CLIENT_ID
      : null;
  const google = googleClientId && new OAuth2Client(googleClientId);
  const auditSignIns = !demo && env.AUDIT_SIGN_INS === "true";
  const cookieName = demo ? "sx_demo" : "sx_live";
  const host = env.HOST || "127.0.0.1";
  if (demo && host !== "127.0.0.1") throw Error("Demo requires loopback");
  const passwords = demo
    ? { analyst: "analyst-demo", viewer: "viewer-demo" }
    : { analyst: env.ANALYST_PASSWORD, viewer: env.VIEWER_PASSWORD };
  if (
    !demo &&
    (Object.values(passwords).some((x) => !x || x.length < 16) ||
      passwords.viewer === passwords.analyst ||
      !env.INGEST_KEY ||
      env.INGEST_KEY.length < 32 ||
      Object.values(passwords).includes(env.INGEST_KEY))
  )
    throw Error("Set distinct passwords (16+ characters) and INGEST_KEY (32+)");
  const store = await openStore(
    env.DATABASE_URL,
    env.DATA_DIR || (demo ? "cases-data" : "live-data"),
    demo,
  );
  const jobs = notifications(env, store.list);
  const app = express(),
    server = createServer(app);
  const originOK = (req) => {
    if (!req.headers.origin) return true;
    try {
      const { protocol, host } = new URL(req.headers.origin);
      return (
        ["http:", "https:"].includes(protocol) && host === req.headers.host
      );
    } catch {
      return false;
    }
  };
  const io = new Server(server, {
    allowRequest: (req, cb) => {
      try {
        cb(null, originOK(req));
      } catch {
        cb(null, false);
      }
    },
  });
  const key = randomBytes(48),
    sessions = new Map();
  function session(token) {
    try {
      const user = jwt.verify(token, key, { algorithms: ["HS256"] });
      if (sessions.has(user.jti)) return user;
    } catch {}
  }
  function revoke(id) {
    clearTimeout(sessions.get(id));
    sessions.delete(id);
    io.in(id).disconnectSockets(true);
  }
  io.engine.use(cookieParser());
  io.use((socket, next) => {
    const user = session(socket.request.cookies[cookieName]);
    if (!user) return next(Error("Unauthorized"));
    socket.join(user.jti);
    next();
  });
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.set({
      "Content-Security-Policy":
        "default-src 'self'; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; img-src 'self' data:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'" +
        (google
          ? "; script-src 'self' https://accounts.google.com/gsi/client; frame-src https://accounts.google.com/gsi/; connect-src 'self' https://accounts.google.com/gsi/"
          : ""),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    });
    if (req.method !== "GET" && (!originOK(req) || !req.is("application/json")))
      return res.sendStatus(403);
    next();
  });
  app.use(
    express.static("public"),
    cookieParser(),
    express.json({ limit: "8kb" }),
  );
  app.get("/healthz", async (req, res) => {
    await store.health();
    res.json({ ok: true });
  });
  app.get("/api/config", (req, res) => {
    const role = session(req.cookies[cookieName])?.role;
    const nonce = google && !role ? randomBytes(24).toString("hex") : null;
    if (nonce) res.cookie("sx_google", nonce, { ...cookie, maxAge: 900000 });
    res.json({
      ...(nonce ? { googleClientId, nonce } : {}),
      demo,
      casesEnabled: true,
      auditSignIns,
      role,
    });
  });
  const limited = (limit) => rateLimit({ windowMs: 60000, limit });
  const cookie = {
    httpOnly: true,
    sameSite: "strict",
    secure: env.SECURE_COOKIE === "true",
    path: "/",
  };
  app.post("/api/login", limited(15), async (req, res) => {
    const { role, password } = req.body || {};
    const known = typeof role === "string" && Object.hasOwn(passwords, role);
    const accepted = known && match(password, passwords[role]);
    return completeLogin(req, res, known ? role : "unknown", accepted);
  });
  app.post("/api/google", limited(15), async (req, res) => {
    if (!google) return res.sendStatus(403);
    const { credential } = req.body || {};
    const nonce = req.cookies.sx_google;
    if (typeof credential !== "string" || !nonce) return res.sendStatus(401);
    let accepted = false;
    try {
      const ticket = await google.verifyIdToken({
        idToken: credential,
        audience: googleClientId,
      });
      const info = ticket.getPayload();
      accepted =
        info?.email_verified === true &&
        match(info.nonce, nonce) &&
        match(
          info.email?.toLowerCase(),
          env.GOOGLE_ANALYST_EMAIL.trim().toLowerCase(),
        );
    } catch {
      /* Invalid credentials receive a generic failure. */
    }
    if (accepted) res.clearCookie("sx_google", cookie);
    return completeLogin(req, res, accepted ? "analyst" : "unknown", accepted);
  });
  async function completeLogin(req, res, role, accepted) {
    if (auditSignIns) {
      // Use only the verified role vocabulary and direct peer address.
      // Never forward the request body, headers or session credentials.
      await publish(
        {
          type: accepted ? "login" : "failure",
          actor: role,
          host: "sentinelx",
          ip: req.socket.remoteAddress,
        },
        "Sign-in",
      );
    }
    if (!accepted) return res.sendStatus(401);
    const old = session(req.cookies[cookieName]);
    if (old) revoke(old.jti);
    const jti = randomBytes(20).toString("hex");
    sessions.set(jti, setTimeout(() => revoke(jti), 3600000).unref());
    res
      .cookie(cookieName, jwt.sign({ role, jti }, key, { expiresIn: "1h" }), {
        ...cookie,
        maxAge: 3600000,
      })
      .json({ role });
  }
  async function publish(event, origin, delivery) {
    const row = await store.add(event, origin, delivery);
    if (row.duplicate || row.conflict) return row;
    io.emit("event", row);
    jobs.alert(row);
    return row;
  }
  app.post("/api/ingest", limited(120), async (req, res) => {
    if (demo || !match(req.get("authorization"), "Bearer " + env.INGEST_KEY))
      return res.sendStatus(403);
    if (!valid(req.body)) return res.sendStatus(400);
    const key = req.get("Idempotency-Key");
    if (key !== undefined && !/^[a-zA-Z0-9._:-]{1,96}$/.test(key))
      return res.sendStatus(400);
    const { type, ip, actor, host, kb, seconds } = req.body;
    const normalized =
      type === "transfer"
        ? [type, ip, actor, host, kb, seconds]
        : [type, ip, actor, host];
    const delivery = key
      ? {
          key: hash(key).toString("hex"),
          payload: hash(JSON.stringify(normalized)).toString("hex"),
        }
      : undefined;
    const result = await publish(req.body, "API", delivery);
    if (result.conflict) return res.sendStatus(409);
    res
      .status(result.duplicate ? 200 : 201)
      .json({ id: result.id, duplicate: !!result.duplicate });
  });
  app.use("/api", (req, res, next) => {
    req.user = session(req.cookies[cookieName]);
    if (!req.user) return res.sendStatus(401);
    if (
      req.method !== "GET" &&
      req.path !== "/logout" &&
      req.user.role !== "analyst"
    )
      return res.sendStatus(403);
    next();
  });
  app.post("/api/logout", (req, res) => {
    revoke(req.user.jti);
    res.clearCookie(cookieName, cookie).json({ ok: true });
  });
  app.get("/api/events", async (req, res) => res.json(await store.list()));
  app.get("/api/library", async (req, res) => res.json(await store.library()));
  const validId = (id) => Number.isInteger(id) && id > 0 && id <= 2147483647;
  app.post("/api/library", limited(30), async (req, res) => {
    const { name, event = null, criteria = null } = req.body || {};
    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.length > (criteria ? 70 : 240) ||
      name.includes("\0")
    )
      return res.sendStatus(400);
    let clean = null;
    if (criteria !== null) {
      const { page, q, severity, status, hours } = criteria;
      if (
        event !== null ||
        ![1, 2].includes(page) ||
        typeof q !== "string" ||
        q.length > 512 ||
        q.includes("\0") ||
        !["", "Low", "Medium", "High", "Critical"].includes(severity) ||
        !(
          page === 1
            ? [""]
            : ["", "Active", "Open", "Investigating", "Resolved"]
        ).includes(status) ||
        ![1, 6, 12, 24, 72].includes(hours)
      )
        return res.sendStatus(400);
      clean = { page, q, severity, status, hours };
    } else if (!validId(event)) return res.sendStatus(400);
    const [row] = await store.saveEntry(name.trim(), clean, event);
    if (!row) return res.sendStatus(404);
    io.emit("library");
    res.status(201).json(row);
  });
  app.delete("/api/library/:id", limited(30), async (req, res) => {
    const id = Number(req.params.id);
    if (!validId(id)) return res.sendStatus(400);
    const [row] = await store.removeEntry(id);
    if (!row) return res.sendStatus(404);
    io.emit("library");
    res.json(row);
  });
  app.get("/api/cases", limited(60), async (req, res) => {
    res.json(
      correlate(await store.list()).map(({ items, alerts, ...meta }) => ({
        ...meta,
        events: items.length,
        alerts: alerts.map((e) => e.id),
      })),
    );
  });
  app.post("/api/scenario", limited(10), async (req, res) => {
    if (!demo) return res.sendStatus(403);
    const tag = randomBytes(4).toString("hex");
    const batch = await store.scenario(
      replaySequence(
        "audit-" + tag,
        "2001:db8::" + tag.slice(0, 4) + ":" + tag.slice(4),
      ),
    );
    io.emit("batch", batch);
    res.json(batch);
  });
  app.patch("/api/cases/:id", limited(30), async (req, res) => {
    if (!/^[1-9]\d{0,9}$/.test(req.params.id) || !validReview(req.body))
      return res.sendStatus(400);
    if (!demo && req.body.outcome === "Confirmed simulation")
      return res.sendStatus(400);
    const batch = await store.review(
      Number(req.params.id),
      req.body,
      req.user.role,
    );
    if (!batch) return res.sendStatus(409);
    io.emit("batch", batch);
    res.json(batch);
  });
  app.get("/api/report", limited(10), async (req, res) =>
    report(await store.list(), res.attachment("SentinelX.pdf")),
  );
  app.post("/api/demo", limited(20), async (req, res) => {
    if (!demo) return res.sendStatus(403);
    let event;
    for (let i = 0; i < 5; i++)
      event = await publish(
        {
          ...sample(1),
          type: "failure",
          ip: "192.0.2.240",
          actor: "case-demo",
          host: "vpn-02",
        },
        "Demo",
      );
    res.json(event);
  });
  app.patch("/api/incidents/:id", async (req, res) => {
    const { status, note, version } = req.body || {};
    if (
      !/^[1-9]\d{0,8}$/.test(req.params.id) ||
      !["Open", "Investigating", "Resolved"].includes(status) ||
      typeof note !== "string" ||
      note.length > 500 ||
      !note.trim() ||
      !Number.isInteger(version) ||
      version < 0 ||
      version > 1e6
    )
      return res.sendStatus(400);
    const event = await store.update(
      req.params.id,
      status,
      note.trim(),
      req.user.role,
      version,
    );
    if (!event) return res.sendStatus(409);
    io.emit("event", event);
    res.json(event);
  });
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (!err.status) console.error("Request failed", err.code || "internal");
    res.sendStatus(err.status || 500);
  });
  const timer =
    demo && env.SIMULATE !== "false"
      ? setInterval(() => {
          if (io.engine.clientsCount)
            publish(sample(), "Demo").catch(console.error);
        }, 8000)
      : null;
  return {
    server,
    host,
    close: async () => {
      clearInterval(timer);
      jobs.stop();
      for (const timer of sessions.values()) clearTimeout(timer);
      sessions.clear();
      await io.close();
      await store.close();
    },
  };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const service = await createApp(process.env),
    port = Number(
      process.env.PORT || (process.env.DEMO === "false" ? 4310 : 4320),
    );
  service.server.listen(port, service.host, () =>
    console.log("SentinelX ready at http://" + service.host + ":" + port),
  );
  for (const sig of ["SIGINT", "SIGTERM"])
    process.once(sig, async () => {
      await service.close();
      process.exit();
    });
}
