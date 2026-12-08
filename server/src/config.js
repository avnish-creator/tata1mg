import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(here, "../..");

const bool = (v, d) => (v == null || v === "" ? d : /^(1|true|yes)$/i.test(v));

export const config = {
  port: Number(process.env.PORT || 8080),
  host: process.env.HOST || "0.0.0.0",
  isProd: process.env.NODE_ENV === "production",
  /** SQLite file. Mount a persistent volume here in production. */
  dbPath: process.env.DB_PATH || path.join(ROOT_DIR, "data", "hub.sqlite"),
  /** Built frontend served by the backend in production (npm run build). */
  staticDir: process.env.STATIC_DIR || path.join(ROOT_DIR, "web", "dist"),
  /** Send cookies with the Secure flag. Defaults on in production (needs HTTPS). */
  secureCookies: bool(process.env.SECURE_COOKIES, process.env.NODE_ENV === "production"),
  /**
   * Optional one-time token required for first-run setup. Set it when the
   * server is reachable by others before the Super Admin has finished setup.
   */
  setupToken: process.env.SETUP_TOKEN || "",
  /** Set when running behind a reverse proxy so client IPs come from X-Forwarded-For. */
  trustProxy: bool(process.env.TRUST_PROXY, false),
};
