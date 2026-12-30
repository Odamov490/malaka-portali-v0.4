// Ko‘rish nusxasi: server o‘rniga shu mantiq brauzer xotirasida ishlaydi.
import { createApp } from "./core/app.js";
import { seed, DEMO_USERS } from "./core/seed.js";
const M = {}, c = x => x === undefined ? undefined : structuredClone(x);
const db = { list: k => Object.values(M[k] || {}).map(c), get: (k, i) => c(M[k]?.[i]), put: (k, o) => { (M[k] ??= {})[o.id] = c(o); return o; }, del: (k, i) => { delete M[k]?.[i]; } };
const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(16).padStart(2, "0")).join("");
const sys = { inlineImages: true, now: () => Date.now(), id: rid, secret: rid, random: Math.random, hash: p => p, verify: (p, h) => p === h };
const app = createApp(db, sys); seed(db, sys);
const byMail = m => db.list("users").find(u => u.email === m);
let uid = null;
window.PORTAL_DEMO = {
  as: role => { uid = role ? byMail(DEMO_USERS[role]).id : null; },
  call: async (a, d) => {
    if (a === "logout") { uid = null; return {}; }
    if (a === "login") { const u = byMail(String(d.email).trim().toLowerCase()); if (!u || u.disabled || u.pass !== d.password) throw new Error("Email yoki parol noto‘g‘ri."); uid = u.id; return {}; }
    return c(app.call(uid, a, c(d)));
  },
};
