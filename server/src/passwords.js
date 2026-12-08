/**
 * Password hashing with scrypt (Node built-in). Stored format:
 *   scrypt$<N>$<r>$<p>$<salt b64>$<hash b64>
 * Parameters are stored with each hash, so they can be raised later without
 * breaking existing passwords.
 */
import crypto from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(crypto.scrypt);
const PARAMS = { N: 32768, r: 8, p: 1 };
const KEYLEN = 64;

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const { N, r, p } = PARAMS;
  const hash = await scrypt(String(password), salt, KEYLEN, { N, r, p, maxmem: 128 * N * r * 2 });
  return `scrypt$${N}$${r}$${p}$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export async function verifyPassword(password, stored) {
  if (!stored || typeof stored !== "string") return false;
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, n, r, p, saltB64, hashB64] = parts;
  const N = Number(n), R = Number(r), P = Number(p);
  const expected = Buffer.from(hashB64, "base64");
  const actual = await scrypt(String(password), Buffer.from(saltB64, "base64"), expected.length, { N, r: R, p: P, maxmem: 128 * N * R * 2 });
  return crypto.timingSafeEqual(expected, actual);
}

/** A hash to verify against when the email is unknown, so timing doesn't reveal which emails exist. */
let dummy = null;
export async function dummyVerify(password) {
  if (!dummy) dummy = await hashPassword("dummy-password-1");
  await verifyPassword(password, dummy);
  return false;
}

export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString("base64url");
export const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");
export const newId = (prefix) => `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
