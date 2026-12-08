/**
 * Signed-in home: header with account actions, and the tool grid.
 */
import { useMemo, useState } from "react";
import { DEFAULT_TOOLS } from "../../../shared/catalog.js";
import { Icon, RoleBadge, ToolIcon, btn, button, cx, inputBase, useEscape } from "../ui/kit.jsx";
import { Wordmark } from "../ui/kit.jsx";

export function Header({ session, onChangePassword, onManageUsers, onManageRoles, onLogout }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const items = [
    session.role.permissions?.manageUsers && { key: "users", label: "Manage users", icon: Icon.users, onClick: onManageUsers },
    session.role.permissions?.manageRoles && { key: "roles", label: "Manage roles", icon: Icon.shield, onClick: onManageRoles },
    { key: "pw", label: "Change password", icon: Icon.key, onClick: onChangePassword },
    { key: "out", label: "Log out", icon: Icon.logout, onClick: onLogout },
  ].filter(Boolean);
  useEscape(menuOpen, () => setMenuOpen(false));

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-line">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Wordmark />
        <div className="hidden lg:flex items-center gap-1">
          <div className="flex items-center gap-2 pr-3 mr-1 border-r border-line">
            <span className="text-sm text-ink-2 max-w-[220px] truncate" title={session.user.email}>{session.user.email}</span>
            <RoleBadge role={session.role} />
          </div>
          {items.map((it) => (
            <button key={it.key} className={btn.ghost} onClick={it.onClick}><it.icon size={18} /><span className="text-sm">{it.label}</span></button>
          ))}
        </div>
        <div className="lg:hidden relative">
          <button className={button("secondary", "md")} onClick={() => setMenuOpen((o) => !o)} aria-expanded={menuOpen} aria-haspopup="menu">
            <Icon.menu size={18} /><span className="text-sm">Account</span>
          </button>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
              <div role="menu" className="absolute right-0 mt-2 z-50 w-72 bg-white rounded-xl shadow-l2 border border-line overflow-hidden">
                <div className="px-4 py-3 border-b border-line">
                  <p className="text-sm font-bold text-ink truncate">{session.user.name}</p>
                  <p className="text-sm text-ink-2 truncate">{session.user.email}</p>
                  <RoleBadge role={session.role} className="mt-2" />
                </div>
                <div className="py-1">
                  {items.map((it) => (
                    <button key={it.key} role="menuitem" onClick={() => { setMenuOpen(false); it.onClick(); }}
                      className="w-full flex items-center gap-3 px-4 h-11 text-[15px] text-ink hover:bg-subtle text-left">
                      <it.icon size={18} className="text-ink-3" />{it.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

function ToolCard({ tool, available, onRequestAccess }) {
  const TIcon = ToolIcon[tool.icon] || Icon.chart;
  return (
    <article className={cx("bg-white rounded-xl shadow-l1 p-5 sm:p-6 flex flex-col transition-shadow", available && "hover:shadow-l2")}>
      <div className="flex items-start gap-3">
        <span className={cx("h-11 w-11 shrink-0 rounded-lg inline-flex items-center justify-center", !available && "opacity-60")}
          style={{ color: tool.accent.fg, backgroundColor: tool.accent.bg }}><TIcon size={22} /></span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className={cx("text-lg font-bold leading-7", available ? "text-ink" : "text-ink-2")}>{tool.name}</h3>
            {!available && (
              <span className="inline-flex items-center gap-1 h-6 px-2 rounded-full bg-subtle text-ink-2 text-xs font-bold whitespace-nowrap mt-0.5">
                <Icon.lock size={13} strokeWidth={2} />Access restricted
              </span>
            )}
          </div>
          <span className="inline-block mt-1 text-xs font-bold text-teal bg-teal-tint rounded-md px-2 py-0.5">{tool.category}</span>
        </div>
      </div>
      <p className={cx("mt-4 text-[15px] leading-6 flex-1", available ? "text-ink-2" : "text-ink-3")}>{tool.description}</p>
      <div className="mt-5 pt-4 border-t border-line flex items-center justify-between gap-3">
        {available ? (
          <>
            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-success"><span className="h-2 w-2 rounded-full bg-success" />Available</span>
            <a href={tool.url} target="_blank" rel="noopener noreferrer" className={button("primary", "md")} aria-label={`Open ${tool.name} in a new tab`}>
              Open tool <Icon.external size={16} />
            </a>
          </>
        ) : (
          <>
            <span className="text-sm text-ink-3">Not included in your role</span>
            <button className={button("secondary", "md")} onClick={() => onRequestAccess(tool)}>Request access</button>
          </>
        )}
      </div>
    </article>
  );
}

export function ToolsSection({ session, onRequestAccess }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const categories = useMemo(() => ["All", ...new Set(DEFAULT_TOOLS.map((t) => t.category))], []);
  const allowed = new Set(session.toolIds);
  const q = query.trim().toLowerCase();
  const tools = DEFAULT_TOOLS
    .filter((t) => category === "All" || t.category === category)
    .filter((t) => !q || [t.name, t.category, t.description].some((s) => s.toLowerCase().includes(q)))
    .sort((a, b) => Number(allowed.has(b.id)) - Number(allowed.has(a.id)));
  const count = DEFAULT_TOOLS.filter((t) => allowed.has(t.id)).length;

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <h1 className="text-2xl sm:text-[28px] font-bold text-ink leading-9">Hi {session.user.name.split(" ")[0]}, here are your tools</h1>
      <p className="mt-1 text-[15px] text-ink-2 leading-6">Your {session.role.name} role can open {count} of {DEFAULT_TOOLS.length} tools. Each one opens in a new tab.</p>

      <div className="mt-6 flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative md:w-80">
          <Icon.search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search tools"
            className={cx(inputBase, "h-11 pl-10 pr-3 text-[15px]")} aria-label="Search tools" />
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1 md:pb-0 -mx-4 px-4 md:mx-0 md:px-0" role="group" aria-label="Filter by category">
          {categories.map((c) => (
            <button key={c} onClick={() => setCategory(c)} aria-pressed={category === c}
              className={cx("h-9 px-3.5 rounded-full text-sm font-bold whitespace-nowrap border transition-colors",
                category === c ? "border-coral bg-white text-ink" : "border-line bg-white text-ink-2 hover:border-line-strong")}>{c}</button>
          ))}
        </div>
      </div>

      {tools.length === 0 ? (
        <div className="mt-6 bg-white rounded-xl shadow-l1 px-6 py-12 text-center">
          <h2 className="text-lg font-bold text-ink">No tools match "{query}"</h2>
          <p className="mt-1 text-[15px] text-ink-2">Try another name or clear the category filter.</p>
          <button className={cx(btn.secondary, "mt-4")} onClick={() => { setQuery(""); setCategory("All"); }}>Clear filters</button>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {tools.map((t) => <ToolCard key={t.id} tool={t} available={allowed.has(t.id)} onRequestAccess={onRequestAccess} />)}
        </div>
      )}
      <p className="mt-10 text-[13px] text-ink-3">Need a different tool or role? Ask an Admin to update your access.</p>
    </main>
  );
}
