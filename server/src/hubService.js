/**
 * Business logic for the Team Hub backend. Every method that changes data
 * checks the caller's permissions here, never only in the UI.
 */
import { DEFAULT_AUTO_JOIN_DOMAIN, SESSION_TTL_HOURS, SUPER_ADMIN_EMAIL, SUPER_ADMIN_NAME } from "../../shared/catalog.js";
import {
  HubError, assertAssignableRole, assertCanChangeUser, cleanRoleInput, emailDomain, isSuperAdminEmail,
  nameFromEmail, normEmail, toolIdsForRole, validateDomain, validateEmail, validatePassword,
} from "../../shared/policy.js";
import { tx } from "./db.js";
import { dummyVerify, hashPassword, newId, randomToken, sha256, verifyPassword } from "./passwords.js";

const now = () => new Date().toISOString();

/* ---------- row mapping ---------- */
const mapRole = (r) => r && ({
  id: r.id, name: r.name, description: r.description, color: r.color,
  system: !!r.is_system, allTools: !!r.all_tools, tools: JSON.parse(r.tools || "[]"),
  permissions: { manageUsers: !!r.can_manage_users, manageRoles: !!r.can_manage_roles },
});
const mapUser = (u) => u && ({
  id: u.id, name: u.name, email: u.email, roleId: u.role_id,
  active: !!u.active, mustChangePassword: !!u.must_change_password, usesTeamPassword: !!u.uses_team_password,
  autoJoined: !!u.auto_joined, isSuperAdmin: isSuperAdminEmail(u.email),
  createdAt: u.created_at, lastLoginAt: u.last_login_at,
});

