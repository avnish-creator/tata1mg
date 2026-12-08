/**
 * Hub service backed by the Node API (full-stack build).
 * Every method mirrors one in browserService.js, so the UI works with either.
 */
async function call(method, path, body) {
  const res = await fetch(`/api${path}`, {
    method,
    credentials: "same-origin",
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(method !== "GET" ? { "X-Hub-Request": "1" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) {
    const err = new Error(data.error || `The server answered ${res.status}. Try again.`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const hub = {
  mode: "server",
  async init() {},

  getStatus: () => call("GET", "/setup/status"),
  runSetup: async (input) => (await call("POST", "/setup", input)).session,

  login: async (email, password) => (await call("POST", "/auth/login", { email, password })).session,
  logout: () => call("POST", "/auth/logout", {}),
  getSession: async () => (await call("GET", "/auth/session")).session,
  changeOwnPassword: (currentPassword, newPassword) => call("POST", "/auth/password", { currentPassword, newPassword }),

  listRoles: async () => (await call("GET", "/roles")).roles,
  listAdminContacts: async () => (await call("GET", "/admin-contacts")).admins,

  listUsers: async () => (await call("GET", "/users")).users,
  createUser: async (input) => (await call("POST", "/users", input)).user,
  updateUser: async (id, patch) => (await call("PATCH", `/users/${encodeURIComponent(id)}`, patch)).user,
  resetPassword: (id, input) => call("POST", `/users/${encodeURIComponent(id)}/password`, input),
  deleteUser: (id) => call("DELETE", `/users/${encodeURIComponent(id)}`),

  getTeamSettings: async () => (await call("GET", "/team-settings")).team,
  updateTeamSettings: async (input) => (await call("PUT", "/team-settings", input)).team,

  createRole: async (input) => (await call("POST", "/roles", input)).role,
  updateRole: async (id, input) => (await call("PATCH", `/roles/${encodeURIComponent(id)}`, input)).role,
  deleteRole: (id, reassignTo) => call("DELETE", `/roles/${encodeURIComponent(id)}${reassignTo ? `?reassignTo=${encodeURIComponent(reassignTo)}` : ""}`),
};
