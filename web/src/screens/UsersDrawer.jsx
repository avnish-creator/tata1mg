/**
 * Manage users (Admin, Super Admin): team password, add users, change roles,
 * reset passwords, deactivate and delete.
 */
import { useCallback, useEffect, useState } from "react";
import { hub } from "@hub-service";
import {
  Checkbox, Choice, ConfirmDialog, CopyButton, Drawer, ErrorNote, Field, Icon, Modal, PasswordInput, RoleBadge,
  btn, button, cx, generatePassword, inputBase, inputCls, passwordHint,
} from "../ui/kit.jsx";

/* ---------- Team password + auto-join (edit: Super Admin only) ---------- */
function TeamPasswordModal({ open, hasTeamPassword, onClose, onSaved }) {
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setPw(""); setConfirm(""); setError(""); setBusy(false); } }, [open]);
  const submit = async (e) => {
    e.preventDefault();
    if (pw !== confirm) return setError("The two passwords don't match.");
    setBusy(true); setError("");
    try { onSaved(await hub.updateTeamSettings({ teamPassword: pw })); }
    catch (err) { setError(err.message); setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title={hasTeamPassword ? "Change team password" : "Set a team password"}
      description={hasTeamPassword ? "Everyone who signs in with the team password will need the new one. Share it with your team after saving." : "Share it with your team after saving. Each person signs in with their own work email and this password."}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="New team password" htmlFor="tp-new" hint={passwordHint}>
          <PasswordInput id="tp-new" value={pw} onChange={setPw} autoComplete="new-password" autoFocus />
        </Field>
        <Field label="Confirm team password" htmlFor="tp-confirm">
          <PasswordInput id="tp-confirm" value={confirm} onChange={setConfirm} autoComplete="new-password" />
        </Field>
        <ErrorNote message={error} />
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
          <button type="button" className={btn.secondary} onClick={onClose}>Cancel</button>
          <button type="submit" className={btn.primary} disabled={busy || !pw || !confirm}>{busy ? "Saving…" : "Save team password"}</button>
        </div>
      </form>
    </Modal>
  );
}

function TeamAccessPanel({ team, roles, canEdit, onChanged, notify }) {
  const [editingPw, setEditingPw] = useState(false);
  const [form, setForm] = useState(team.autoJoin);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => setForm(team.autoJoin), [team]);
  const dirty = JSON.stringify(form) !== JSON.stringify(team.autoJoin);
  const assignable = roles.filter((r) => r.id !== "super_admin");

  const save = async () => {
    setBusy(true); setError("");
    try { onChanged(await hub.updateTeamSettings({ autoJoin: form })); notify("Team access settings were saved."); }
    catch (e) { setError(e.message); }
    setBusy(false);
  };

  return (
    <section className="bg-white rounded-xl shadow-l1 p-4" aria-labelledby="team-access-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id="team-access-title" className="text-[15px] font-bold text-ink">Team password</h3>
          <p className="mt-0.5 text-sm text-ink-2">
            {team.hasTeamPassword
              ? `Set. ${team.usersOnTeamPassword} ${team.usersOnTeamPassword === 1 ? "person signs" : "people sign"} in with it.`
              : "Not set. People need a personal password from an Admin."}
          </p>
        </div>
        {canEdit && (
          <button className={button("secondary", "md")} onClick={() => setEditingPw(true)}>
            <Icon.key size={16} />{team.hasTeamPassword ? "Change team password" : "Set team password"}
          </button>
        )}
      </div>
      <div className="mt-4 pt-4 border-t border-line space-y-3">
        <Checkbox checked={!!form?.enabled} disabled={!canEdit || !team.hasTeamPassword} onChange={(v) => setForm({ ...form, enabled: v })}>
          Anyone with a <span className="font-bold">@{form?.domain}</span> email can sign in with the team password and join as{" "}
          <span className="font-bold">{roles.find((r) => r.id === form?.roleId)?.name || "Viewer"}</span>
        </Checkbox>
        {canEdit && form?.enabled && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pl-6">
            <Field label="Email domain" htmlFor="aj-domain">
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-3">@</span>
                <input id="aj-domain" className={cx(inputBase, "h-10 pl-7 pr-3 text-[15px]")} value={form.domain} onChange={(e) => setForm({ ...form, domain: e.target.value })} />
              </div>
            </Field>
            <Field label="They join as" htmlFor="aj-role">
              <select id="aj-role" className={cx(inputBase, "h-10 px-3 text-[15px]")} value={form.roleId || ""} onChange={(e) => setForm({ ...form, roleId: e.target.value })}>
                {assignable.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </Field>
          </div>
        )}
        {!canEdit && <p className="text-[13px] text-ink-3">Only the Super Admin can change team access settings.</p>}
        <ErrorNote message={error} />
        {canEdit && dirty && (
          <div className="flex gap-2">
            <button className={button("primary", "md")} onClick={save} disabled={busy}>{busy ? "Saving…" : "Save settings"}</button>
            <button className={button("ghost", "md")} onClick={() => setForm(team.autoJoin)}>Cancel</button>
          </div>
        )}
      </div>
      <TeamPasswordModal open={editingPw} hasTeamPassword={team.hasTeamPassword} onClose={() => setEditingPw(false)}
        onSaved={(t) => { setEditingPw(false); onChanged(t); notify("Team password saved. Share the new one with your team."); }} />
    </section>
  );
}

