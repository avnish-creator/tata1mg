/**
 * Manage roles (Super Admin only): add, edit tool access, delete with reassignment.
 */
import { useCallback, useEffect, useState } from "react";
import { BADGE_COLORS, DEFAULT_TOOLS } from "../../../shared/catalog.js";
import { hub } from "@hub-service";
import { Drawer, ErrorNote, Field, Icon, Modal, RoleBadge, btn, button, cx, inputCls } from "../ui/kit.jsx";

function RoleFormModal({ open, role, onClose, onSaved }) {
  const editing = !!role;
  const isSystem = !!role?.system;
  const [form, setForm] = useState({ name: "", description: "", color: "blue", tools: [] });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setForm(role
      ? { name: role.name, description: role.description || "", color: role.color, tools: role.allTools ? DEFAULT_TOOLS.map((t) => t.id) : [...(role.tools || [])] }
      : { name: "", description: "", color: "blue", tools: [] });
    setError(""); setBusy(false);
  }, [open, role]);
  const toggleTool = (id) => setForm((f) => ({ ...f, tools: f.tools.includes(id) ? f.tools.filter((t) => t !== id) : [...f.tools, id] }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      if (editing) await hub.updateRole(role.id, form);
      else await hub.createRole(form);
      onSaved(form.name, editing);
    } catch (err) { setError(err.message); setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} width="sm:max-w-lg"
      title={editing ? `Edit ${role.name}` : "Add role"}
      description={isSystem ? "This is a system role. Its name and tool access are fixed; you can change the description and badge colour." : "Choose which tools people with this role can open."}>
      <form onSubmit={submit} className="space-y-5">
        <Field label="Role name" htmlFor="rf-name">
          <input id="rf-name" className={inputCls} value={form.name} disabled={isSystem} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="For example, Category Analyst" autoFocus={!isSystem} />
        </Field>
        <Field label="Description" htmlFor="rf-desc">
          <input id="rf-desc" className={inputCls} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Who this role is for" />
        </Field>
        <fieldset>
          <legend className="block text-sm font-bold text-ink mb-2">Badge colour</legend>
          <div className="flex flex-wrap gap-2">
            {Object.entries(BADGE_COLORS).map(([key, c]) => (
              <button type="button" key={key} onClick={() => setForm({ ...form, color: key })} aria-pressed={form.color === key}
                className={cx("h-8 px-3 rounded-full text-xs font-bold border-2", form.color === key ? "border-ink" : "border-transparent")}
                style={{ color: c.fg, backgroundColor: c.bg }}>{c.label}</button>
            ))}
          </div>
          <div className="mt-3 text-sm text-ink-3 flex items-center gap-2">Preview <RoleBadge role={{ name: form.name || "Role name", color: form.color }} /></div>
        </fieldset>
        <fieldset>
          <legend className="block text-sm font-bold text-ink mb-2">Tool access</legend>
          <div className="rounded-xl border border-line divide-y divide-line">
            {DEFAULT_TOOLS.map((t) => (
              <label key={t.id} className={cx("flex items-center gap-3 px-4 py-3", isSystem ? "cursor-not-allowed" : "cursor-pointer hover:bg-subtle")}>
                <input type="checkbox" className="h-4 w-4 accent-[#ff5443]" checked={form.tools.includes(t.id)} disabled={isSystem} onChange={() => toggleTool(t.id)} />
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-bold text-ink">{t.name}</span>
                  <span className="block text-[13px] text-ink-3">{t.category}</span>
                </span>
              </label>
            ))}
          </div>
          {isSystem && <p className="mt-2 text-[13px] text-ink-3">System roles always include every tool, including tools added later.</p>}
          {!isSystem && form.tools.length === 0 && <p className="mt-2 text-[13px] text-ink-3">With no tools selected, people with this role see every tool as locked.</p>}
        </fieldset>
        <ErrorNote message={error} />
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
          <button type="button" className={btn.secondary} onClick={onClose}>Cancel</button>
          <button type="submit" className={btn.primary} disabled={busy}>{busy ? "Saving…" : editing ? "Save changes" : "Add role"}</button>
        </div>
      </form>
    </Modal>
  );
}

