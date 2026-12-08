/**
 * The HTTP application: API routes under /api, and the built frontend for
 * everything else. createApp() returns a request handler, so tests can run it
 * on any port.
 */
import fs from "node:fs";
import path from "node:path";
import { HubError, normEmail } from "../../shared/policy.js";
import { openDatabase } from "./db.js";
import { createHubService } from "./hubService.js";
import { createRateLimiter, createRouter, parseCookies, readJson, securityHeaders, sendJson, sessionCookie } from "./http.js";

const COOKIE = "hub_session";
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".woff2": "font/woff2", ".woff": "font/woff", ".json": "application/json" };

export function createApp(config) {
  const db = openDatabase(config.dbPath);
  const hub = createHubService(db, { setupToken: config.setupToken });
  const limiter = createRateLimiter();
  const router = createRouter();

  const setSession = (res, { token, expiresAt }) =>
    res.setHeader("Set-Cookie", sessionCookie(COOKIE, token, { maxAgeSeconds: Math.floor((expiresAt - Date.now()) / 1000), secure: config.secureCookies }));
  const clearSession = (res) => res.setHeader("Set-Cookie", sessionCookie(COOKIE, "", { maxAgeSeconds: 0, secure: config.secureCookies }));
  const clientIp = (req) => (config.trustProxy && String(req.headers["x-forwarded-for"] || "").split(",")[0].trim()) || req.socket.remoteAddress || "unknown";

  /* ---------- routes ---------- */
  router.get("/api/health", () => ({ ok: true }));

  router.get("/api/setup/status", () => hub.status());
  router.post("/api/setup", async ({ body, res }) => {
    const out = await hub.runSetup(body);
    setSession(res, out);
    return { session: out.session };
  });

  router.post("/api/auth/login", async ({ body, req, res }) => {
    const key = `${clientIp(req)}|${normEmail(body.email)}`;
    limiter.check(key);
    try {
      const out = await hub.login(body.email, body.password);
      limiter.reset(key);
      setSession(res, out);
      return { session: out.session };
    } catch (e) {
      if (e.status === 401) limiter.fail(key);
      throw e;
    }
  });
  router.post("/api/auth/logout", ({ token, res }) => { hub.logout(token); clearSession(res); return { ok: true }; });
  router.get("/api/auth/session", ({ actor }) => ({ session: hub.session(actor) }));
  router.post("/api/auth/password", async ({ actor, body }) => { await hub.changeOwnPassword(actor, body.currentPassword, body.newPassword); return { ok: true }; });

  router.get("/api/roles", ({ actor }) => ({ roles: hub.listRoles(actor) }));
  router.post("/api/roles", ({ actor, body }) => ({ role: hub.createRole(actor, body) }));
  router.patch("/api/roles/:id", ({ actor, body, params }) => ({ role: hub.updateRole(actor, params.id, body) }));
  router.delete("/api/roles/:id", ({ actor, params, url }) => { hub.deleteRole(actor, params.id, url.searchParams.get("reassignTo") || undefined); return { ok: true }; });

  router.get("/api/admin-contacts", ({ actor }) => ({ admins: hub.listAdminContacts(actor) }));

  router.get("/api/users", ({ actor }) => ({ users: hub.listUsers(actor) }));
  router.post("/api/users", async ({ actor, body }) => ({ user: await hub.createUser(actor, body) }));
  router.patch("/api/users/:id", ({ actor, body, params }) => ({ user: hub.updateUser(actor, params.id, body) }));
  router.post("/api/users/:id/password", async ({ actor, body, params }) => { await hub.resetPassword(actor, params.id, body); return { ok: true }; });
  router.delete("/api/users/:id", ({ actor, params }) => { hub.deleteUser(actor, params.id); return { ok: true }; });

  router.get("/api/team-settings", ({ actor }) => ({ team: hub.getTeamSettings(actor) }));
  router.put("/api/team-settings", async ({ actor, body }) => ({ team: await hub.updateTeamSettings(actor, body) }));

  /* ---------- static frontend ---------- */
  const staticRoot = path.resolve(config.staticDir);
  function serveStatic(req, res, pathname) {
    if (req.method !== "GET" && req.method !== "HEAD") return sendJson(res, 405, { error: "Method not allowed." });
    let file = path.resolve(staticRoot, "." + decodeURIComponent(pathname));
    if (!file.startsWith(staticRoot)) return sendJson(res, 403, { error: "Forbidden." });
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(staticRoot, "index.html"); // SPA fallback
    if (!fs.existsSync(file)) {
      res.writeHead(503, { "Content-Type": "text/plain" });
      return res.end("Frontend not built. Run: npm run build");
    }
    const ext = path.extname(file);
    const immutable = file.includes(`${path.sep}assets${path.sep}`);
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream", "Cache-Control": immutable ? "public, max-age=31536000, immutable" : "no-cache" });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(file).pipe(res);
  }

  /* ---------- request handler ---------- */
  return async function handle(req, res) {
    securityHeaders(res, config);
    const url = new URL(req.url, "http://localhost");
    if (!url.pathname.startsWith("/api/")) return serveStatic(req, res, url.pathname);
    try {
      const found = router.match(req.method, url.pathname);
      if (!found) throw new HubError("Not found.", 404);
      if (found.methodNotAllowed) throw new HubError("Method not allowed.", 405);
      // CSRF defence: browsers can't send this custom header cross-site without a CORS preflight, which we never allow.
      if (req.method !== "GET" && req.headers["x-hub-request"] !== "1") throw new HubError("Missing request header.", 403);
      const token = parseCookies(req.headers.cookie)[COOKIE];
      const actor = hub.resolveActor(token);
      const body = await readJson(req);
      const out = await found.handler({ req, res, url, params: found.params, body, token, actor });
      sendJson(res, 200, out);
    } catch (e) {
      const status = e instanceof HubError ? e.status : 500;
      if (status === 500) console.error(e);
      sendJson(res, status, { error: status === 500 ? "Something went wrong. Try again." : e.message });
    }
  };
}
