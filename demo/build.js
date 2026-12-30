// node demo/build.js — serversiz ko‘rish nusxasini demo/dist papkasiga yig‘adi.
import fs from "node:fs"; import path from "node:path";
const R = path.join(import.meta.dirname, ".."), D = path.join(import.meta.dirname, "dist");
fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(path.join(D, "core"), { recursive: true });
for (const f of ["app.js", "charts.js", "public.js", "art.js", "style.css", "tailwind.css"]) fs.copyFileSync(path.join(R, "frontend", f), path.join(D, f));
for (const f of ["app.js", "stats.js", "seed.js"]) fs.copyFileSync(path.join(R, "backend/core", f), path.join(D, "core", f));
fs.copyFileSync(path.join(import.meta.dirname, "demo.js"), path.join(D, "demo.js"));
fs.writeFileSync(path.join(D, "index.html"), fs.readFileSync(path.join(R, "frontend/index.html"), "utf8")
  .replace("</title>", `</title>\n<meta name="claude:search" content="Malaka tekshiruvi (proficiency testing) provayderi portalining ishlaydigan ko‘rish nusxasi. Rol tanlanadi: laboratoriya, koordinator, texnik rahbar, sifat menejeri, direktor. Ariza, namuna, natija, ISO 13528 baholash va hisobot bosqichlari namuna ma’lumotlarda ishlaydi.">`)
  .replace('<script type="module" src="app.js">', '<script type="module" src="demo.js"></script>\n<script type="module" src="app.js">'));
