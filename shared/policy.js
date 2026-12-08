/**
 * Pure business rules shared by the backend and the browser-only build.
 * Nothing here touches storage; callers pass in what the rule needs.
 */
import { BADGE_COLORS, DEFAULT_TOOLS, MIN_PASSWORD_LENGTH, SUPER_ADMIN_EMAIL } from "./catalog.js";

export class HubError extends Error {
  /** @param {string} message user-facing sentence  @param {number} status HTTP status */
  constructor(message, status = 400) {
    super(message);
    this.name = "HubError";
    this.status = status;
  }
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const normEmail = (email) => String(email || "").trim().toLowerCase();
export const isSuperAdminEmail = (email) => normEmail(email) === SUPER_ADMIN_EMAIL;
export const emailDomain = (email) => normEmail(email).split("@")[1] || "";
export const toolIds = () => DEFAULT_TOOLS.map((t) => t.id);

export function validatePassword(pw) {
  if (!pw || pw.length < MIN_PASSWORD_LENGTH) throw new HubError(`Use at least ${MIN_PASSWORD_LENGTH} characters for the password.`);
  if (pw.length > 200) throw new HubError("Use a password shorter than 200 characters.");
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) throw new HubError("Use at least one letter and one number in the password.");
}

export function validateEmail(email) {
  const e = normEmail(email);
  if (!EMAIL_RE.test(e) || e.length > 254) throw new HubError("Enter a valid email address.");
  return e;
}

export function validateDomain(domain) {
  const d = String(domain || "").trim().toLowerCase().replace(/^@/, "");
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)) throw new HubError("Enter a domain such as 1mg.com.");
  return d;
}

/** Tool ids a role can open. allTools roles always get every current tool. */
export function toolIdsForRole(role) {
  if (!role) return [];
  if (role.allTools) return toolIds();
  return (role.tools || []).filter((id) => toolIds().includes(id));
}

/** "priya.sharma@1mg.com" -> "Priya Sharma" (used for auto-joined accounts). */
export function nameFromEmail(email) {
  const local = normEmail(email).split("@")[0] || "Team member";
  return local.split(/[._-]+/).filter(Boolean).map((p) => p[0].toUpperCase() + p.slice(1)).join(" ") || "Team member";
}

/** Normalises role form input; system roles keep their name and tools. */
export function cleanRoleInput(input, existing) {
  const name = String(input.name ?? existing?.name ?? "").trim();
  if (!existing?.system && !name) throw new HubError("Enter a role name.");
  if (name.length > 40) throw new HubError("Use a role name of 40 characters or fewer.");
  const description = String(input.description ?? "").trim().slice(0, 160);
  const color = BADGE_COLORS[input.color] ? input.color : existing?.color || "slate";
  const tools = Array.isArray(input.tools) ? [...new Set(input.tools.filter((id) => toolIds().includes(id)))] : existing?.tools || [];
  return { name, description, color, tools };
}

/** Super Admin role can never be handed out; the role must exist. */
export function assertAssignableRole(roleId, roles) {
  if (roleId === "super_admin") throw new HubError("The Super Admin role can't be assigned.");
  if (!roles.some((r) => r.id === roleId)) throw new HubError("Choose a valid role.");
}

/** Guards shared by every change an Admin makes to another account. */
export function assertCanChangeUser(actor, target, action) {
  if (!target) throw new HubError("That user no longer exists.", 404);
  if (isSuperAdminEmail(target.email)) {
    const msg = {
      role: "The Super Admin's role can't be changed.",
      active: "The Super Admin account can't be deactivated.",
      delete: "The Super Admin account can't be deleted.",
      password: "Only the Super Admin can change the Super Admin's password.",
    }[action];
    throw new HubError(msg, 403);
  }
  if (target.id === actor.id && action !== "role") {
    const msg = {
      active: "You can't deactivate your own account.",
      delete: "You can't delete your own account.",
      password: "Use Change password to update your own password.",
    }[action];
    throw new HubError(msg, 403);
  }
}
