/**
 * Modals any signed-in user can open: change own password, request tool access.
 */
import { useEffect, useState } from "react";
import { hub } from "@hub-service";
import { CopyButton, ErrorNote, Field, Icon, Modal, PasswordInput, btn, passwordHint } from "../ui/kit.jsx";

export function ChangePasswordModal({ open, forced, session, onClose, onDone }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setCurrent(""); setNext(""); setConfirm(""); setError(""); setBusy(false); } }, [open]);
  const onTeam = !!session?.user?.usesTeamPassword;

  const submit = async (e) => {
    e.preventDefault();
    if (next !== confirm) return setError("The new passwords don't match.");
    setBusy(true); setError("");
    try { await hub.changeOwnPassword(current, next); onDone(); }
    catch (err) { setError(err.message); setBusy(false); }
  };

  return (
    <Modal open={open} dismissible={!forced} onClose={onClose}
      title={forced ? "Set your own password" : "Change password"}
      description={forced
        ? "You're signed in with a temporary password. Choose your own before you continue."
        : onTeam ? "You sign in with the team password today. Setting your own means team password changes won't affect you." : "You'll use the new password the next time you sign in."}>
      <form onSubmit={submit} className="space-y-4">
        <Field label={onTeam ? "Team password" : forced ? "Temporary password" : "Current password"} htmlFor="cp-current">
          <PasswordInput id="cp-current" value={current} onChange={setCurrent} autoFocus />
        </Field>
        <Field label="New password" htmlFor="cp-new" hint={passwordHint}>
          <PasswordInput id="cp-new" value={next} onChange={setNext} autoComplete="new-password" />
        </Field>
        <Field label="Confirm new password" htmlFor="cp-confirm">
          <PasswordInput id="cp-confirm" value={confirm} onChange={setConfirm} autoComplete="new-password" />
        </Field>
        <ErrorNote message={error} />
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
          {!forced && <button type="button" className={btn.secondary} onClick={onClose}>Cancel</button>}
          <button type="submit" className={btn.primary} disabled={busy || !current || !next || !confirm}>{busy ? "Saving…" : "Update password"}</button>
        </div>
      </form>
    </Modal>
  );
}

export function RequestAccessModal({ tool, session, onClose }) {
  const [admins, setAdmins] = useState([]);
  useEffect(() => { if (tool) hub.listAdminContacts().then(setAdmins).catch(() => setAdmins([])); }, [tool]);
  if (!tool) return null;
  const subject = `Access request: ${tool.name}`;
  const body = `Hi,\n\nPlease give me access to ${tool.name} on the Tata 1mg Team Hub.\n\nEmail: ${session.user.email}\nCurrent role: ${session.role.name}\nReason: \n\nThanks,\n${session.user.name}`;
  const mailto = `mailto:${admins.map((a) => a.email).join(",")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return (
    <Modal open onClose={onClose} title={`Request access to ${tool.name}`}
      description={`Your ${session.role.name} role doesn't include this tool. An Admin can add it to your role or move you to a role that has it.`}
      footer={<>
        <CopyButton text={`${subject}\n\n${body}`} label="Copy request" />
        {admins.length > 0 && <a className={btn.primary} href={mailto}><Icon.mail size={18} />Email an Admin</a>}
      </>}>
      <div className="rounded-xl bg-subtle p-4">
        <h3 className="text-sm font-bold text-ink">Admins you can contact</h3>
        {admins.length === 0 ? (
          <p className="mt-1 text-sm text-ink-2">No Admins are listed yet. Contact your team lead.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {admins.map((a) => (
              <li key={a.email} className="py-2 flex flex-col">
                <span className="text-sm font-bold text-ink">{a.name}</span>
                <span className="text-sm text-ink-2 break-all select-all">{a.email}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
