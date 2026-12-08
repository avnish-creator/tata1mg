/**
 * App shell: decides between setup, sign-in and the signed-in home, and owns
 * which panel (users, roles, password) is open.
 */
import { useCallback, useEffect, useState } from "react";
import { hub } from "@hub-service";
import { ChangePasswordModal, RequestAccessModal } from "./screens/AccountModals.jsx";
import { ErrorScreen, LoginScreen, SetupScreen } from "./screens/AuthScreens.jsx";
import { Header, ToolsSection } from "./screens/HomeScreen.jsx";
import { RolesDrawer } from "./screens/RolesDrawer.jsx";
import { UsersDrawer } from "./screens/UsersDrawer.jsx";
import { Toast } from "./ui/kit.jsx";

export default function App() {
  const [phase, setPhase] = useState("loading"); // loading | error | setup | signedOut | signedIn
  const [status, setStatus] = useState(null);
  const [error, setError] = useState("");
  const [session, setSession] = useState(null);
  const [roles, setRoles] = useState([]);
  const [panel, setPanel] = useState(null); // users | roles | password | null
  const [requestTool, setRequestTool] = useState(null);
  const [toast, setToast] = useState(null);

  const notify = useCallback((message, kind = "ok") => setToast({ message, kind, at: Date.now() }), []);
  const clearToast = useCallback(() => setToast(null), []);

  const refresh = useCallback(async () => {
    const s = await hub.getSession();
    setSession(s);
    if (s) {
      setRoles(await hub.listRoles());
      setPhase("signedIn");
      setPanel((p) => ((p === "users" && !s.role.permissions?.manageUsers) || (p === "roles" && !s.role.permissions?.manageRoles) ? null : p));
    } else {
      setPhase("signedOut");
      setPanel(null);
    }
    return s;
  }, []);

  const boot = useCallback(async () => {
    setPhase("loading");
    try {
      await hub.init();
      const st = await hub.getStatus();
      setStatus(st);
      if (!st.setupComplete) setPhase("setup");
      else await refresh();
    } catch (e) {
      setError(e.message || "Something went wrong.");
      setPhase("error");
    }
  }, [refresh]);

  useEffect(() => { boot(); }, [boot]);

  // Pick up changes other admins made while this tab was in the background.
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === "visible" && phase === "signedIn") refresh().catch(() => {}); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [phase, refresh]);

  const logout = async () => { await hub.logout(); setPanel(null); setSession(null); setPhase("signedOut"); };

  if (phase === "loading") return <div className="min-h-screen flex items-center justify-center text-ink-3 text-sm">Loading…</div>;
  if (phase === "error") return <ErrorScreen message={error} onRetry={boot} />;
  if (phase === "setup") return <SetupScreen status={status} onDone={async () => { setStatus({ ...status, setupComplete: true }); await refresh(); notify("Setup complete. You're signed in as Super Admin."); }} />;
  if (phase === "signedOut" || !session) return <LoginScreen onLoggedIn={() => refresh()} />;

  const forcePassword = !!session.user.mustChangePassword;
  return (
    <div className="min-h-screen bg-subtle">
      {hub.mode === "local" && (
        <div className="bg-white border-b border-line text-center text-[13px] text-ink-2 px-4 py-2">
          Local preview: accounts are saved in this browser only, so other people won't see them.
        </div>
      )}
      <Header session={session}
        onChangePassword={() => setPanel("password")}
        onManageUsers={() => setPanel("users")}
        onManageRoles={() => setPanel("roles")}
        onLogout={logout} />
      <ToolsSection session={session} onRequestAccess={setRequestTool} />

      <ChangePasswordModal open={forcePassword || panel === "password"} forced={forcePassword} session={session}
        onClose={() => setPanel(null)}
        onDone={async () => { setPanel(null); notify("Your password was updated."); await refresh(); }} />
      {session.role.permissions?.manageUsers && (
        <UsersDrawer open={panel === "users"} session={session} roles={roles} onClose={() => setPanel(null)} onChanged={refresh} notify={notify} />
      )}
      {session.role.permissions?.manageRoles && (
        <RolesDrawer open={panel === "roles"} onClose={() => setPanel(null)} onChanged={refresh} notify={notify} />
      )}
      <RequestAccessModal tool={requestTool} session={session} onClose={() => setRequestTool(null)} />
      <Toast toast={toast} onDone={clearToast} />
    </div>
  );
}
