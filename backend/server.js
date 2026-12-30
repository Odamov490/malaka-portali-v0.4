// Ishga tushirish: node server.js            (bo‘sh baza, administrator paroli konsolda ko‘rinadi)
//                  node server.js --demo     (namuna ma’lumotlar bilan, alohida bazada)
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createApp, AppError } from "./core/app.js";
import { seed, DEMO_PASSWORD } from "./core/seed.js";

const ROOT = import.meta.dirname, DEMO = process.argv.includes("--demo");
const PORT = Number(process.env.PORT || 8080), HOST = process.env.HOST || "127.0.0.1", SECURE = process.env.COOKIE_SECURE === "1";
const FILE = process.env.DB_FILE || path.join(ROOT, "data", DEMO ? "demo.sqlite" : "portal.sqlite");
fs.mkdirSync(path.dirname(FILE), { recursive: true });

const sql = new DatabaseSync(FILE);
sql.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
CREATE TABLE IF NOT EXISTS docs(coll TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY(coll,id));
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user TEXT NOT NULL, epoch INTEGER NOT NULL, expires INTEGER NOT NULL);`);
const q = { list: sql.prepare("SELECT json FROM docs WHERE coll=? ORDER BY rowid"), get: sql.prepare("SELECT json FROM docs WHERE coll=? AND id=?"), put: sql.prepare("INSERT INTO docs VALUES(?,?,?) ON CONFLICT(coll,id) DO UPDATE SET json=excluded.json"), del: sql.prepare("DELETE FROM docs WHERE coll=? AND id=?") };
const db = { list: c => q.list.all(c).map(r => JSON.parse(r.json)), get: (c, id) => { const r = q.get.get(c, id); return r ? JSON.parse(r.json) : undefined; }, put: (c, o) => { q.put.run(c, o.id, JSON.stringify(o)); return o; }, del: (c, id) => q.del.run(c, id) };
const tx = f => { sql.exec("BEGIN IMMEDIATE"); try { const r = f(); sql.exec("COMMIT"); return r; } catch (e) { sql.exec("ROLLBACK"); throw e; } };

const hash = p => { const s = crypto.randomBytes(16); return `${s.toString("hex")}:${crypto.scryptSync(p, s, 32).toString("hex")}`; };
const verify = (p, h) => { const [s, k] = h.split(":"); return crypto.timingSafeEqual(Buffer.from(k, "hex"), crypto.scryptSync(p, Buffer.from(s, "hex"), 32)); };
const sys = { now: () => Date.now(), id: () => crypto.randomBytes(8).toString("hex"), secret: () => crypto.randomBytes(9).toString("base64url"), random: () => crypto.randomInt(2 ** 32) / 2 ** 32, hash, verify };
const app = createApp(db, DEMO ? sys : { ...sys, seed }), DUMMY = hash("x");

if (!db.list("users").length) tx(() => {
  if (DEMO) { seed(db, sys); console.log(`Namuna hisoblar paroli: ${DEMO_PASSWORD}`); }
  else {
    const temp = sys.secret(), mail = (process.env.ADMIN_EMAIL || "admin@portal.local").toLowerCase();
    db.put("users", { id: sys.id(), email: mail, name: "Administrator", role: "director", pass: hash(temp), mustChange: true, at: new Date().toISOString() });
    console.log(`Birinchi kirish: ${mail}  vaqtinchalik parol: ${temp}`);
  }
});
tx(() => app.ensureOwner((process.env.ADMIN_EMAIL || "").trim().toLowerCase()));

const sha = t => crypto.createHash("sha256").update(t).digest("hex");
const cookie = (t, age) => `sid=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${SECURE ? "; Secure" : ""}`;
const session = req => {
  const t = /(?:^|;\s*)sid=([\w-]+)/.exec(req.headers.cookie || "")?.[1]; if (!t) return null;
  const s = sql.prepare("SELECT * FROM sessions WHERE token=? AND expires>?").get(sha(t), Date.now()); if (!s) return null;
  const u = db.get("users", s.user); return u && !u.disabled && (u.epoch || 0) === s.epoch ? { id: u.id, token: sha(t) } : null;
};
// Kirish urinishlari: 15 daqiqada email bo‘yicha 5 ta, manzil bo‘yicha 30 ta.
const tries = new Map();
const limited = (key, max) => { const t = Date.now(), a = (tries.get(key) || []).filter(x => t - x < 9e5); tries.set(key, a); return a.length >= max; };
const mark = key => tries.set(key, [...(tries.get(key) || []), Date.now()]);
setInterval(() => { for (const [k, a] of tries) if (!a.some(x => Date.now() - x < 9e5)) tries.delete(k); sql.prepare("DELETE FROM sessions WHERE expires<?").run(Date.now()); }, 6e5).unref();

const body = req => new Promise((ok, no) => { let n = 0; const c = []; req.on("data", b => { n += b.length; if (n > 1e6) { no(new AppError("So‘rov juda katta.", 413)); req.destroy(); } else c.push(b); }).on("end", () => { try { ok(JSON.parse(Buffer.concat(c).toString() || "{}")); } catch { no(new AppError("So‘rov noto‘g‘ri.")); } }).on("error", no); });
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8" };
// Fayl manziliga versiya qo‘shiladi (app.js?v=…): yangilanishdan keyin brauzer yoki Cloudflare keshidagi eski fayl yangisi bilan aralashmaydi.
const FRONT = path.join(ROOT, "../frontend"), VER = (h => { for (const f of [...fs.readdirSync(FRONT).sort().map(f => path.join(FRONT, f)), path.join(ROOT, "core/app.js"), path.join(ROOT, "core/stats.js")]) h.update(fs.readFileSync(f)); return h.digest("hex").slice(0, 10); })(crypto.createHash("sha256"));
const stamp = (s, ext) => ext === ".html" ? s.replace(/((?:href|src)="[\w./-]+\.(?:js|css))"/g, `$1?v=${VER}"`) : ext === ".js" ? s.replace(/^(import .* from "\.\/[\w./-]+\.js)"/gm, `$1?v=${VER}"`) : s;
const HEAD = { "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "same-origin", "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" };

const server = http.createServer(async (req, res) => {
  const send = (code, obj, h = {}) => { res.writeHead(code, { ...HEAD, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...h }); res.end(JSON.stringify(obj)); };
  try {
    const url = new URL(req.url, "http://x");
    if (url.pathname.startsWith("/api/")) {
      if (req.method !== "POST" || !/^application\/json/.test(req.headers["content-type"] || "")) return send(405, { error: "Faqat JSON so‘rov." });
      const action = url.pathname.slice(5), data = await body(req);
      const ip = (process.env.TRUST_PROXY === "1" && String(req.headers["x-forwarded-for"] || "").split(",").at(-1).trim()) || req.socket.remoteAddress;
      if (action === "login") {
        const mail = String(data.email || "").trim().toLowerCase();
        if (limited("m" + mail, 5) || limited("i" + ip, 30)) return send(429, { error: "Urinishlar soni oshdi. 15 daqiqadan keyin qayta kiring." });
        const u = db.list("users").find(x => x.email === mail);
        if (!verify(String(data.password || ""), u?.pass || DUMMY) || !u || u.disabled) { mark("m" + mail); mark("i" + ip); return send(401, { error: "Email yoki parol noto‘g‘ri." }); }
        tries.delete("m" + mail);
        const t = crypto.randomBytes(32).toString("base64url");
        sql.prepare("INSERT INTO sessions VALUES(?,?,?,?)").run(sha(t), u.id, u.epoch || 0, Date.now() + 432e5);
        tx(() => app.audit(u, "Tizimga kirdi", u.email));
        return send(200, { ok: true }, { "Set-Cookie": cookie(t, 43200) });
      }
      const s = session(req);
      if (action === "logout") { if (s) sql.prepare("DELETE FROM sessions WHERE token=?").run(s.token); return send(200, { ok: true }, { "Set-Cookie": cookie("", 0) }); }
      if (action === "register" || action === "ask") { if (limited("r" + ip, 10)) return send(429, { error: "Juda ko‘p so‘rov. Keyinroq urinib ko‘ring." }); mark("r" + ip); }
      const out = tx(() => app.call(s?.id, action, data, req.headers["x-view-as"]));
      if (action === "changePassword") sql.prepare("DELETE FROM sessions WHERE user=? AND token<>?").run(s.id, s.token);
      return send(200, out);
    }
    const name = url.pathname === "/" ? "/index.html" : url.pathname;
    if (name.startsWith("/img/")) {
      const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(db.get("images", name.slice(5))?.data || ""); if (!m) { res.writeHead(404, HEAD); return res.end("404"); }
      res.writeHead(200, { ...HEAD, "Content-Type": m[1], "Cache-Control": "public, max-age=31536000, immutable" }); return res.end(Buffer.from(m[2], "base64"));
    }
    const base = name.startsWith("/core/") ? ROOT : FRONT, file = path.join(base, path.normalize(name));
    const allowed = name.startsWith("/core/") ? ["/core/app.js", "/core/stats.js"].includes(name) : file.startsWith(base + path.sep);
    if (!allowed || !TYPES[path.extname(file)] || !fs.existsSync(file)) { res.writeHead(404, HEAD); return res.end("404"); }
    res.writeHead(200, { ...HEAD, "Content-Type": TYPES[path.extname(file)], "Cache-Control": "no-cache" }); res.end(stamp(fs.readFileSync(file, "utf8"), path.extname(file)));
  } catch (e) {
    if (!(e instanceof AppError)) console.error(new Date().toISOString(), req.url, e);
    if (!res.headersSent) send(e.status || 500, { error: e instanceof AppError ? e.message : "Serverda xatolik. Administratorga xabar bering." });
  }
});
server.listen(PORT, HOST, () => console.log(`Portal: http://${HOST}:${PORT}`));