export function createHubService(db, { setupToken = "" } = {}) {
  /* ---------- small data helpers ---------- */
  const getSetting = (key, fallback = null) => {
    const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key);
    return row ? JSON.parse(row.value) : fallback;
  };
  const setSetting = (key, value) =>
    db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, JSON.stringify(value));
  const roles = () => db.prepare("SELECT * FROM roles ORDER BY sort_order, name").all().map(mapRole);
  const roleById = (id) => mapRole(db.prepare("SELECT * FROM roles WHERE id = ?").get(id));
  const userRowById = (id) => db.prepare("SELECT * FROM users WHERE id = ?").get(id);
  const userRowByEmail = (email) => db.prepare("SELECT * FROM users WHERE email = ?").get(normEmail(email));
  const audit = (actorId, action, target, detail) =>
    db.prepare("INSERT INTO audit_log (at, actor_id, action, target, detail) VALUES (?, ?, ?, ?, ?)")
      .run(now(), actorId || null, action, target || null, detail ? JSON.stringify(detail) : null);

  const teamSettings = () => getSetting("team", { passwordHash: null, autoJoin: { enabled: false, domain: DEFAULT_AUTO_JOIN_DOMAIN, roleId: "viewer" } });
  const isSetupComplete = () => !!getSetting("setupCompletedAt") && !!userRowByEmail(SUPER_ADMIN_EMAIL);

  function sessionPayload(userRow) {
    const role = roleById(userRow.role_id);
    return { user: mapUser(userRow), role, toolIds: toolIdsForRole(role) };
  }

  function createSession(userId) {
    const token = randomToken();
    const expiresAt = Date.now() + SESSION_TTL_HOURS * 3600_000;
    db.prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)").run(sha256(token), userId, now(), expiresAt);
    db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(Date.now());
    return { token, expiresAt };
  }

  /** Resolves the signed-in user from a session token. Returns { user (row), role } or null. */
  function resolveActor(token) {
    if (!token) return null;
    const s = db.prepare("SELECT * FROM sessions WHERE token_hash = ?").get(sha256(token));
    if (!s || s.expires_at < Date.now()) return null;
    const user = userRowById(s.user_id);
    if (!user || !user.active) return null;
    const role = roleById(user.role_id);
    if (!role) return null;
    return { user, role };
  }

  const requireActor = (actor) => {
    if (!actor) throw new HubError("Your session has ended. Please sign in again.", 401);
    return actor;
  };
  const requirePermission = (actor, perm) => {
    requireActor(actor);
    if (!actor.role.permissions[perm]) throw new HubError("You don't have permission to do that.", 403);
    return actor;
  };

  async function passwordFields(mode, password) {
    if (mode === "team") {
      if (!teamSettings().passwordHash) throw new HubError("Set a team password first, or choose a personal password.");
      return { hash: null, usesTeam: 1 };
    }
    validatePassword(password);
    return { hash: await hashPassword(password), usesTeam: 0 };
  }

  return {
    resolveActor,

    /* ---------- first-run setup ---------- */
    status() {
      return { setupComplete: isSetupComplete(), superAdminEmail: SUPER_ADMIN_EMAIL, setupTokenRequired: !!setupToken && !isSetupComplete(), canRunSetup: !isSetupComplete(), mode: "server" };
    },

    async runSetup({ password, teamPassword, autoJoin, setupToken: given }) {
      if (isSetupComplete()) throw new HubError("The hub is already set up. Sign in instead.", 409);
      if (setupToken && given !== setupToken) throw new HubError("That setup code isn't right.", 403);
      validatePassword(password);
      let teamHash = null;
      if (teamPassword) {
        validatePassword(teamPassword);
        if (teamPassword === password) throw new HubError("Use a team password that's different from your own.");
        teamHash = await hashPassword(teamPassword);
      }
      const join = {
        enabled: !!(teamHash && autoJoin?.enabled),
        domain: autoJoin?.enabled ? validateDomain(autoJoin.domain || DEFAULT_AUTO_JOIN_DOMAIN) : DEFAULT_AUTO_JOIN_DOMAIN,
        roleId: autoJoin?.roleId || "viewer",
      };
      if (join.enabled) assertAssignableRole(join.roleId, roles());
      const hash = await hashPassword(password);
      const userId = tx(db, () => {
        if (isSetupComplete()) throw new HubError("The hub is already set up. Sign in instead.", 409);
        const existing = userRowByEmail(SUPER_ADMIN_EMAIL);
        const id = existing?.id || newId("usr");
        if (existing) {
          db.prepare("UPDATE users SET role_id = 'super_admin', password_hash = ?, uses_team_password = 0, must_change_password = 0, active = 1, updated_at = ? WHERE id = ?").run(hash, now(), id);
        } else {
          db.prepare(`INSERT INTO users (id, name, email, role_id, password_hash, active, created_at, updated_at)
            VALUES (?, ?, ?, 'super_admin', ?, 1, ?, ?)`).run(id, SUPER_ADMIN_NAME, SUPER_ADMIN_EMAIL, hash, now(), now());
        }
        setSetting("team", { passwordHash: teamHash, autoJoin: join });
        setSetting("setupCompletedAt", now());
        audit(id, "setup.completed", id, { teamPassword: !!teamHash, autoJoin: join });
        return id;
      });
      db.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").run(now(), userId);
      return { ...createSession(userId), session: sessionPayload(userRowById(userId)) };
    },

    /* ---------- auth ---------- */
    async login(email, password) {
      if (!isSetupComplete()) throw new HubError("The hub isn't set up yet.", 409);
      const cleanEmail = normEmail(email);
      const team = teamSettings();
      let user = userRowByEmail(cleanEmail);
      const fail = () => new HubError("That email and password don't match. Try again.", 401);

      if (!user) {
        // Auto-join: an unknown email on the allowed domain can sign in with the team password.
        const canJoin = team.autoJoin?.enabled && team.passwordHash && emailDomain(cleanEmail) === team.autoJoin.domain && !isSuperAdminEmail(cleanEmail);
        if (!canJoin || !(await verifyPassword(password, team.passwordHash))) { await dummyVerify(password); throw fail(); }
        validateEmail(cleanEmail);
        const roleId = roleById(team.autoJoin.roleId) && team.autoJoin.roleId !== "super_admin" ? team.autoJoin.roleId : "viewer";
        const id = newId("usr");
        db.prepare(`INSERT INTO users (id, name, email, role_id, password_hash, uses_team_password, must_change_password, active, auto_joined, created_at, updated_at)
          VALUES (?, ?, ?, ?, NULL, 1, 0, 1, 1, ?, ?)`).run(id, nameFromEmail(cleanEmail), cleanEmail, roleId, now(), now());
        audit(id, "user.auto_joined", id, { roleId });
        user = userRowById(id);
      } else {
        const hashToCheck = user.uses_team_password ? team.passwordHash : user.password_hash;
        if (!(await verifyPassword(password, hashToCheck))) throw fail();
        if (!user.active) throw new HubError("Your account is deactivated. Please contact an Admin.", 403);
      }
      db.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").run(now(), user.id);
      audit(user.id, "auth.login", user.id);
      return { ...createSession(user.id), session: sessionPayload(userRowById(user.id)) };
    },

    logout(token) {
      if (token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256(token));
    },

    session(actor) {
      return actor ? sessionPayload(actor.user) : null;
    },

    async changeOwnPassword(actor, currentPassword, newPassword) {
      requireActor(actor);
      const u = userRowById(actor.user.id);
      const current = u.uses_team_password ? teamSettings().passwordHash : u.password_hash;
      if (!(await verifyPassword(currentPassword || "", current))) throw new HubError("Your current password is incorrect.");
      validatePassword(newPassword);
      if (currentPassword === newPassword) throw new HubError("Choose a password that's different from your current one.");
      const hash = await hashPassword(newPassword);
      db.prepare("UPDATE users SET password_hash = ?, uses_team_password = 0, must_change_password = 0, updated_at = ? WHERE id = ?").run(hash, now(), u.id);
      audit(u.id, "user.password_changed", u.id);
    },

    /* ---------- lookups for any signed-in user ---------- */
    listRoles(actor) {
      requireActor(actor);
      const counts = Object.fromEntries(db.prepare("SELECT role_id, COUNT(*) AS n FROM users GROUP BY role_id").all().map((r) => [r.role_id, r.n]));
      return roles().map((r) => ({ ...r, userCount: counts[r.id] || 0, toolIds: toolIdsForRole(r) }));
    },

    listAdminContacts(actor) {
      requireActor(actor);
      return db.prepare(`SELECT u.name, u.email, u.role_id FROM users u JOIN roles r ON r.id = u.role_id
        WHERE u.active = 1 AND r.can_manage_users = 1 ORDER BY r.can_manage_roles DESC, u.name`).all()
        .map((u) => ({ name: u.name, email: u.email, roleId: u.role_id }));
    },

    /* ---------- user management (Admin, Super Admin) ---------- */
    listUsers(actor) {
      requirePermission(actor, "manageUsers");
      return db.prepare("SELECT * FROM users").all().map(mapUser)
        .sort((a, b) => (b.isSuperAdmin - a.isSuperAdmin) || a.name.localeCompare(b.name));
    },

    async createUser(actor, { name, email, roleId, passwordMode = "custom", password, mustChangePassword = true }) {
      requirePermission(actor, "manageUsers");
      const cleanName = String(name || "").trim();
      if (!cleanName) throw new HubError("Enter the person's name.");
      if (cleanName.length > 80) throw new HubError("Use a name of 80 characters or fewer.");
      const cleanEmail = validateEmail(email);
      if (userRowByEmail(cleanEmail)) throw new HubError("A user with this email already exists.", 409);
      if (isSuperAdminEmail(cleanEmail)) throw new HubError("That account already exists.", 409);
      assertAssignableRole(roleId, roles());
      const pw = await passwordFields(passwordMode, password);
      const id = newId("usr");
      db.prepare(`INSERT INTO users (id, name, email, role_id, password_hash, uses_team_password, must_change_password, active, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`).run(id, cleanName, cleanEmail, roleId, pw.hash, pw.usesTeam, mustChangePassword ? 1 : 0, now(), now());
      audit(actor.user.id, "user.created", id, { roleId, passwordMode });
      return mapUser(userRowById(id));
    },

    updateUser(actor, userId, { roleId, active }) {
      requirePermission(actor, "manageUsers");
      const target = userRowById(userId);
      if (roleId !== undefined) {
        assertCanChangeUser(actor.user, target, "role");
        assertAssignableRole(roleId, roles());
        db.prepare("UPDATE users SET role_id = ?, updated_at = ? WHERE id = ?").run(roleId, now(), userId);
        audit(actor.user.id, "user.role_changed", userId, { roleId });
      }
      if (active !== undefined) {
        assertCanChangeUser(actor.user, target, "active");
        db.prepare("UPDATE users SET active = ?, updated_at = ? WHERE id = ?").run(active ? 1 : 0, now(), userId);
        if (!active) db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
        audit(actor.user.id, active ? "user.activated" : "user.deactivated", userId);
      }
      return mapUser(userRowById(userId));
    },

    async resetPassword(actor, userId, { mode = "custom", password, mustChangePassword = true }) {
      requirePermission(actor, "manageUsers");
      assertCanChangeUser(actor.user, userRowById(userId), "password");
      const pw = await passwordFields(mode, password);
      db.prepare("UPDATE users SET password_hash = ?, uses_team_password = ?, must_change_password = ?, updated_at = ? WHERE id = ?")
        .run(pw.hash, pw.usesTeam, mustChangePassword ? 1 : 0, now(), userId);
      db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
      audit(actor.user.id, "user.password_reset", userId, { mode });
    },

    deleteUser(actor, userId) {
      requirePermission(actor, "manageUsers");
      assertCanChangeUser(actor.user, userRowById(userId), "delete");
      db.prepare("DELETE FROM users WHERE id = ?").run(userId);
      audit(actor.user.id, "user.deleted", userId);
    },

    /* ---------- team password + auto-join (Super Admin) ---------- */
    /** Readable by Admins (they choose "team password" when adding users); only the Super Admin can change it. */
    getTeamSettings(actor) {
      requirePermission(actor, "manageUsers");
      const t = teamSettings();
      const onTeam = db.prepare("SELECT COUNT(*) AS n FROM users WHERE uses_team_password = 1").get().n;
      return { hasTeamPassword: !!t.passwordHash, autoJoin: t.autoJoin, usersOnTeamPassword: onTeam };
    },

    async updateTeamSettings(actor, { teamPassword, removeTeamPassword, autoJoin }) {
      requirePermission(actor, "manageRoles");
      const t = teamSettings();
      let passwordHash = t.passwordHash;
      if (removeTeamPassword) {
        const n = db.prepare("SELECT COUNT(*) AS n FROM users WHERE uses_team_password = 1").get().n;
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
        if (autoJoin.roleId !== undefined) { assertAssignableRole(autoJoin.roleId, roles()); next.roleId = autoJoin.roleId; }
      }
      if (next.enabled && !passwordHash) throw new HubError("Set a team password before turning on auto-join.");
      setSetting("team", { passwordHash, autoJoin: next });
      if (teamPassword || removeTeamPassword) {
        // Everyone on the old team password must sign in again.
        db.prepare("DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE uses_team_password = 1)").run();
      }
      audit(actor.user.id, "team.updated", null, { passwordChanged: !!teamPassword, removed: !!removeTeamPassword, autoJoin: next });
      return this.getTeamSettings(actor);
    },

    /* ---------- role management (Super Admin) ---------- */
    createRole(actor, input) {
      requirePermission(actor, "manageRoles");
      const r = cleanRoleInput(input);
      if (roles().some((x) => x.name.toLowerCase() === r.name.toLowerCase())) throw new HubError("A role with this name already exists.", 409);
      const id = newId("role");
      db.prepare(`INSERT INTO roles (id, name, description, color, is_system, all_tools, tools, can_manage_users, can_manage_roles, sort_order, created_at, updated_at)
        VALUES (?, ?, ?, ?, 0, 0, ?, 0, 0, 100, ?, ?)`).run(id, r.name, r.description, r.color, JSON.stringify(r.tools), now(), now());
      audit(actor.user.id, "role.created", id, r);
      return roleById(id);
    },

    updateRole(actor, roleId, input) {
      requirePermission(actor, "manageRoles");
      const existing = roleById(roleId);
      if (!existing) throw new HubError("That role no longer exists.", 404);
      if (roleId === "super_admin") throw new HubError("The Super Admin role can't be edited.", 403);
      const r = cleanRoleInput(input, existing);
      if (existing.system) {
        db.prepare("UPDATE roles SET description = ?, color = ?, updated_at = ? WHERE id = ?").run(r.description, r.color, now(), roleId);
      } else {
        if (roles().some((x) => x.id !== roleId && x.name.toLowerCase() === r.name.toLowerCase())) throw new HubError("A role with this name already exists.", 409);
        db.prepare("UPDATE roles SET name = ?, description = ?, color = ?, tools = ?, updated_at = ? WHERE id = ?")
          .run(r.name, r.description, r.color, JSON.stringify(r.tools), now(), roleId);
      }
      audit(actor.user.id, "role.updated", roleId, r);
      return roleById(roleId);
    },

    deleteRole(actor, roleId, reassignTo) {
      requirePermission(actor, "manageRoles");
      const role = roleById(roleId);
      if (!role) throw new HubError("That role no longer exists.", 404);
      if (role.system) throw new HubError("System roles can't be deleted.", 403);
      tx(db, () => {
        const n = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role_id = ?").get(roleId).n;
        if (n > 0) {
          if (!reassignTo || reassignTo === roleId) throw new HubError("Choose a role to move this role's users to.");
          assertAssignableRole(reassignTo, roles());
          db.prepare("UPDATE users SET role_id = ?, updated_at = ? WHERE role_id = ?").run(reassignTo, now(), roleId);
        }
        const team = teamSettings();
        if (team.autoJoin?.roleId === roleId) {
          // Auto-join pointed at this role: move it to the reassignment role, else another custom role, else turn auto-join off.
          const fallback = reassignTo || roles().find((x) => !x.system && x.id !== roleId)?.id || null;
          setSetting("team", { ...team, autoJoin: { ...team.autoJoin, roleId: fallback, enabled: !!(team.autoJoin.enabled && fallback) } });
        }
        db.prepare("DELETE FROM roles WHERE id = ?").run(roleId);
        audit(actor.user.id, "role.deleted", roleId, { reassignTo, moved: n });
      });
    },
  };
}
