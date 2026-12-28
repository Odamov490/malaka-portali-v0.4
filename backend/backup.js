// Zaxira nusxa: node backup.js [papka]. Portal ishlab turganda ham xavfsiz.
import { DatabaseSync } from "node:sqlite"; import fs from "node:fs"; import path from "node:path";
const src = process.env.DB_FILE || path.join(import.meta.dirname, "data/portal.sqlite"), dir = process.argv[2] || path.join(import.meta.dirname, "backups");
if (!fs.existsSync(src)) { console.error("Baza topilmadi: " + src); process.exit(1); }
fs.mkdirSync(dir, { recursive: true });
const out = path.join(dir, `portal-${new Date().toISOString().replace(/[:.]/g, "-")}.sqlite`), db = new DatabaseSync(src);
db.prepare("VACUUM INTO ?").run(out); db.close();
const c = new DatabaseSync(out, { readOnly: true }), ok = c.prepare("PRAGMA integrity_check").get().integrity_check; c.close();
if (ok !== "ok") { console.error("Nusxa buzilgan: " + ok); process.exit(1); }
console.log("Zaxira nusxa: " + out);