function DeleteRoleModal({ role, roles, onClose, onDeleted }) {
  const targets = roles.filter((r) => role && r.id !== role.id && r.id !== "super_admin");
  const [reassignTo, setReassignTo] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (role) { setReassignTo(targets.find((r) => r.id === "viewer")?.id || targets.find((r) => !r.system)?.id || targets[0]?.id || ""); setError(""); setBusy(false); }
  }, [role]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!role) return null;
  const hasUsers = role.userCount > 0;
  const submit = async () => {
    setBusy(true); setError("");
    try { await hub.deleteRole(role.id, hasUsers ? reassignTo : undefined); onDeleted(role); }
    catch (e) { setError(e.message); setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={`Delete the ${role.name} role?`}
      description={hasUsers
        ? `${role.userCount} ${role.userCount === 1 ? "person has" : "people have"} this role. Choose a role to move them to before you delete it.`
        : "No one has this role, so deleting it won't affect anyone's access."}
      footer={<>
        <button className={btn.secondary} onClick={onClose}>Cancel</button>
        <button className={btn.danger} onClick={submit} disabled={busy || (hasUsers && !reassignTo)}>{busy ? "Deleting…" : hasUsers ? "Move users and delete" : "Delete role"}</button>
      </>}>
      <div className="space-y-4">
        {hasUsers && (
          <Field label="Move users to" htmlFor="dr-target">
            <select id="dr-target" className={inputCls} value={reassignTo} onChange={(e) => setReassignTo(e.target.value)}>
              {targets.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </Field>
        )}
        <ErrorNote message={error} />
      </div>
    </Modal>
  );
}

export function RolesDrawer({ open, onClose, onChanged, notify }) {
  const [roles, setRoles] = useState([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const load = useCallback(async () => {
    try { setRoles(await hub.listRoles()); } catch (e) { notify(e.message, "error"); }
  }, [notify]);
  useEffect(() => { if (open) load(); }, [open, load]);
  const toolName = (id) => DEFAULT_TOOLS.find((t) => t.id === id)?.name || id;

  return (
    <Drawer open={open} onClose={onClose} title="Manage roles"
      description="Roles decide which tools people can open. Only the Super Admin can change them."
      actions={<button className={button("primary", "md")} onClick={() => { setEditing(null); setFormOpen(true); }}><Icon.plus size={18} />Add role</button>}>
      <ul className="p-4 sm:p-6 space-y-3">
        {roles.map((r) => (
          <li key={r.id} className="bg-white rounded-xl shadow-l1 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <RoleBadge role={r} />
                  {r.system && <span className="text-xs font-bold text-ink-3">System role</span>}
                  <span className="text-xs font-medium text-ink-3">{r.userCount} {r.userCount === 1 ? "user" : "users"}</span>
                </div>
                {r.description && <p className="mt-2 text-sm text-ink-2 leading-5">{r.description}</p>}
              </div>
              <div className="flex gap-1 shrink-0 -mr-1">
                {r.id !== "super_admin" && (
                  <button className={btn.smGhost} onClick={() => { setEditing(r); setFormOpen(true); }} aria-label={`Edit ${r.name}`}>
                    <Icon.pencil size={16} /><span className="hidden sm:inline">Edit</span>
                  </button>
                )}
                {!r.system && (
                  <button className={btn.smDanger} onClick={() => setDeleting(r)} aria-label={`Delete ${r.name}`}>
                    <Icon.trash size={16} /><span className="hidden sm:inline">Delete</span>
                  </button>
                )}
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-line flex flex-wrap gap-1.5">
              {r.allTools ? <span className="text-[13px] font-bold text-success">All tools, including new ones</span>
                : r.toolIds.length === 0 ? <span className="text-[13px] text-ink-3">No tools yet</span>
                : r.toolIds.map((id) => <span key={id} className="h-6 px-2 inline-flex items-center rounded-md bg-subtle text-ink-2 text-xs font-bold">{toolName(id)}</span>)}
            </div>
          </li>
        ))}
      </ul>
      <RoleFormModal open={formOpen} role={editing} onClose={() => setFormOpen(false)}
        onSaved={async (name, wasEditing) => { setFormOpen(false); notify(wasEditing ? `${name} was updated.` : `${name} role was added.`); await load(); onChanged(); }} />
      <DeleteRoleModal role={deleting} roles={roles} onClose={() => setDeleting(null)}
        onDeleted={async (r) => { setDeleting(null); notify(`${r.name} role was deleted.`); await load(); onChanged(); }} />
    </Drawer>
  );
}
