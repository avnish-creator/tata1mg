/**
 * Shared catalog: the single source of truth for tools, starter roles and
 * constants. Imported by the backend (server/) and the frontend (web/).
 *
 * To add a tool: append an entry to DEFAULT_TOOLS. Roles with allTools: true
 * (Super Admin, Admin) get it automatically; the Super Admin can grant it to
 * other roles from "Manage roles".
 */

export const APP_NAME = "Team Hub";

/** The one account that holds the Super Admin role. It cannot be deleted or downgraded. */
export const SUPER_ADMIN_EMAIL = "avnish.ojha@1mg.com";
export const SUPER_ADMIN_NAME = "Avnish Ojha";

export const MIN_PASSWORD_LENGTH = 8;
export const SESSION_TTL_HOURS = 12;
export const DEFAULT_AUTO_JOIN_DOMAIN = "1mg.com";

export const DEFAULT_TOOLS = [
  {
    id: "quicksight",
    name: "QuickSight (Dataverse)",
    url: "https://ap-south-1.quicksight.aws.amazon.com/sn/account/dataverse-tata1mg/start/mystuff",
    category: "BI & Dashboards",
    description: "Governed business dashboards, KPIs, and scheduled reports.",
    icon: "chart",
    accent: { fg: "#065392", bg: "#e6f3ff" },
  },
  {
    id: "askwisdom",
    name: "AskWisdom",
    url: "https://1mg.askwisdom.ai/search",
    category: "AI Data Search",
    description: "Natural-language search for quick metric and data answers.",
    icon: "search",
    accent: { fg: "#6e2a79", bg: "#fbeefe" },
  },
  {
    id: "metabase",
    name: "Metabase Analytics",
    url: "https://metabase-analytics.1mg.com/",
    category: "SQL & Exploration",
    description: "Ad-hoc SQL queries, deep-dive exploration, and team charts.",
    icon: "database",
    accent: { fg: "#086e78", bg: "#e5fdff" },
  },
  {
    id: "claude",
    name: "Claude AI",
    url: "https://claude.ai/new",
    category: "AI Assistant",
    description: "AI workspace for SQL drafting, analysis, and documentation.",
    icon: "chat",
    accent: { fg: "#9d3004", bg: "#fff0ea" },
  },
];

/** Badge colours a role can use (Dopamine 2.0 ramps, AA contrast on their tint). */
export const BADGE_COLORS = {
  maroon: { label: "Maroon", fg: "#903e38", bg: "#fbe7e4" },
  coral: { label: "Sunrise", fg: "#9d3004", bg: "#fff0ea" },
  teal: { label: "Teal", fg: "#086e78", bg: "#e5fdff" },
  blue: { label: "Blue", fg: "#065392", bg: "#e6f3ff" },
  green: { label: "Green", fg: "#156437", bg: "#e4f6eb" },
  mauve: { label: "Mauve", fg: "#6e2a79", bg: "#fbeefe" },
  slate: { label: "Slate", fg: "#414752", bg: "#eef1f5" },
};

/**
 * Starter roles. They are written to storage once and are then editable by the
 * Super Admin (except the two system roles, whose name and tools are fixed).
 *   permissions.manageUsers -> add users, reset passwords, change roles, deactivate, delete
 *   permissions.manageRoles -> create, edit, delete roles; team password settings
 *   system: true            -> cannot be renamed, re-scoped or deleted
 *   allTools: true          -> every tool in DEFAULT_TOOLS, including future ones
 */
export const DEFAULT_ROLES = [
  {
    id: "super_admin",
    name: "Super Admin",
    description: "Full access to every tool, user and role. Reserved for one account.",
    color: "maroon",
    system: true,
    allTools: true,
    tools: [],
    permissions: { manageUsers: true, manageRoles: true },
  },
  {
    id: "admin",
    name: "Admin",
    description: "Full tool access. Manages users and passwords, but not roles.",
    color: "teal",
    system: true,
    allTools: true,
    tools: [],
    permissions: { manageUsers: true, manageRoles: false },
  },
  {
    id: "builder",
    name: "Builder",
    description: "Builds dashboards, queries and analyses across all tools.",
    color: "blue",
    system: false,
    allTools: false,
    tools: ["quicksight", "askwisdom", "metabase", "claude"],
    permissions: { manageUsers: false, manageRoles: false },
  },
  {
    id: "viewer",
    name: "Viewer",
    description: "Reads governed dashboards and asks quick data questions.",
    color: "slate",
    system: false,
    allTools: false,
    tools: ["quicksight", "askwisdom"],
    permissions: { manageUsers: false, manageRoles: false },
  },
];
