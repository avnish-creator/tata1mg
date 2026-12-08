/**
 * SQLite storage using Node's built-in node:sqlite (Node 22.13+ / 23.4+).
 * Schema changes are applied in order by MIGRATIONS and tracked in PRAGMA user_version.
 * To move to Postgres later, keep the function names in repo.js and swap this file.
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { DEFAULT_ROLES } from "../../shared/catalog.js";

const MIGRATIONS = [
  // 1: initial schema
  `
  CREATE TABLE settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE roles (
    id               TEXT PRIMARY KEY,
    name             TEXT NOT NULL UNIQUE COLLATE NOCASE,
    description      TEXT NOT NULL DEFAULT '',
    color            TEXT NOT NULL DEFAULT 'slate',
    is_system        INTEGER NOT NULL DEFAULT 0,
    all_tools        INTEGER NOT NULL DEFAULT 0,
    tools            TEXT NOT NULL DEFAULT '[]',
    can_manage_users INTEGER NOT NULL DEFAULT 0,
    can_manage_roles INTEGER NOT NULL DEFAULT 0,
    sort_order       INTEGER NOT NULL DEFAULT 100,
    created_at       TEXT NOT NULL,
    updated_at       TEXT NOT NULL
  );
  CREATE TABLE users (
    id                   TEXT PRIMARY KEY,
    name                 TEXT NOT NULL,
    email                TEXT NOT NULL UNIQUE,
    role_id              TEXT NOT NULL REFERENCES roles(id),
    password_hash        TEXT,
    uses_team_password   INTEGER NOT NULL DEFAULT 0,
    must_change_password INTEGER NOT NULL DEFAULT 0,
    active               INTEGER NOT NULL DEFAULT 1,
    auto_joined          INTEGER NOT NULL DEFAULT 0,
    created_at           TEXT NOT NULL,
    updated_at           TEXT NOT NULL,
    last_login_at        TEXT
  );
  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE INDEX sessions_user ON sessions(user_id);
  CREATE TABLE audit_log (
    id       INTEGER PRIMARY KEY AUTOINCREMENT,
    at       TEXT NOT NULL,
    actor_id TEXT,
    action   TEXT NOT NULL,
    target   TEXT,
    detail   TEXT
  );
  `,
];

export function openDatabase(dbPath) {
  if (dbPath !== ":memory:") fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  migrate(db);
  seedRoles(db);
  return db;
}

function migrate(db) {
  const current = db.prepare("PRAGMA user_version").get().user_version;
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.exec("BEGIN");
    try {
      db.exec(MIGRATIONS[v]);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
}

/** Inserts the starter roles once; keeps the two system roles intact on every start. */
function seedRoles(db) {
  const now = new Date().toISOString();
  const insert = db.prepare(`INSERT OR IGNORE INTO roles
    (id, name, description, color, is_system, all_tools, tools, can_manage_users, can_manage_roles, sort_order, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const hasRoles = db.prepare("SELECT COUNT(*) AS n FROM roles").get().n > 0;
  DEFAULT_ROLES.forEach((r, i) => {
    if (hasRoles && !r.system) return; // starter roles are only seeded into an empty table
    insert.run(r.id, r.name, r.description, r.color, r.system ? 1 : 0, r.allTools ? 1 : 0, JSON.stringify(r.tools),
      r.permissions.manageUsers ? 1 : 0, r.permissions.manageRoles ? 1 : 0, i, now, now);
  });
  for (const r of DEFAULT_ROLES.filter((x) => x.system)) {
    db.prepare(`UPDATE roles SET name = ?, is_system = 1, all_tools = 1, can_manage_users = ?, can_manage_roles = ? WHERE id = ?`)
      .run(r.name, r.permissions.manageUsers ? 1 : 0, r.permissions.manageRoles ? 1 : 0, r.id);
  }
}

/** Runs fn inside a transaction. */
export function tx(db, fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const out = fn();
    db.exec("COMMIT");
    return out;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
