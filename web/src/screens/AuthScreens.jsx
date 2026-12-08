/**
 * Screens shown before sign-in: first-run setup, sign-in, and an error state.
 */
import { useState } from "react";
import { DEFAULT_AUTO_JOIN_DOMAIN, DEFAULT_ROLES } from "../../../shared/catalog.js";
import { hub } from "@hub-service";
import { Checkbox, ErrorNote, Field, InfoNote, PasswordInput, Wordmark, btn, cx, inputBase, inputCls, passwordHint } from "../ui/kit.jsx";

function AuthFrame({ children, footnote, wide }) {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-4 py-10">
      <div className={cx("w-full", wide ? "max-w-[480px]" : "max-w-[400px]")}>
        <div className="flex justify-center mb-8"><Wordmark size="lg" /></div>
        <div className="bg-white rounded-2xl shadow-l1 px-6 py-7 sm:px-8 sm:py-8">{children}</div>
        {footnote && <p className="mt-5 text-center text-[13px] text-ink-3 leading-5">{footnote}</p>}
      </div>
    </main>
  );
}

export function SetupScreen({ status, onDone }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [useTeam, setUseTeam] = useState(true);
  const [teamPassword, setTeamPassword] = useState("");
  const [teamConfirm, setTeamConfirm] = useState("");
  const [autoJoin, setAutoJoin] = useState(true);
  const [domain, setDomain] = useState(DEFAULT_AUTO_JOIN_DOMAIN);
  const [roleId, setRoleId] = useState("viewer");
  const [setupToken, setSetupToken] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!status.canRunSetup) {
    return (
      <AuthFrame>
        <h1 className="text-2xl font-bold text-ink leading-8">The hub isn't set up yet</h1>
        <p className="mt-2 text-[15px] text-ink-2 leading-6">
          The Super Admin ({status.superAdminEmail}) needs to open this page first and set a password. Try again once they've done that.
        </p>
      </AuthFrame>
    );
  }

  const submit = async (e) => {
    e.preventDefault();
    if (password !== confirm) return setError("Your two passwords don't match.");
    if (useTeam && teamPassword !== teamConfirm) return setError("The two team passwords don't match.");
    setBusy(true); setError("");
    try {
      const session = await hub.runSetup({
        password,
        teamPassword: useTeam ? teamPassword : undefined,
        autoJoin: { enabled: useTeam && autoJoin, domain, roleId },
        setupToken: setupToken || undefined,
      });
      onDone(session);
    } catch (err) { setError(err.message); setBusy(false); }
  };

  return (
    <AuthFrame wide footnote="You can change all of this later from Manage users.">
      <h1 className="text-2xl font-bold text-ink leading-8">Set up the Team Hub</h1>
      <p className="mt-1 text-[15px] text-ink-2 leading-6">
        This runs once. You'll sign in as the Super Admin, <span className="font-bold text-ink">{status.superAdminEmail}</span>.
      </p>
      <form onSubmit={submit} className="mt-6 space-y-5" noValidate>
        {status.setupTokenRequired && (
          <Field label="Setup code" htmlFor="su-token" hint="Your server administrator set this in SETUP_TOKEN.">
            <input id="su-token" className={inputCls} value={setupToken} onChange={(e) => setSetupToken(e.target.value)} autoComplete="off" />
          </Field>
        )}
        <section className="space-y-4">
          <h2 className="text-base font-bold text-ink">Your password</h2>
          <Field label="Password" htmlFor="su-pw" hint={passwordHint}>
            <PasswordInput id="su-pw" value={password} onChange={setPassword} autoComplete="new-password" autoFocus />
          </Field>
          <Field label="Confirm password" htmlFor="su-pw2">
            <PasswordInput id="su-pw2" value={confirm} onChange={setConfirm} autoComplete="new-password" />
          </Field>
        </section>

        <section className="space-y-4 pt-5 border-t border-line">
          <div>
            <h2 className="text-base font-bold text-ink">Team password</h2>
            <p className="mt-1 text-sm text-ink-2 leading-5">One password you share with your team. Each person signs in with their own work email and this password.</p>
          </div>
          <Checkbox checked={useTeam} onChange={setUseTeam}>Create a team password</Checkbox>
          {useTeam && (
            <>
              <Field label="Team password" htmlFor="su-team" hint="Use a different password from your own.">
                <PasswordInput id="su-team" value={teamPassword} onChange={setTeamPassword} autoComplete="new-password" />
              </Field>
              <Field label="Confirm team password" htmlFor="su-team2">
                <PasswordInput id="su-team2" value={teamConfirm} onChange={setTeamConfirm} autoComplete="new-password" />
              </Field>
              <Checkbox checked={autoJoin} onChange={setAutoJoin}>
                Let anyone with a work email on this domain sign in with the team password, without being added first
              </Checkbox>
              {autoJoin && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label="Email domain" htmlFor="su-domain">
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-3">@</span>
                      <input id="su-domain" className={cx(inputBase, "h-11 pl-7 pr-3 text-[15px]")} value={domain} onChange={(e) => setDomain(e.target.value)} />
                    </div>
                  </Field>
                  <Field label="They join as" htmlFor="su-role">
                    <select id="su-role" className={inputCls} value={roleId} onChange={(e) => setRoleId(e.target.value)}>
                      {DEFAULT_ROLES.filter((r) => r.id !== "super_admin").map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                    </select>
                  </Field>
                </div>
              )}
            </>
          )}
        </section>
        {status.mode === "local" && (
          <InfoNote>This copy is a local preview, so accounts are saved in this browser only. Use the hosted link or the server version to share it with your team.</InfoNote>
        )}
        <ErrorNote message={error} />
        <button type="submit" className={cx(btn.primary, "w-full")} disabled={busy || !password || !confirm || (useTeam && (!teamPassword || !teamConfirm))}>
          {busy ? "Setting up…" : "Finish setup"}
        </button>
      </form>
    </AuthFrame>
  );
}

export function LoginScreen({ onLoggedIn }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError("");
    try { onLoggedIn(await hub.login(email, password)); }
    catch (err) { setError(err.message); setBusy(false); }
  };

  return (
    <AuthFrame footnote={<>Forgot your password? Ask an Admin to reset it.<br />For internal use by Tata 1mg teams only.</>}>
      <h1 className="text-2xl font-bold text-ink leading-8">Sign in</h1>
      <p className="mt-1 text-[15px] text-ink-2 leading-6">Use your work email and the password your Admin shared with you.</p>
      <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
        <Field label="Work email" htmlFor="login-email">
          <input id="login-email" type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)}
            autoComplete="username" placeholder="name@1mg.com" autoFocus />
        </Field>
        <Field label="Password" htmlFor="login-password">
          <PasswordInput id="login-password" value={password} onChange={setPassword} />
        </Field>
        <ErrorNote message={error} />
        <button type="submit" className={cx(btn.primary, "w-full")} disabled={busy || !email || !password}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </AuthFrame>
  );
}

export function ErrorScreen({ message, onRetry }) {
  return (
    <AuthFrame>
      <h1 className="text-xl font-bold text-ink leading-7">The hub couldn't load</h1>
      <p className="mt-2 text-[15px] text-ink-2 leading-6">{message}</p>
      <button className={cx(btn.secondary, "mt-5")} onClick={onRetry}>Try again</button>
    </AuthFrame>
  );
}
