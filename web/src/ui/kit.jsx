/**
 * Shared UI kit: class presets, icons and primitives (Modal, Drawer, Field,
 * PasswordInput, Toast...). Styled with Dopamine 2.0 tokens defined in styles.css.
 */
import { useEffect, useRef, useState } from "react";
import { APP_NAME, BADGE_COLORS, MIN_PASSWORD_LENGTH } from "../../../shared/catalog.js";
import logoUrl from "../assets/tata-1mg-logo.png";

export const cx = (...c) => c.filter(Boolean).join(" ");

export const inputBase =
  "w-full rounded-lg border border-line-strong bg-white text-ink placeholder:text-ink-disabled focus:outline-none focus:border-ink focus:ring-2 focus:ring-coral/25 disabled:bg-subtle disabled:text-ink-3";
export const inputCls = cx(inputBase, "h-11 px-3 text-[15px]");

const btnBase =
  "inline-flex items-center justify-center gap-2 rounded-lg font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-coral/40 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap";
const BTN_VARIANT = {
  primary: "bg-coral text-white hover:bg-coral-press",
  secondary: "border border-line-strong bg-white text-ink hover:bg-subtle",
  ghost: "text-ink-2 hover:bg-subtle hover:text-ink",
  danger: "bg-error text-white hover:bg-error-press",
  dangerGhost: "text-error hover:bg-error-tint",
};
const BTN_SIZE = { lg: "h-11 px-5 text-[15px]", md: "h-10 px-4 text-sm", sm: "h-9 px-2.5 text-sm" };
export const button = (variant, size = "lg") => cx(btnBase, BTN_VARIANT[variant], BTN_SIZE[size]);
export const btn = {
  primary: button("primary"), secondary: button("secondary"), danger: button("danger"),
  ghost: button("ghost", "md"), smGhost: button("ghost", "sm"), smDanger: button("dangerGhost", "sm"),
};

export const passwordHint = `At least ${MIN_PASSWORD_LENGTH} characters, with a letter and a number.`;

export function generatePassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  const core = Array.from(bytes, (b) => chars[b % chars.length]).join("");
  return core.slice(0, 4) + "-" + core.slice(4, 7) + "4" + core.slice(7);
}

