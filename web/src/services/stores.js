/**
 * Key-value document stores for browserService.js. Both expose:
 *   get(collection, id, {fresh}) -> object | null
 *   list(collection, {fresh})    -> object[]
 *   put(collection, id, object)
 *   remove(collection, id)
 */
import { HubError } from "../../../shared/policy.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Resolves window.claude when the page runs as a claude.ai artifact, else null. */
export async function waitForClaude(timeoutMs = 1500) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (typeof window !== "undefined" && window.claude && typeof window.claude.use === "function") return window.claude;
    await sleep(50);
  }
  return null;
}

const saveError = (e) => {
  console.error(e);
  return new HubError("Couldn't save the change. You may only have view access to this page: ask the hub owner to give you edit access.", 403);
};

/** claude.ai artifact database: shared by everyone who opens the page. */
export function createClaudeDbStore(db) {
  // A cached "not found" can be stale; read again before trusting it.
  async function freshDoc(path, fresh) {
    for (let attempt = 0; attempt < (fresh ? 4 : 1); attempt++) {
      const snap = await db.doc(path).get();
      if (snap.exists || !snap.metadata?.fromCache) return snap;
      await sleep(600);
    }
    return db.doc(path).get();
  }
  return {
    async get(coll, id, { fresh = false } = {}) {
      const snap = await freshDoc(`${coll}/${id}`, fresh);
      return snap.exists ? { ...snap.data() } : null;
    },
    async list(coll, { fresh = false } = {}) {
      let snap = await db.collection(coll).get();
      for (let i = 0; fresh && i < 3 && snap.docs.length === 0 && snap.metadata?.fromCache; i++) {
        await sleep(600);
        snap = await db.collection(coll).get();
      }
      return snap.docs.map((d) => ({ ...d.data() }));
    },
    async put(coll, id, obj) {
      try { await db.doc(`${coll}/${id}`).set(JSON.parse(JSON.stringify(obj))); }
      catch (e) { throw saveError(e); }
    },
    async remove(coll, id) {
      try { await db.doc(`${coll}/${id}`).delete(); }
      catch (e) { throw saveError(e); }
    },
  };
}

/** localStorage (falls back to memory if blocked): this browser only. */
export function createLocalStore(prefix = "tata1mg.hub.v2") {
  const memory = {};
  let ls = null;
  try { localStorage.setItem(`${prefix}.probe`, "1"); localStorage.removeItem(`${prefix}.probe`); ls = localStorage; } catch { ls = null; }
  const key = (coll) => `${prefix}.${coll}`;
  const read = (coll) => {
    try { return JSON.parse((ls ? ls.getItem(key(coll)) : memory[key(coll)]) || "{}"); } catch { return {}; }
  };
  const write = (coll, map) => {
    const raw = JSON.stringify(map);
    try { if (ls) ls.setItem(key(coll), raw); else memory[key(coll)] = raw; } catch { memory[key(coll)] = raw; }
  };
  return {
    async get(coll, id) { const v = read(coll)[id]; return v ? { ...v } : null; },
    async list(coll) { return Object.values(read(coll)).map((v) => ({ ...v })); },
    async put(coll, id, obj) { const m = read(coll); m[id] = JSON.parse(JSON.stringify(obj)); write(coll, m); },
    async remove(coll, id) { const m = read(coll); delete m[id]; write(coll, m); },
  };
}
