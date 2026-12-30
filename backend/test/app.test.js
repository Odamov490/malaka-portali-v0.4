import test from "node:test"; import assert from "node:assert/strict";
import { createApp, addWorkdays, localDate, parseNum } from "../core/app.js";
const D = 864e5;
function setup() {
  const M = {}, c = structuredClone; let n = 0, T = Date.parse("2026-03-02T06:00:00Z");
  const db = { list: k => Object.values(M[k] || {}).map(x => c(x)), get: (k, i) => M[k]?.[i] && c(M[k][i]), put: (k, o) => { (M[k] ??= {})[o.id] = c(o); return o; } };
  const app = createApp(db, { now: () => T, id: () => "i" + n++, secret: () => "vaqtinchalik", random: Math.random, hash: p => "h" + p, verify: (p, h) => h === "h" + p });
  for (const r of ["coordinator", "tech", "quality", "director"]) db.put("users", { id: r, email: r + "@x.uz", name: r, role: r, pass: "hx", ...(r === "director" ? { owner: true } : {}) });
  const lab = i => { app.call(null, "register", { org: "Org" + i, stir: "300000000", lab: "Lab", region: "R", address: "A", contact: "Shaxs" + i, phone: "1", email: `l${i}@x.uz`, password: "0123456789", agree: true }); const u = db.list("users").find(u => u.email === `l${i}@x.uz`); return u; };
  const day = d => localDate(Date.parse("2026-03-02T06:00:00Z") + d * D);
  return { app, db, lab, day, go: d => { T = Date.parse("2026-03-02T06:00:00Z") + d * D; }, C: (a, d) => app.call("coordinator", a, d) };
}
const no = (f, re) => assert.throws(f, e => re.test(e.message));
const PROG = { code: "P", title: "T", field: "F", matrix: "M", objective: "O", criteria: "C", assigned: "A", evaluation: "E", confidentiality: "K", active: true, analytes: [{ name: "pH", unit: "pH", decimals: 2 }] };

