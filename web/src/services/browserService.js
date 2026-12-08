/**
 * Hub service that runs entirely in the browser (the single-file build).
 *
 * Storage:
 *  - "shared": hosted as a claude.ai artifact, data lives in the artifact's
 *    shared database, so the whole team sees one user list.
 *  - "local":  opened as a plain file, data lives in this browser's localStorage.
 *
 * Sign-in state is always per browser. Rules mirror server/src/hubService.js.
 * This build cannot keep secrets from a determined user (code and stored
 * hashes are visible in the browser): use the Node backend for real security.
 */
import { DEFAULT_AUTO_JOIN_DOMAIN, DEFAULT_ROLES, SESSION_TTL_HOURS, SUPER_ADMIN_EMAIL, SUPER_ADMIN_NAME } from "../../../shared/catalog.js";
import {
  HubError, assertAssignableRole, assertCanChangeUser, cleanRoleInput, emailDomain, isSuperAdminEmail,
  nameFromEmail, normEmail, toolIdsForRole, validateDomain, validateEmail, validatePassword,
} from "../../../shared/policy.js";
import { createClaudeDbStore, createLocalStore, waitForClaude } from "./stores.js";

const SESSION_KEY = "tata1mg.hub.session.v2";
const now = () => new Date().toISOString();
const randomHex = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, "0")).join("");
const newId = (prefix) => `${prefix}_${randomHex(8)}`;
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/* ---------- PBKDF2 password hashing (Web Crypto) ---------- */
const PBKDF2_ITERATIONS = 210000;
async function pbkdf2(password, salt, iterations) {
  if (!crypto.subtle) throw new HubError("This browser can't hash passwords here. Open the page over https.");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(String(password)), "PBKDF2", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
}
async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${PBKDF2_ITERATIONS}$${b64(salt)}$${b64(await pbkdf2(password, salt, PBKDF2_ITERATIONS))}`;
}
async function verifyPassword(password, stored) {
  if (!stored) return false;
  const [kind, iter, salt, hash] = String(stored).split("$");
  if (kind !== "pbkdf2") return false;
  const actual = new Uint8Array(await pbkdf2(password, unb64(salt), Number(iter)));
  const expected = unb64(hash);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
  return diff === 0;
}

/* ---------- per-browser session ---------- */
const session = {
  read() { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch { return null; } },
  write(userId) { try { localStorage.setItem(SESSION_KEY, JSON.stringify({ userId, expiresAt: Date.now() + SESSION_TTL_HOURS * 3600_000 })); } catch { /* storage blocked */ } },
  clear() { try { localStorage.removeItem(SESSION_KEY); } catch { /* storage blocked */ } },
};

const publicUser = (u) => ({
  id: u.id, name: u.name, email: u.email, roleId: u.roleId, active: !!u.active,
  mustChangePassword: !!u.mustChangePassword, usesTeamPassword: !!u.usesTeamPassword, autoJoined: !!u.autoJoined,
  isSuperAdmin: isSuperAdminEmail(u.email), createdAt: u.createdAt, lastLoginAt: u.lastLoginAt || null,
});

let store = null;
let viewer = null; // claude.ai "user" capability (shared mode only)
let mode = "local";

/* ---------- data helpers ---------- */
const users = () => store.list("users");
const roles = async () => {
  const list = await store.list("roles");
  return list.sort((a, b) => (a.sortOrder ?? 100) - (b.sortOrder ?? 100) || a.name.localeCompare(b.name));
};
const team = async () => (await store.get("settings", "team")) || { passwordHash: null, autoJoin: { enabled: false, domain: DEFAULT_AUTO_JOIN_DOMAIN, roleId: "viewer" } };
const isSetupComplete = async () => !!(await store.get("settings", "setup", { fresh: true }));
const findUserByEmail = async (email) => (await users()).find((u) => normEmail(u.email) === normEmail(email)) || null;

async function sessionPayload(user) {
  const role = await store.get("roles", user.roleId);
  return { user: publicUser(user), role, toolIds: toolIdsForRole(role) };
}

async function requireActor() {
  const s = session.read();
  if (!s?.userId || Date.now() > s.expiresAt) throw new HubError("Your session has ended. Please sign in again.", 401);
  const user = await store.get("users", s.userId);
  if (!user || !user.active) { session.clear(); throw new HubError("Your account is not active. Please contact an Admin.", 401); }
  const role = await store.get("roles", user.roleId);
  if (!role) throw new HubError("Your role no longer exists. Please contact an Admin.", 403);
  return { user, role };
}
async function requirePermission(perm) {
  const actor = await requireActor();
  if (!actor.role.permissions?.[perm]) throw new HubError("You don't have permission to do that.", 403);
  return actor;
}

async function passwordFields(passwordMode, password) {
  if (passwordMode === "team") {
    if (!(await team()).passwordHash) throw new HubError("Set a team password first, or choose a personal password.");
    return { passwordHash: null, usesTeamPassword: true };
  }
  validatePassword(password);
  return { passwordHash: await hashPassword(password), usesTeamPassword: false };
}

export const hub = {
  get mode() { return mode; },

  async init() {
    if (store) return;
    const claude = await waitForClaude();
    if (claude) {
      const db = await claude.use("db").catch(() => null);
      if (!db) throw new HubError("The hub can't reach its shared storage. Make sure you're signed in to claude.ai, then reload the page.", 503);
      store = createClaudeDbStore(db);
      viewer = await claude.use("user").catch(() => null);
      mode = "shared";
    } else {
      store = createLocalStore();
      mode = "local";
    }
  },

  /* ---------- first-run setup ---------- */
  async getStatus() {
    const done = await isSetupComplete();
    // Hosted: only the artifact's owner may run setup. Local file: whoever opened it.
    const canRunSetup = !done && (mode === "local" || ((await viewer?.isOwner?.().catch(() => false)) ?? false));
    return { setupComplete: done, superAdminEmail: SUPER_ADMIN_EMAIL, canRunSetup, setupTokenRequired: false, mode };
  },

  async runSetup({ password, teamPassword, autoJoin }) {
    const status = await this.getStatus();
    if (status.setupComplete) throw new HubError("The hub is already set up. Sign in instead.", 409);
    if (!status.canRunSetup) throw new HubError("Only the owner of this page can set up the hub.", 403);
    validatePassword(password);
    let teamHash = null;
    if (teamPassword) {
      validatePassword(teamPassword);
      if (teamPassword === password) throw new HubError("Use a team password that's different from your own.");
      teamHash = await hashPassword(teamPassword);
    }
    // Starter roles are written once, at setup, only if none exist yet.
    if ((await store.list("roles", { fresh: true })).length === 0) {
      for (const [i, r] of DEFAULT_ROLES.entries()) await store.put("roles", r.id, { ...r, sortOrder: i });
    }
    const roleList = await roles();
    const join = { enabled: !!(teamHash && autoJoin?.enabled), domain: DEFAULT_AUTO_JOIN_DOMAIN, roleId: autoJoin?.roleId || "viewer" };
    if (autoJoin?.enabled) join.domain = validateDomain(autoJoin.domain || DEFAULT_AUTO_JOIN_DOMAIN);
    if (join.enabled) assertAssignableRole(join.roleId, roleList);

    const existing = await findUserByEmail(SUPER_ADMIN_EMAIL);
    const sa = {
      id: existing?.id || newId("usr"), name: existing?.name || SUPER_ADMIN_NAME, email: SUPER_ADMIN_EMAIL, roleId: "super_admin",
      passwordHash: await hashPassword(password), usesTeamPassword: false, mustChangePassword: false, active: true,
      autoJoined: false, createdAt: existing?.createdAt || now(), updatedAt: now(), lastLoginAt: now(),
    };
    await store.put("users", sa.id, sa);
    await store.put("settings", "team", { passwordHash: teamHash, autoJoin: join });
    await store.put("settings", "setup", { completedAt: now() });
    session.write(sa.id);
    return sessionPayload(sa);
  },

  /* ---------- auth ---------- */
  async login(email, password) {
    if (!(await isSetupComplete())) throw new HubError("The hub isn't set up yet.", 409);
    const cleanEmail = normEmail(email);
    const t = await team();
    let user = await findUserByEmail(cleanEmail);
    const fail = () => new HubError("That email and password don't match. Try again.", 401);
    if (!user) {
      const canJoin = t.autoJoin?.enabled && t.passwordHash && emailDomain(cleanEmail) === t.autoJoin.domain && !isSuperAdminEmail(cleanEmail);
      if (!canJoin || !(await verifyPassword(password, t.passwordHash))) throw fail();
      validateEmail(cleanEmail);
      const role = await store.get("roles", t.autoJoin.roleId);
      user = {
        id: newId("usr"), name: nameFromEmail(cleanEmail), email: cleanEmail,
        roleId: role && role.id !== "super_admin" ? role.id : "viewer",
        passwordHash: null, usesTeamPassword: true, mustChangePassword: false, active: true, autoJoined: true,
        createdAt: now(), updatedAt: now(),
      };
    } else {
      const hashToCheck = user.usesTeamPassword ? t.passwordHash : user.passwordHash;
      if (!(await verifyPassword(password, hashToCheck))) throw fail();
      if (!user.active) throw new HubError("Your account is deactivated. Please contact an Admin.", 403);
    }
    user = { ...user, lastLoginAt: now() };
    await store.put("users", user.id, user);
    session.write(user.id);
    return sessionPayload(user);
  },

  async logout() { session.clear(); },

  async getSession() {
    try { const { user } = await requireActor(); return sessionPayload(user); }
    catch { session.clear(); return null; }
  },

  async changeOwnPassword(currentPassword, newPassword) {
    const { user } = await requireActor();
    const current = user.usesTeamPassword ? (await team()).passwordHash : user.passwordHash;
    if (!(await verifyPassword(currentPassword || "", current))) throw new HubError("Your current password is incorrect.");
    validatePassword(newPassword);
    if (currentPassword === newPassword) throw new HubError("Choose a password that's different from your current one.");
    await store.put("users", user.id, { ...user, passwordHash: await hashPassword(newPassword), usesTeamPassword: false, mustChangePassword: false, updatedAt: now() });
  },

  /* ---------- lookups ---------- */
  async listRoles() {
    await requireActor();
    const all = await users();
    return (await roles()).map((r) => ({ ...r, userCount: all.filter((u) => u.roleId === r.id).length, toolIds: toolIdsForRole(r) }));
  },

  async listAdminContacts() {
    await requireActor();
    const roleList = await roles();
    return (await users())
      .filter((u) => u.active && roleList.find((r) => r.id === u.roleId)?.permissions?.manageUsers)
      .map((u) => ({ name: u.name, email: u.email, roleId: u.roleId }));
  },

  /* ---------- user management ---------- */
  async listUsers() {
    await requirePermission("manageUsers");
    return (await users()).map(publicUser).sort((a, b) => (b.isSuperAdmin - a.isSuperAdmin) || a.name.localeCompare(b.name));
  },

  async createUser({ name, email, roleId, passwordMode = "custom", password, mustChangePassword = true }) {
    await requirePermission("manageUsers");
    const cleanName = String(name || "").trim();
    if (!cleanName) throw new HubError("Enter the person's name.");
    const cleanEmail = validateEmail(email);
    if (await findUserByEmail(cleanEmail)) throw new HubError("A user with this email already exists.", 409);
    assertAssignableRole(roleId, await roles());
    const pw = await passwordFields(passwordMode, password);
    const user = { id: newId("usr"), name: cleanName.slice(0, 80), email: cleanEmail, roleId, ...pw, mustChangePassword: !!mustChangePassword, active: true, autoJoined: false, createdAt: now(), updatedAt: now() };
    await store.put("users", user.id, user);
    return publicUser(user);
  },

  async updateUser(userId, { roleId, active }) {
    const { user: actor } = await requirePermission("manageUsers");
    const target = await store.get("users", userId);
    const next = { ...target, updatedAt: now() };
    if (roleId !== undefined) { assertCanChangeUser(actor, target, "role"); assertAssignableRole(roleId, await roles()); next.roleId = roleId; }
    if (active !== undefined) { assertCanChangeUser(actor, target, "active"); next.active = !!active; }
    await store.put("users", userId, next);
    return publicUser(next);
  },

  async resetPassword(userId, { mode: passwordMode = "custom", password, mustChangePassword = true }) {
    const { user: actor } = await requirePermission("manageUsers");
    const target = await store.get("users", userId);
    assertCanChangeUser(actor, target, "password");
    const pw = await passwordFields(passwordMode, password);
    await store.put("users", userId, { ...target, ...pw, mustChangePassword: !!mustChangePassword, updatedAt: now() });
  },

  async deleteUser(userId) {
    const { user: actor } = await requirePermission("manageUsers");
    assertCanChangeUser(actor, await store.get("users", userId), "delete");
    await store.remove("users", userId);
  },

  /* ---------- team password + auto-join ---------- */
  async getTeamSettings() {
    await requirePermission("manageUsers");
    const t = await team();
    return { hasTeamPassword: !!t.passwordHash, autoJoin: t.autoJoin, usersOnTeamPassword: (await users()).filter((u) => u.usesTeamPassword).length };
  },

  async updateTeamSettings({ teamPassword, removeTeamPassword, autoJoin }) {
    await requirePermission("manageRoles");
    const t = await team();
    let passwordHash = t.passwordHash;
    if (removeTeamPassword) {
      const n = (await users()).filter((u) => u.usesTeamPassword).length;
      if (n > 0) throw new HubError(`${n} ${n === 1 ? "person still signs" : "people still sign"} in with the team password. Reset their passwords first.`);
      passwordHash = null;
    } else if (teamPassword) {
      validatePassword(teamPassword);
      passwordHash = await hashPassword(teamPassword);
    }
    const next = { ...t.autoJoin };
    if (autoJoin) {
      next.enabled = !!autoJoin.enabled;
      if (autoJoin.domain !== undefined) next.domain = validateDomain(autoJoin.domain);
      if (autoJoin.roleId !== undefined) { assertAssignableRole(autoJoin.roleId, await roles()); next.roleId = autoJoin.roleId; }
    }
    if (next.enabled && !passwordHash) throw new HubError("Set a team password before turning on auto-join.");
    await store.put("settings", "team", { passwordHash, autoJoin: next });
    return this.getTeamSettings();
  },

  /* ---------- role management ---------- */
  async createRole(input) {
    await requirePermission("manageRoles");
    const r = cleanRoleInput(input);
    if ((await roles()).some((x) => x.name.toLowerCase() === r.name.toLowerCase())) throw new HubError("A role with this name already exists.", 409);
    const role = { id: newId("role"), ...r, system: false, allTools: false, permissions: { manageUsers: false, manageRoles: false }, sortOrder: 100 };
    await store.put("roles", role.id, role);
    return role;
  },

  async updateRole(roleId, input) {
    await requirePermission("manageRoles");
    const existing = await store.get("roles", roleId);
    if (!existing) throw new HubError("That role no longer exists.", 404);
    if (roleId === "super_admin") throw new HubError("The Super Admin role can't be edited.", 403);
    const r = cleanRoleInput(input, existing);
    let next;
    if (existing.system) next = { ...existing, description: r.description, color: r.color };
    else {
      if ((await roles()).some((x) => x.id !== roleId && x.name.toLowerCase() === r.name.toLowerCase())) throw new HubError("A role with this name already exists.", 409);
      next = { ...existing, ...r };
    }
    await store.put("roles", roleId, next);
    return next;
  },

  async deleteRole(roleId, reassignTo) {
    await requirePermission("manageRoles");
    const role = await store.get("roles", roleId);
    if (!role) throw new HubError("That role no longer exists.", 404);
    if (role.system) throw new HubError("System roles can't be deleted.", 403);
    const roleList = await roles();
    const assigned = (await users()).filter((u) => u.roleId === roleId);
    if (assigned.length) {
      if (!reassignTo || reassignTo === roleId) throw new HubError("Choose a role to move this role's users to.");
      assertAssignableRole(reassignTo, roleList);
      for (const u of assigned) await store.put("users", u.id, { ...u, roleId: reassignTo, updatedAt: now() });
    }
    const t = await team();
    if (t.autoJoin?.roleId === roleId) {
      const fallback = reassignTo || roleList.find((x) => !x.system && x.id !== roleId)?.id || null;
      await store.put("settings", "team", { ...t, autoJoin: { ...t.autoJoin, roleId: fallback, enabled: !!(t.autoJoin.enabled && fallback) } });
    }
    await store.remove("roles", roleId);
  },
};