/* ---------- Icons (stroke-rounded, 24px grid) ---------- */
const Svg = ({ children, size = 20, className = "", strokeWidth = 1.75 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
    strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">{children}</svg>
);
export const Icon = {
  chart: (p) => <Svg {...p}><path d="M3 3v15a3 3 0 0 0 3 3h15" /><path d="M7 15v-3" /><path d="M11.5 15V8" /><path d="M16 15v-5" /><path d="M20.5 15V6" /></Svg>,
  search: (p) => <Svg {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></Svg>,
  sparkSearch: (p) => <Svg {...p}><circle cx="10.5" cy="10.5" r="7" /><path d="m20 20-4-4" /><path d="M10.5 7v7M7 10.5h7" /></Svg>,
  database: (p) => <Svg {...p}><ellipse cx="12" cy="5.5" rx="8" ry="3" /><path d="M4 5.5v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6" /><path d="M4 11.5v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6" /></Svg>,
  chat: (p) => <Svg {...p}><path d="M21 12a8.5 8.5 0 0 1-12.6 7.45L3 21l1.6-5A8.5 8.5 0 1 1 21 12Z" /><path d="M8.5 11h7M8.5 14.5h4" /></Svg>,
  lock: (p) => <Svg {...p}><rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /></Svg>,
  external: (p) => <Svg {...p}><path d="M14 4h6v6" /><path d="M20 4 11 13" /><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" /></Svg>,
  key: (p) => <Svg {...p}><circle cx="8" cy="15" r="4.5" /><path d="m11.2 11.8 8.8-8.8" /><path d="m17 6 2.5 2.5" /><path d="m14.5 8.5 2 2" /></Svg>,
  users: (p) => <Svg {...p}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8" /><path d="M18.5 14.2A6.5 6.5 0 0 1 21.5 20" /></Svg>,
  shield: (p) => <Svg {...p}><path d="M12 21s7.5-3.2 7.5-9.5V5.8L12 3 4.5 5.8v5.7C4.5 17.8 12 21 12 21Z" /><path d="m9 12 2 2 4-4" /></Svg>,
  logout: (p) => <Svg {...p}><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="M10 16.5 14.5 12 10 7.5" /><path d="M14.5 12H4" /></Svg>,
  eye: (p) => <Svg {...p}><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></Svg>,
  eyeOff: (p) => <Svg {...p}><path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-2.6 3.5" /><path d="M6.6 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /><path d="m3 3 18 18" /></Svg>,
  plus: (p) => <Svg {...p}><path d="M12 5v14M5 12h14" /></Svg>,
  trash: (p) => <Svg {...p}><path d="M4 7h16" /><path d="M10 11v6M14 11v6" /><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12" /><path d="M9 7V4.5h6V7" /></Svg>,
  pencil: (p) => <Svg {...p}><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" /></Svg>,
  close: (p) => <Svg {...p}><path d="M6 6l12 12M18 6 6 18" /></Svg>,
  menu: (p) => <Svg {...p}><path d="M4 7h16M4 12h16M4 17h16" /></Svg>,
  check: (p) => <Svg {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></Svg>,
  info: (p) => <Svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 11v5.5" /><path d="M12 7.6v.4" /></Svg>,
  mail: (p) => <Svg {...p}><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="m4 7 8 6 8-6" /></Svg>,
  copy: (p) => <Svg {...p}><rect x="8" y="8" width="12" height="12" rx="2.5" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></Svg>,
};
export const ToolIcon = { chart: Icon.chart, search: Icon.sparkSearch, database: Icon.database, chat: Icon.chat };

/* ---------- Primitives ---------- */
export function RoleBadge({ role, className = "" }) {
  if (!role) return null;
  const c = BADGE_COLORS[role.color] || BADGE_COLORS.slate;
  return (
    <span className={cx("inline-flex items-center h-6 px-2.5 rounded-full text-xs font-bold whitespace-nowrap", className)}
      style={{ color: c.fg, backgroundColor: c.bg }}>{role.name}</span>
  );
}

export function Field({ label, hint, children, htmlFor }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="block text-sm font-bold text-ink mb-1.5">{label}</label>
      {children}
      {hint && <p className="mt-1.5 text-[13px] text-ink-3">{hint}</p>}
    </div>
  );
}

export function PasswordInput({ id, value, onChange, autoComplete = "current-password", placeholder, autoFocus, mono = false }) {
  const [show, setShow] = useState(false);
  const EyeIcon = show ? Icon.eyeOff : Icon.eye;
  return (
    <div className="relative min-w-0 flex-1">
      <input id={id} type={show ? "text" : "password"} className={cx(inputBase, "h-11 pl-3 pr-11 text-[15px]", mono && "font-mono")} value={value}
        onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} placeholder={placeholder} autoFocus={autoFocus} />
      <button type="button" onClick={() => setShow((s) => !s)}
        className="absolute right-1 top-1 h-9 w-9 inline-flex items-center justify-center rounded-md text-ink-3 hover:text-ink hover:bg-subtle"
        aria-label={show ? "Hide password" : "Show password"}><EyeIcon size={18} /></button>
    </div>
  );
}

export function ErrorNote({ message }) {
  if (!message) return null;
  return (
    <div role="alert" className="flex gap-2 items-start rounded-lg bg-error-tint px-3 py-2.5 text-sm text-error">
      <Icon.info size={18} className="shrink-0 mt-px" /><span>{message}</span>
    </div>
  );
}

export function InfoNote({ children }) {
  return (
    <div className="flex gap-2 items-start rounded-lg bg-subtle px-3 py-2.5 text-sm text-ink-2">
      <Icon.info size={18} className="shrink-0 mt-px text-ink-3" /><div>{children}</div>
    </div>
  );
}

export function Checkbox({ checked, onChange, children, disabled }) {
  return (
    <label className={cx("flex items-start gap-2.5 text-sm text-ink", disabled ? "opacity-60" : "cursor-pointer")}>
      <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-[#ff5443]" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

/** Two or three mutually exclusive options shown as selectable rows. */
export function Choice({ name, value, onChange, options }) {
  return (
    <div className="rounded-xl border border-line divide-y divide-line" role="radiogroup">
      {options.map((o) => (
        <label key={o.value} className={cx("flex items-start gap-3 px-4 py-3", o.disabled ? "opacity-50" : "cursor-pointer hover:bg-subtle")}>
          <input type="radio" name={name} className="mt-1 h-4 w-4 accent-[#ff5443]" checked={value === o.value} disabled={o.disabled} onChange={() => onChange(o.value)} />
          <span className="min-w-0">
            <span className="block text-sm font-bold text-ink">{o.label}</span>
            {o.hint && <span className="block text-[13px] text-ink-3">{o.hint}</span>}
          </span>
        </label>
      ))}
    </div>
  );
}

export function useEscape(active, onEscape) {
  useEffect(() => {
    if (!active || !onEscape) return;
    const h = (e) => e.key === "Escape" && onEscape();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [active, onEscape]);
}

let idSeq = 0;
export function Modal({ open, title, description, onClose, children, footer, dismissible = true, width = "sm:max-w-md" }) {
  useEscape(open && dismissible, onClose);
  const titleId = useRef(`dlg-${++idSeq}`).current;
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4">
      <div className="absolute inset-0 bg-ink/40" onClick={dismissible ? onClose : undefined} />
      <div role="dialog" aria-modal="true" aria-labelledby={titleId}
        className={cx("relative w-full bg-white rounded-t-2xl sm:rounded-2xl shadow-l2 max-h-[92vh] flex flex-col", width)}>
        <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-3">
          <div>
            <h2 id={titleId} className="text-lg font-bold text-ink leading-7">{title}</h2>
            {description && <p className="mt-1 text-sm text-ink-2 leading-5">{description}</p>}
          </div>
          {dismissible && (
            <button onClick={onClose} className="-mr-2 -mt-1 h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-lg text-ink-3 hover:bg-subtle hover:text-ink" aria-label="Close">
              <Icon.close size={20} />
            </button>
          )}
        </div>
        <div className="px-5 pb-5 overflow-y-auto">{children}</div>
        {footer && <div className="px-5 py-4 border-t border-line flex flex-col-reverse sm:flex-row sm:justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}

export function Drawer({ open, title, description, onClose, children, actions }) {
  useEscape(open, onClose);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-ink/40" onClick={onClose} />
      <aside role="dialog" aria-modal="true" aria-label={title} className="relative h-full w-full sm:max-w-2xl bg-white shadow-l2 flex flex-col">
        <header className="px-5 sm:px-6 pt-5 pb-4 border-b border-line">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-ink leading-7">{title}</h2>
              {description && <p className="mt-1 text-sm text-ink-2">{description}</p>}
            </div>
            <button onClick={onClose} className="-mr-2 h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-lg text-ink-3 hover:bg-subtle hover:text-ink" aria-label="Close">
              <Icon.close size={20} />
            </button>
          </div>
          {actions && <div className="mt-4 flex flex-wrap gap-2">{actions}</div>}
        </header>
        <div className="flex-1 overflow-y-auto bg-subtle">{children}</div>
      </aside>
    </div>
  );
}

export function Toast({ toast, onDone }) {
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onDone, 3500);
    return () => clearTimeout(t);
  }, [toast, onDone]);
  if (!toast) return null;
  const isError = toast.kind === "error";
  return (
    <div className="fixed bottom-4 inset-x-4 sm:inset-x-auto sm:right-6 sm:bottom-6 z-[80] flex justify-center" role="status" aria-live="polite">
      <div className={cx("flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-bold shadow-l2 max-w-md", isError ? "bg-error text-white" : "bg-ink text-white")}>
        {isError ? <Icon.info size={18} /> : <Icon.check size={18} />}
        <span>{toast.message}</span>
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, title, description, confirmLabel, onConfirm, onClose, children }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { if (open) { setBusy(false); setError(""); } }, [open]);
  const run = async () => {
    setBusy(true); setError("");
    try { await onConfirm(); onClose(); } catch (e) { setError(e.message); setBusy(false); }
  };
  return (
    <Modal open={open} title={title} description={description} onClose={onClose}
      footer={<>
        <button className={btn.secondary} onClick={onClose}>Cancel</button>
        <button className={btn.danger} onClick={run} disabled={busy}>{busy ? "Working…" : confirmLabel}</button>
      </>}>
      {(children || error) && <div className="space-y-4">{children}<ErrorNote message={error} /></div>}
    </Modal>
  );
}

export function CopyButton({ text, label = "Copy", className }) {
  const [state, setState] = useState("idle");
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setState("done"); }
    catch { setState("failed"); }
    setTimeout(() => setState("idle"), 2000);
  };
  return (
    <button type="button" className={className || btn.secondary} onClick={copy}>
      <Icon.copy size={18} />{state === "done" ? "Copied" : state === "failed" ? "Copy blocked: select the text" : label}
    </button>
  );
}

/** Official Tata 1mg logo (web/src/assets/tata-1mg-logo.png) beside the app name. size: "md" (header) or "lg" (sign-in screens). */
export function Wordmark({ size = "md" }) {
  return (
    <div className="flex items-center gap-3 select-none">
      <img src={logoUrl} alt="Tata 1mg" width="320" height="132"
        className={cx("w-auto rounded-md", size === "lg" ? "h-12" : "h-9")} draggable="false" />
      <span className={cx("leading-none font-bold text-ink-2 pl-3 border-l border-line", size === "lg" ? "text-lg" : "text-[15px]")}>{APP_NAME}</span>
    </div>
  );
}