/* ---------- Password choice shared by Add user and Reset password ---------- */
function PasswordChoice({ idPrefix, hasTeamPassword, mode, setMode, password, setPassword, mustChange, setMustChange }) {
  return (
    <div className="space-y-3">
      <Choice name={`${idPrefix}-mode`} value={mode} onChange={(m) => { setMode(m); setMustChange(m === "custom"); }} options={[
        { value: "team", label: "Team password", hint: hasTeamPassword ? "They sign in with the shared team password." : "Set a team password first.", disabled: !hasTeamPassword },
        { value: "custom", label: "Personal password", hint: "You share a one-off password with them directly." },
      ]} />
      {mode === "custom" && (
        <Field label="Password" htmlFor={`${idPrefix}-pw`} hint={passwordHint}>
          <div className="flex gap-2">
            <input id={`${idPrefix}-pw`} className={cx(inputCls, "font-mono min-w-0")} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
            <button type="button" className={btn.secondary} onClick={() => setPassword(generatePassword())}>Generate</button>
          </div>
        </Field>
      )}
      <Checkbox checked={mustChange} onChange={setMustChange}>Ask them to set their own password when they next sign in</Checkbox>
    </div>
  );
}

function AddUserModal({ open, roles, hasTeamPassword, onClose, onCreated }) {
  const assignable = roles.filter((r) => r.id !== "super_admin");
  const defaultRole = assignable.find((r) => r.id === "viewer")?.id || assignable[0]?.id || "";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [roleId, setRoleId] = useState(defaultRole);
  const [mode, setMode] = useState("custom");
  const [password, setPassword] = useState("");
  const [mustChange, setMustChange] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setName(""); setEmail(""); setRoleId(defaultRole); setPassword(generatePassword());
    setMode(hasTeamPassword ? "team" : "custom"); setMustChange(!hasTeamPassword); setError(""); setBusy(false);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError("");
    try { const u = await hub.createUser({ name, email, roleId, passwordMode: mode, password, mustChangePassword: mustChange }); onCreated(u, mode === "custom" ? password : null); }
    catch (err) { setError(err.message); setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title="Add user" width="sm:max-w-lg">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Full name" htmlFor="au-name">
          <input id="au-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </Field>
        <Field label="Work email" htmlFor="au-email">
          <input id="au-email" type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@1mg.com" />
        </Field>
        <Field label="Role" htmlFor="au-role">
          <select id="au-role" className={inputCls} value={roleId} onChange={(e) => setRoleId(e.target.value)}>
            {assignable.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </Field>
        <fieldset>
          <legend className="block text-sm font-bold text-ink mb-2">How they sign in</legend>
          <PasswordChoice idPrefix="au" hasTeamPassword={hasTeamPassword} mode={mode} setMode={setMode} password={password} setPassword={setPassword} mustChange={mustChange} setMustChange={setMustChange} />
        </fieldset>
        <ErrorNote message={error} />
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
          <button type="button" className={btn.secondary} onClick={onClose}>Cancel</button>
          <button type="submit" className={btn.primary} disabled={busy}>{busy ? "Adding…" : "Add user"}</button>
        </div>
      </form>
    </Modal>
  );
}

function ResetPasswordModal({ user, hasTeamPassword, onClose, onDone }) {
  const [mode, setMode] = useState("custom");
  const [password, setPassword] = useState("");
  const [mustChange, setMustChange] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (user) { setMode("custom"); setPassword(generatePassword()); setMustChange(true); setError(""); setBusy(false); } }, [user]);
  if (!user) return null;
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError("");
    try { await hub.resetPassword(user.id, { mode, password, mustChangePassword: mustChange }); onDone(user, mode === "custom" ? password : null); }
    catch (err) { setError(err.message); setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={`Reset password for ${user.name}`} description={user.email} width="sm:max-w-lg">
      <form onSubmit={submit} className="space-y-4">
        <PasswordChoice idPrefix="rp" hasTeamPassword={hasTeamPassword} mode={mode} setMode={setMode} password={password} setPassword={setPassword} mustChange={mustChange} setMustChange={setMustChange} />
        <ErrorNote message={error} />
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
          <button type="button" className={btn.secondary} onClick={onClose}>Cancel</button>
          <button type="submit" className={btn.primary} disabled={busy}>{busy ? "Saving…" : "Reset password"}</button>
        </div>
      </form>
    </Modal>
  );
}

