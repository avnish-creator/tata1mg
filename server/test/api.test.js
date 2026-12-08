/**
 * End-to-end API tests: node --test server/test
 * Starts the real app on a random port with an in-memory database.
 */
import assert from "node:assert/strict";
import http from "node:http";
import { after, before, describe, test } from "node:test";
import { createApp } from "../src/app.js";

let server, base;

before(async () => {
  const handler = createApp({ dbPath: ":memory:", staticDir: "/nonexistent", secureCookies: false, setupToken: "", trustProxy: false, isProd: false });
  server = http.createServer(handler);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

/** A tiny client that keeps its own session cookie. */
function client() {
  let cookie = "";
  return async function call(method, path, body) {
    const res = await fetch(base + path, {
      method,
      headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(method !== "GET" ? { "X-Hub-Request": "1" } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    return { status: res.status, body: await res.json() };
  };
}

const SA = "avnish.ojha@1mg.com";
const owner = client();
const anon = client();

describe("first-run setup", () => {
  test("status says setup is needed", async () => {
    const r = await anon("GET", "/api/setup/status");
    assert.equal(r.body.setupComplete, false);
    assert.equal(r.body.superAdminEmail, SA);
  });
  test("sign-in is refused before setup", async () => {
    const r = await anon("POST", "/api/auth/login", { email: SA, password: "anything1" });
    assert.equal(r.status, 409);
  });
  test("weak password is refused", async () => {
    const r = await owner("POST", "/api/setup", { password: "short" });
    assert.equal(r.status, 400);
  });
  test("Super Admin sets own password and a team password", async () => {
    const r = await owner("POST", "/api/setup", { password: "Owner#2026x", teamPassword: "TeamHub2026", autoJoin: { enabled: true, domain: "1mg.com", roleId: "viewer" } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.session.role.id, "super_admin");
    assert.equal(r.body.session.toolIds.length, 4);
  });
  test("setup cannot run twice", async () => {
    const r = await anon("POST", "/api/setup", { password: "Another123" });
    assert.equal(r.status, 409);
  });
});

describe("auth", () => {
  test("CSRF header is required on writes", async () => {
    const res = await fetch(base + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: SA, password: "x" }) });
    assert.equal(res.status, 403);
  });
  test("wrong password is refused", async () => {
    const r = await anon("POST", "/api/auth/login", { email: SA, password: "WrongPass1" });
    assert.equal(r.status, 401);
  });
  test("auto-join: a new @1mg.com email signs in with the team password as Viewer", async () => {
    const priya = client();
    const r = await priya("POST", "/api/auth/login", { email: "priya.sharma@1mg.com", password: "TeamHub2026" });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.session.user.name, "Priya Sharma");
    assert.equal(r.body.session.role.id, "viewer");
    assert.deepEqual(r.body.session.toolIds, ["quicksight", "askwisdom"]);
  });
  test("auto-join refuses other domains", async () => {
    const r = await client()("POST", "/api/auth/login", { email: "someone@gmail.com", password: "TeamHub2026" });
    assert.equal(r.status, 401);
  });
  test("viewer cannot list users", async () => {
    const priya = client();
    await priya("POST", "/api/auth/login", { email: "priya.sharma@1mg.com", password: "TeamHub2026" });
    assert.equal((await priya("GET", "/api/users")).status, 403);
    assert.equal((await priya("POST", "/api/roles", { name: "Hack" })).status, 403);
  });
  test("changing own password moves a user off the team password", async () => {
    const priya = client();
    await priya("POST", "/api/auth/login", { email: "priya.sharma@1mg.com", password: "TeamHub2026" });
    assert.equal((await priya("POST", "/api/auth/password", { currentPassword: "TeamHub2026", newPassword: "PriyaOwn123" })).status, 200);
    assert.equal((await client()("POST", "/api/auth/login", { email: "priya.sharma@1mg.com", password: "TeamHub2026" })).status, 401);
    assert.equal((await client()("POST", "/api/auth/login", { email: "priya.sharma@1mg.com", password: "PriyaOwn123" })).status, 200);
  });
});

describe("user management", () => {
  let rahulId;
  const rahul = client();
  test("Super Admin adds an Admin with a personal password", async () => {
    const r = await owner("POST", "/api/users", { name: "Rahul Mehta", email: "rahul@1mg.com", roleId: "admin", passwordMode: "custom", password: "RahulTemp1", mustChangePassword: true });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    rahulId = r.body.user.id;
    const s = await rahul("POST", "/api/auth/login", { email: "rahul@1mg.com", password: "RahulTemp1" });
    assert.equal(s.body.session.user.mustChangePassword, true);
  });
  test("nobody can be given the Super Admin role", async () => {
    const r = await owner("POST", "/api/users", { name: "X", email: "x@1mg.com", roleId: "super_admin", password: "Xpassword1" });
    assert.equal(r.status, 400);
  });
  test("Admin cannot touch the Super Admin", async () => {
    const users = (await rahul("GET", "/api/users")).body.users;
    const sa = users.find((u) => u.isSuperAdmin);
    assert.equal((await rahul("PATCH", `/api/users/${sa.id}`, { roleId: "viewer" })).status, 403);
    assert.equal((await rahul("PATCH", `/api/users/${sa.id}`, { active: false })).status, 403);
    assert.equal((await rahul("DELETE", `/api/users/${sa.id}`)).status, 403);
    assert.equal((await rahul("POST", `/api/users/${sa.id}/password`, { mode: "custom", password: "Hijack1234" })).status, 403);
  });
  test("Admin cannot delete or deactivate self", async () => {
    assert.equal((await rahul("DELETE", `/api/users/${rahulId}`)).status, 403);
    assert.equal((await rahul("PATCH", `/api/users/${rahulId}`, { active: false })).status, 403);
  });
  test("Admin cannot manage roles or team settings", async () => {
    assert.equal((await rahul("POST", "/api/roles", { name: "Nope" })).status, 403);
    assert.equal((await rahul("GET", "/api/team-settings")).status, 200, "Admins can read team settings");
    assert.equal((await rahul("PUT", "/api/team-settings", { teamPassword: "Takeover99" })).status, 403);
  });
  test("Admin adds a Builder on the team password, then deactivates them", async () => {
    const r = await rahul("POST", "/api/users", { name: "Neha Gupta", email: "neha@1mg.com", roleId: "builder", passwordMode: "team", mustChangePassword: false });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const neha = client();
    assert.equal((await neha("POST", "/api/auth/login", { email: "neha@1mg.com", password: "TeamHub2026" })).status, 200);
    assert.equal((await rahul("PATCH", `/api/users/${r.body.user.id}`, { active: false })).status, 200);
    assert.equal((await neha("GET", "/api/auth/session")).body.session, null, "deactivation ends sessions");
    assert.equal((await client()("POST", "/api/auth/login", { email: "neha@1mg.com", password: "TeamHub2026" })).status, 403);
  });
});

describe("role management", () => {
  let roleId;
  test("Super Admin creates a custom role", async () => {
    const r = await owner("POST", "/api/roles", { name: "Category Analyst", description: "SQL for category teams", color: "mauve", tools: ["metabase", "nope"] });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    roleId = r.body.role.id;
    assert.deepEqual(r.body.role.tools, ["metabase"]);
  });
  test("duplicate names are refused", async () => {
    assert.equal((await owner("POST", "/api/roles", { name: "category analyst" })).status, 409);
  });
  test("system roles keep their name and tools", async () => {
    const r = await owner("PATCH", "/api/roles/admin", { name: "Boss", tools: [], description: "Changed" });
    assert.equal(r.body.role.name, "Admin");
    assert.equal(r.body.role.allTools, true);
    assert.equal(r.body.role.description, "Changed");
    assert.equal((await owner("DELETE", "/api/roles/admin")).status, 403);
  });
  test("deleting a role with users needs a reassignment", async () => {
    assert.equal((await owner("DELETE", "/api/roles/viewer")).status, 400);
    assert.equal((await owner("DELETE", `/api/roles/viewer?reassignTo=${roleId}`)).status, 200);
    const roles = (await owner("GET", "/api/roles")).body.roles;
    assert.equal(roles.find((r) => r.id === roleId).userCount, 1);
    const team = (await owner("GET", "/api/team-settings")).body.team;
    assert.equal(team.autoJoin.roleId, roleId, "auto-join follows the reassignment");
  });
});

describe("team password", () => {
  test("changing it signs team-password users out and the new one works", async () => {
    const r = await owner("PUT", "/api/team-settings", { teamPassword: "NewTeam2027", autoJoin: { enabled: true } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal((await client()("POST", "/api/auth/login", { email: "new.joiner@1mg.com", password: "NewTeam2027" })).status, 200);
    assert.equal((await client()("POST", "/api/auth/login", { email: "other.joiner@1mg.com", password: "TeamHub2026" })).status, 401);
  });
  test("it cannot be removed while people use it", async () => {
    assert.equal((await owner("PUT", "/api/team-settings", { removeTeamPassword: true, autoJoin: { enabled: false } })).status, 400);
  });
});

describe("rate limiting", () => {
  test("ten failures lock the email for 15 minutes", async () => {
    const c = client();
    for (let i = 0; i < 10; i++) await c("POST", "/api/auth/login", { email: "rahul@1mg.com", password: `Wrong${i}xx1` });
    assert.equal((await c("POST", "/api/auth/login", { email: "rahul@1mg.com", password: "RahulTemp1" })).status, 429);
  });
});