test("To‘liq raund: ariza, namuna, natija, baholash, tasdiq, hisobot, tuzatish, shikoyat", () => {
  const { app, db, lab, day, go, C } = setup(), L = [1, 2, 3, 4].map(lab);
  C("saveProgram", PROG); const p = db.list("programs")[0];
  const { id } = C("saveRound", { programId: p.id, code: "R1", regOpen: day(0), regClose: day(5), ship: day(6), deadline: day(20), report: day(30), instruction: "Yo‘riqnoma", announced: true });
  no(() => app.call(L[0].id, "apply", { roundId: id }), /tasdiqlanmagan/);
  for (const l of L) C("decideLab", { id: l.orgId, accept: true });
  no(() => app.call(L[0].id, "apply", { roundId: id }), /yopilgan/);
  assert.match(C("moveStage", { id }).warn[0], /21/); C("moveStage", { id, confirm: true });
  for (const l of L) app.call(l.id, "apply", { roundId: id });
  no(() => app.call(L[0].id, "apply", { roundId: id }), /arizangiz bor/);

  const ap = db.list("apps"); ap.slice(0, 3).forEach(a => C("decideApp", { id: a.id, accept: true })); no(() => C("moveStage", { id }), /Ko‘rib chiqilmagan/); C("decideApp", { id: ap[3].id, reason: "Joy yo‘q" });
  no(() => C("ship", { id: ap[0].id, sample: "x" }), /bosqichi emas/);
  const codes = db.list("apps").map(a => a.code).filter(Boolean); assert.equal(new Set(codes).size, 3);
  C("moveStage", { id }); ap.slice(0, 3).forEach((a, i) => C("ship", { id: a.id, sample: "N" + i })); C("moveStage", { id, confirm: true });

  const an = db.get("rounds", id).analytes[0].id, save = (i, raw, x = {}) => app.call(L[i].id, "saveResults", { appId: ap[i].id, submit: true, analyst: "S", testedAt: day(1), values: { [an]: { raw, U: "0,1", k: "2", method: "ISO" } }, ...x });
  no(() => save(0, "yetti"), /son/); no(() => app.call(L[0].id, "saveResults", { appId: ap[1].id, submit: true, values: {} }), /Ruxsat/); no(() => app.call(L[3].id, "labRound", { id }), /ishtirokchisi emas/);
  save(0, "7,00"); save(1, "7.10"); no(() => save(0, "7,02"), /sababi/); save(0, "7,02", { reason: "Xato yozilgan" });
  assert.equal(db.get("results", ap[0].id).history[0].values[an].raw, "7,00");
  // Muddatgacha provayder ham natijani ko‘rmaydi, texnik rahbar esa nomni umuman ko‘rmaydi
  assert.deepEqual(C("round", { id }).results, []); const t = JSON.stringify(app.call("tech", "round", { id })); assert.ok(!/Org\d|Shaxs\d/.test(t) && !t.includes(L[0].orgId));
  no(() => C("moveStage", { id }), /muddati/); go(20); save(2, "6,95"); go(21); no(() => save(2, "7"), /yopiq/);
  C("moveStage", { id, confirm: true }); no(() => app.call(L[0].id, "report", { id }), /ochiq emas/);
  const cfg = { [an]: { xptMethod: "crm", xpt: "7", uxpt: "0,01", sigmaMethod: "prescribed", sigma: "0,05", scoreType: "auto" } };
  const e = C("evaluate", { id, cfg }); assert.equal(e.analytes[0].rows.find(r => r.raw === "7.10").score.toFixed(6), "2.000000");
  no(() => app.call("tech", "approve", { id, ok: true }), /yuborilgan/); C("sendReview", { id, on: true }); no(() => C("evaluate", { id, cfg }), /tasdiqqa/); no(() => C("approve", { id, ok: true }), /ruxsat/);
  app.call("tech", "approve", { id, ok: true });
  const rep = app.call(L[0].id, "report", { id }); assert.equal(rep.report.no, "R1-H1"); assert.ok(!/Org\d|Shaxs\d/.test(JSON.stringify(rep))); no(() => app.call(L[3].id, "report", { id }), /ochiq emas/);
  assert.equal(app.call(L[1].id, "labHistory").length, 1);
  app.call("tech", "reopen", { id, reason: "Birlik xatosi" }); no(() => app.call(L[0].id, "report", { id }), /ochiq emas/);
  C("evaluate", { id, cfg }); C("sendReview", { id, on: true }); app.call("tech", "approve", { id, ok: true });
  const r2 = db.get("rounds", id); assert.deepEqual([r2.report.no, r2.report.replaces, r2.report.change, r2.reports.length], ["R1-H2", "R1-H1", "Birlik xatosi", 2]);

  app.call(L[0].id, "openTicket", { kind: "appeal", roundId: id, text: "E’tiroz" }); const tk = db.list("tickets")[0].id;
  assert.equal(app.call(L[1].id, "tickets").length, 0); app.call("quality", "ackTicket", { id: tk });
  no(() => app.call("tech", "closeTicket", { id: tk, finding: "a", decision: "b" }), /qatnashgansiz/); app.call("quality", "closeTicket", { id: tk, finding: "a", decision: "b" });
});
test("Ruxsatlar: har bir amal rol bo‘yicha himoyalangan", () => {
  const { app, lab } = setup(), l = lab(1);
  for (const a of ["dashboard", "programs", "round", "labs", "users", "audit", "settings", "evaluate", "approve", "saveChecks", "decideApp"]) { no(() => app.call(null, a), /kiring/); no(() => app.call(l.id, a), /ruxsat/); }
  no(() => app.call(null, "constructor"), /yo‘q/); no(() => app.call("coordinator", "users"), /ruxsat/); no(() => app.call("tech", "labs"), /ruxsat/);
  const { temp } = app.call("director", "addUser", { name: "N", email: "n@x.uz", role: "quality" }); assert.ok(temp); assert.ok(!JSON.stringify(app.call("director", "users")).includes("pass\""));
});
test("Super administrator: oddiy direktor ko‘rish rejimi va namunani ishlata olmaydi", () => {
  const { app, db } = setup(), D = (a, d, as) => app.call("d2", a, d, as); db.put("users", { id: "d2", email: "d2@x.uz", name: "D2", role: "director", pass: "hx" });
  assert.equal(D("me").owner, false); assert.equal(app.call("director", "me").roleName, "Super administrator"); D("users"); D("settings");
  no(() => D("me", {}, "tech"), /ruxsat/); for (const a of ["loadSample", "removeSample"]) no(() => D(a), /super/); for (const a of ["resetUser", "toggleUser"]) no(() => D(a, { id: "director" }), /super/);
  D("addUser", { name: "N", email: "n@x.uz", role: "director", owner: true }); assert.ok(!db.list("users").find(u => u.email === "n@x.uz").owner);
  assert.equal(app.call("director", "me", {}, "director").owner, false); assert.ok(!JSON.stringify(app.call("director", "users", {}, "director")).includes('"pass"'));
  app.ensureOwner("d2@x.uz"); assert.ok(!db.get("users", "d2").owner); // belgilangan bo‘lsa, o‘zgarmaydi
  for (const [mail, want] of [["d2@x.uz", "d2"], ["yoq@x.uz", "director"]]) { for (const u of db.list("users")) db.put("users", { ...u, owner: undefined }); app.ensureOwner(mail); assert.deepEqual(db.list("users").filter(u => u.owner).map(u => u.id), [want]); }
});
test("Laboratoriya: rad etish, qayta yuborish, tasdiqni bekor qilish va tiklash", () => {
  const { app, db, lab, day, C } = setup(), l = lab(1), id = l.orgId, B = (a, d) => app.call("director", a, d), org = () => db.get("orgs", id);
  const form = { org: "Tuzatilgan", stir: "311111111", lab: "Lab", region: "R", address: "A2", contact: "Yangi", phone: "2" };
  no(() => app.call(l.id, "resubmitLab", form), /rad etilgan/); no(() => C("decideLab", { id }), /Sabab/); C("decideLab", { id, reason: "STIR xato" }); no(() => C("decideLab", { id, reason: "x" }), /ko‘rib chiqilgan/);
  no(() => app.call(l.id, "resubmitLab", { ...form, stir: "12" }), /STIR/); app.call(l.id, "resubmitLab", { ...form, status: "active" });
  assert.deepEqual([org().status, org().name, org().lastReason, org().reason, org().email], ["pending", "Tuzatilgan", "STIR xato", "", "l1@x.uz"]); assert.equal(db.get("users", l.id).pass, l.pass);
  assert.ok(app.call("coordinator", "notes").some(n => /qayta yubordi/.test(n.text))); no(() => B("endLab", { id, reason: "x" }), /tasdiqlangan/); C("decideLab", { id, accept: true });
  C("saveProgram", PROG); const [r1, r2] = ["R1", "R2"].map(code => { const r = C("saveRound", { programId: db.list("programs")[0].id, code, regOpen: day(0), regClose: day(5), ship: day(6), deadline: day(20), report: day(30), instruction: "Y" }).id; C("moveStage", { id: r, confirm: true }); app.call(l.id, "apply", { roundId: r }); C("decideApp", { id: db.list("apps").find(a => a.roundId === r).id, accept: true }); return r; });
  C("moveStage", { id: r1 });
  for (const a of ["endLab", "restoreLab"]) for (const u of [l.id, "coordinator", "tech", "quality"]) no(() => app.call(u, a, { id, reason: "x" }), /ruxsat/); no(() => B("endLab", { id }), /Sabab/);
  assert.equal(B("endLab", { id, reason: "To‘lov yo‘q" }).count, 1); const st = r => db.list("apps").find(a => a.roundId === r).status; assert.deepEqual([st(r1), st(r2)], ["accepted", "rejected"]);
  app.call(l.id, "labRound", { id: r1 }); no(() => app.call(l.id, "apply", { roundId: r2 }), /Tasdiq bekor/); no(() => app.call(l.id, "resubmitLab", form), /rad etilgan/); no(() => C("decideLab", { id, accept: true }), /direktor/);
  B("restoreLab", { id }); assert.equal(org().status, "active"); app.call(l.id, "apply", { roundId: r2 });
});
test("Dastur rasmi: tur, yuklash, almashtirish, tekshiruv", () => {
  const { app, db, C } = setup(), del = []; db.del = (k, i) => del.push(i); const pub = () => app.call(null, "home").programs[0], png = "data:image/png;base64," + btoa("\x89PNG\r\n\x1a\nabcdefgh"), jpg = "data:image/jpeg;base64," + btoa("\xff\xd8\xff\xe0abcdefghijkl");
  const { id } = C("saveProgram", PROG), save = x => C("saveProgram", { ...PROG, id, ...x }); assert.deepEqual([pub().pic, pub().image], ["none", ""]);
  no(() => save({ pic: "own" }), /tanlang/); for (const x of ["data:image/svg+xml;base64,PHN2Zz4=", "https://x.uz/a.png", png + '"><b>']) no(() => save({ pic: "own", image: x }), /JPG/);
  no(() => save({ pic: "own", image: png.replace("png", "jpeg") }), /buzilgan/); no(() => save({ pic: "own", image: "data:image/png;base64," + "A".repeat(7e5) }), /katta/);
  save({ pic: "own", image: png }); const a = db.list("images")[0]; assert.equal(pub().image, "/img/" + a.id); assert.equal(a.data, png); assert.equal(a.programId, id); save({ pic: "own" }); save({}); assert.equal(pub().image, "/img/" + a.id); assert.equal(del.length, 0);
  save({ pic: "own", image: jpg }); assert.deepEqual(del, [a.id]); assert.notEqual(pub().image, "/img/" + a.id); save({ pic: "none" }); assert.deepEqual([pub().pic, pub().image, del.length], ["none", "", 2]);
});
test("Yordamchilar", () => {
  assert.equal(parseNum("1 234,5"), 1234.5); assert.ok(Number.isNaN(parseNum("1,2,3"))); assert.ok(Number.isNaN(parseNum("")));
  assert.equal(localDate(addWorkdays(Date.parse("2026-03-05T06:00:00Z"), 3)), "2026-03-10"); // payshanba + 3 ish kuni = seshanba
});
test("Yangiliklar, ochiq statistika va sayt savollari", () => {
  const { app, C } = setup(), pub = () => app.call(null, "home").news;
  const n = C("saveNews", { kind: "E’lon", title: "T", summary: "S", body: "B", published: true }); assert.equal(pub().length, 1); assert.ok(!("by" in pub()[0]));
  C("saveNews", { ...n, published: false }); assert.equal(pub().length, 0); no(() => C("saveNews", { ...n, link: "javascript:alert(1)" }), /https/);
  for (const a of ["saveNews", "newsAll", "inquiries", "closeInquiry"]) { no(() => app.call(null, a), /kiring/); no(() => app.call("tech", a), /ruxsat/); }
  no(() => app.call(null, "ask", { name: "A", contact: "1", text: "S" }), /rozilik/); app.call(null, "ask", { name: "A", contact: "1", text: "S", agree: true });
  const q = C("inquiries")[0]; C("closeInquiry", { id: q.id, answer: "Ha" }); assert.equal(C("inquiries")[0].status, "done");
});
test("Ochiq statistikada nom va kod yo‘q", async () => {
  const { seed } = await import("../core/seed.js"), M = {}, c = structuredClone; let k = 0;
  const db = { list: x => Object.values(M[x] || {}).map(v => c(v)), get: (x, i) => M[x]?.[i] && c(M[x][i]), put: (x, o) => { (M[x] ??= {})[o.id] = c(o); return o; } };
  const sys = { now: Date.now, id: () => "z" + k++, secret: () => "s", random: Math.random, hash: p => p, verify: (a, b) => a === b }; seed(db, sys);
  const h = createApp(db, sys).call(null, "home"), t = JSON.stringify(h);
  assert.ok(h.rounds.filter(r => r.summary).length === 3 && h.news.length >= 6); assert.ok(!/L\d{3}|sinov markazi|"evaluation":\{|"code":"L\d/.test(t));
});
test("Ko‘rish rejimi: faqat direktor, faqat o‘qish, natija sir", () => {
  const { app, db, lab, day, C } = setup(), l = lab(1), as = (v, a, d) => app.call("director", a, d, v), L = "lab:" + l.orgId;
  assert.equal(as("tech", "me").role, "tech"); assert.equal(as(L, "me").org.id, l.orgId); assert.ok(as("guest", "home")); no(() => as("guest", "me"), /kiring/);
  no(() => as("tech", "labs"), /ruxsat/); no(() => as("quality", "users"), /ruxsat/); no(() => as("lab:yoq", "me"), /topilmadi/); no(() => as("boshqa", "me"), /rol/);
  for (const u of ["coordinator", "tech", "quality", l.id]) no(() => app.call(u, "me", {}, "guest"), /ruxsat/); no(() => app.call(null, "home", {}, "guest"), /kiring/);
  C("decideLab", { id: l.orgId, accept: true }); C("saveProgram", PROG); const { id } = C("saveRound", { programId: db.list("programs")[0].id, code: "R1", regOpen: day(0), regClose: day(5), ship: day(6), deadline: day(20), report: day(30), instruction: "Y" });
  C("moveStage", { id, confirm: true }); no(() => as(L, "apply", { roundId: id }), /Ko‘rish/); app.call(l.id, "apply", { roundId: id }); const a = db.list("apps")[0]; C("decideApp", { id: a.id, accept: true });
  C("moveStage", { id }); C("moveStage", { id, confirm: true }); const an = db.get("rounds", id).analytes[0].id, save = submit => app.call(l.id, "saveResults", { appId: a.id, submit, analyst: "S", testedAt: day(0), values: { [an]: { raw: "7,77" } } });
  for (const s of [false, true]) { save(s); const v = as(L, "labRound", { id }); assert.ok(v.result.hidden && !JSON.stringify(v).includes("7,77")); }
  assert.equal(app.call(l.id, "labRound", { id }).result.values[an].raw, "7,77");
  for (const w of ["saveResults", "readNotes", "changePassword", "approve", "ask", "register", "saveSettings"]) for (const v of ["guest", "tech", L]) no(() => as(v, w, {}), /Ko‘rish/);
  C("moveStage", { id }); assert.equal(as(L, "labRound", { id }).result.values[an].raw, "7,77");
});
test("Namuna: yuklanadi, haqiqiy ma’lumotga tegmay to‘liq olib tashlanadi", async () => {
  const { seed, DEMO_PASSWORD } = await import("../core/seed.js"), M = {}, c = structuredClone; let k = 0;
  const db = { list: x => Object.values(M[x] || {}).map(v => c(v)), get: (x, i) => M[x]?.[i] && c(M[x][i]), put: (x, o) => { (M[x] ??= {})[o.id] = c(o); return o; }, del: (x, i) => { delete M[x]?.[i]; } };
  const app = createApp(db, { now: Date.now, id: () => "real" + k++, secret: () => "tasodifiy" + k++, random: Math.random, hash: p => "h" + p, verify: (p, h) => h === "h" + p, seed });
  db.put("users", { id: "boss", email: "b@x.uz", name: "B", role: "director", pass: "hx", owner: true }); const B = (a, d, as) => app.call("boss", a, d, as);
  B("saveSettings", { name: "Mening portalim", phone: "123" });
  app.call(null, "register", { org: "Haqiqiy", stir: "300000000", lab: "L", region: "R", address: "A", contact: "S", phone: "1", email: "real@x.uz", password: "0123456789", agree: true }); const real = db.list("users").find(u => u.email === "real@x.uz"); B("decideLab", { id: real.orgId, accept: true });
  app.call(real.id, "openTicket", { kind: "complaint", text: "Haqiqiy" }); const before = c(M);
  no(() => app.call(real.id, "loadSample"), /ruxsat/); no(() => B("loadSample", {}, "tech"), /Ko‘rish/); B("loadSample"); no(() => B("loadSample"), /allaqachon/);
  const h = app.call(null, "home"); assert.ok(h.sample && h.rounds.length >= 6 && h.news.length >= 6); assert.equal(h.settings.name, "Mening portalim"); assert.equal(h.settings.phone, "123"); assert.ok(h.settings.address);
  assert.equal(db.list("users").filter(u => u.role === "director").length, 1); assert.ok(!db.list("users").some(u => u.pass === "h" + DEMO_PASSWORD)); assert.ok(B("notes").length);
  for (const r of h.rounds) B("round", { id: r.id }); for (const o of B("labs")) { B("labHome", {}, "lab:" + o.id); B("labHistory", {}, "lab:" + o.id); }
  // Namunaga ulangan haqiqiy yozuvlar: ariza, murojaat, yangi raund
  const open = h.rounds.find(r => r.stage === "registration"); app.call(real.id, "apply", { roundId: open.id }); app.call(real.id, "openTicket", { kind: "complaint", text: "Ikkinchi" });
  B("saveRound", { programId: open.programId, code: "YANGI", regOpen: "2026-01-01", regClose: "2026-01-02", ship: "2026-01-03", deadline: "2026-01-04", report: "2026-01-05", announced: true });
  assert.equal(new Set(db.list("tickets").map(t => t.no)).size, 4); B("removeSample");
  for (const x of ["programs", "rounds", "apps", "results", "feedback", "inquiries", "news", "sample"]) assert.equal(db.list(x).length, 0, x);
  for (const x of ["users", "orgs", "settings"]) assert.deepEqual(db.list(x), Object.values(before[x]), x);
  assert.deepEqual(db.list("tickets").map(t => t.text), ["Haqiqiy", "Ikkinchi"]); assert.ok(db.list("audit").every(a => !a.userId || ["boss", real.id].includes(a.userId)));
  app.call(null, "home"); B("dashboard"); B("loadSample"); B("removeSample");
});