function CredentialNotice({ info, onClose }) {
  if (!info) return null;
  const text = `Tata 1mg Team Hub\nEmail: ${info.email}\nPassword: ${info.password}`;
  return (
    <Modal open onClose={onClose} title={info.title} description="This password is shown only once. Share it with the person directly, not in a group channel."
      footer={<><CopyButton text={text} label="Copy details" /><button className={btn.primary} onClick={onClose}>Done</button></>}>
      <dl className="rounded-xl bg-subtle p-4 text-sm space-y-2">
        <div className="flex gap-3"><dt className="w-24 text-ink-3 shrink-0">Email</dt><dd className="font-bold text-ink break-all">{info.email}</dd></div>
        <div className="flex gap-3"><dt className="w-24 text-ink-3 shrink-0">Password</dt><dd className="font-mono font-bold text-ink break-all select-all">{info.password}</dd></div>
      </dl>
    </Modal>
  );
}

/* ---------- Drawer ---------- */
export function UsersDrawer({ open, session, roles, onClose, onChanged, notify }) {
  const [users, setUsers] = useState([]);
  const [team, setTeam] = useState(null);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [resetTarget, setResetTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [credentials, setCredentials] = useState(null);

  const load = useCallback(async () => {
    try {
      const [u, t] = await Promise.all([hub.listUsers(), hub.getTeamSettings()]);
      setUsers(u); setTeam(t);
    } catch (e) { notify(e.message, "error"); }
  }, [notify]);
  useEffect(() => { if (open) { setQuery(""); load(); } }, [open, load]);

  const roleMap = Object.fromEntries(roles.map((r) => [r.id, r]));
  const assignable = roles.filter((r) => r.id !== "super_admin");
  const q = query.trim().toLowerCase();
  const visible = users.filter((u) => !q || u.name.toLowerCase().includes(q) || u.email.includes(q) || (roleMap[u.roleId]?.name || "").toLowerCase().includes(q));
  const isSuperAdmin = !!session.role.permissions?.manageRoles;

  const act = async (fn, okMsg) => {
    try { await fn(); notify(okMsg); await load(); onChanged(); } catch (e) { notify(e.message, "error"); }
  };

  return (
    <Drawer open={open} onClose={onClose} title="Manage users"
      description={`${users.length} ${users.length === 1 ? "person has" : "people have"} an account.`}
      actions={<>
        <button className={button("primary", "md")} onClick={() => setAdding(true)}><Icon.plus size={18} />Add user</button>
        <div className="relative flex-1 min-w-[180px]">
          <Icon.search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input type="search" className={cx(inputBase, "h-10 pl-10 pr-3 text-[15px]")} placeholder="Search by name, email or role" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search users" />
        </div>
      </>}>
      <div className="p-4 sm:p-6 space-y-3">
        {team && <TeamAccessPanel team={team} roles={roles} canEdit={isSuperAdmin} onChanged={(t) => { setTeam(t); load(); }} notify={notify} />}
        <ul className="space-y-3">
          {visible.map((u) => {
            const isSelf = u.id === session.user.id;
            const locked = u.isSuperAdmin;
            return (
              <li key={u.id} className="bg-white rounded-xl shadow-l1 p-4">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[15px] font-bold text-ink">{u.name}</span>
                      {isSelf && <span className="text-xs font-bold text-ink-3">(you)</span>}
                      {!u.active && <span className="h-6 px-2 inline-flex items-center rounded-full bg-error-tint text-error text-xs font-bold">Deactivated</span>}
                      {u.active && u.usesTeamPassword && <span className="h-6 px-2 inline-flex items-center rounded-full bg-subtle text-ink-2 text-xs font-bold">Team password</span>}
                      {u.active && u.mustChangePassword && <span className="h-6 px-2 inline-flex items-center rounded-full bg-subtle text-ink-2 text-xs font-bold">Must set own password</span>}
                      {u.autoJoined && <span className="h-6 px-2 inline-flex items-center rounded-full bg-teal-tint text-teal text-xs font-bold">Self-joined</span>}
                    </div>
                    <p className="text-sm text-ink-2 break-all">{u.email}</p>
                  </div>
                  <div className="sm:w-44 shrink-0">
                    {locked ? (
                      <div className="h-9 flex items-center"><RoleBadge role={roleMap[u.roleId]} /></div>
                    ) : (
                      <select aria-label={`Role for ${u.name}`} className={cx(inputBase, "h-9 px-3 text-sm")} value={u.roleId}
                        onChange={(e) => act(() => hub.updateUser(u.id, { roleId: e.target.value }), `${u.name} is now ${roleMap[e.target.value]?.name || "updated"}.`)}>
                        {assignable.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                      </select>
                    )}
                  </div>
                </div>
                {!locked && !isSelf && (
                  <div className="mt-3 pt-3 border-t border-line flex flex-wrap gap-1 -ml-2.5">
                    <button className={btn.smGhost} onClick={() => setResetTarget(u)}><Icon.key size={16} />Reset password</button>
                    <button className={btn.smGhost} onClick={() => act(() => hub.updateUser(u.id, { active: !u.active }), u.active ? `${u.name} is deactivated.` : `${u.name} is active again.`)}>
                      {u.active ? "Deactivate" : "Reactivate"}
                    </button>
                    <button className={btn.smDanger} onClick={() => setDeleteTarget(u)}><Icon.trash size={16} />Delete</button>
                  </div>
                )}
                {locked && !isSelf && <p className="mt-3 pt-3 border-t border-line text-[13px] text-ink-3">The Super Admin account is protected and can't be changed by others.</p>}
              </li>
            );
          })}
          {visible.length === 0 && <li className="text-center text-sm text-ink-2 py-10">No users match "{query}".</li>}
        </ul>
      </div>

      <AddUserModal open={adding} roles={roles} hasTeamPassword={!!team?.hasTeamPassword} onClose={() => setAdding(false)}
        onCreated={async (u, pw) => {
          setAdding(false); await load(); onChanged();
          if (pw) setCredentials({ title: `${u.name} can now sign in`, email: u.email, password: pw });
          else notify(`${u.name} can now sign in with the team password.`);
        }} />
      <ResetPasswordModal user={resetTarget} hasTeamPassword={!!team?.hasTeamPassword} onClose={() => setResetTarget(null)}
        onDone={async (u, pw) => {
          setResetTarget(null); await load();
          if (pw) setCredentials({ title: `New password for ${u.name}`, email: u.email, password: pw });
          else notify(`${u.name} now signs in with the team password.`);
        }} />
      <CredentialNotice info={credentials} onClose={() => setCredentials(null)} />
      <ConfirmDialog open={!!deleteTarget} onClose={() => setDeleteTarget(null)}
        title={deleteTarget ? `Delete ${deleteTarget.name}?` : ""}
        description="They lose access to the hub right away. To keep their account for later, deactivate it instead."
        confirmLabel="Delete user"
        onConfirm={async () => { await hub.deleteUser(deleteTarget.id); notify(`${deleteTarget.name} was deleted.`); await load(); onChanged(); }} />
    </Drawer>
  );
}
