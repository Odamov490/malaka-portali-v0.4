// Portal mantig‘i: rollar, ruxsatlar va barcha amallar. Saqlash joyidan mustaqil:
// db = { list(coll), get(coll, id), put(coll, obj), del(coll, id) }, sys = { now(), id(), secret(), random(), hash(p), verify(p, h) }.
import { evaluate, homogeneity, stability } from "./stats.js";

export const ROLES = { lab: "Laboratoriya", coordinator: "Koordinator / statistik", tech: "Texnik rahbar", quality: "Sifat menejeri", director: "Direktor / administrator" };
export const STAGES = [
  ["plan", "Reja"], ["registration", "Ro‘yxatga olish"], ["shipping", "Namuna yuborish"],
  ["results", "Natija qabul qilish"], ["evaluation", "Baholash"], ["published", "Hisobot e’lon qilingan"],
];
export const NEWS_KINDS = ["Raund", "E’lon", "Standart", "Maslahat"];
export const PLAN_ITEMS = [
  "Dasturni ishlab chiquvchi va bajaruvchi xodimlar", "Tashqi yetkazib beruvchilar va aloqa ma’lumoti", "Qatnashish mezonlari",
  "Kutilayotgan ishtirokchilar soni va turi", "Ishtirokchi bajaradigan ish va beradigan natijalar", "Kutiladigan qiymatlar diapazoni",
  "Asosiy xatolik manbalari", "Namuna tayyorlash, nazorat, saqlash va tarqatish", "Kelishib olish va soxtalashtirishga qarshi choralar",
  "Beriladigan ma’lumot va bosqichlar jadvali", "Davriylik va muddatlar", "Namunani saqlash, ishlatish va sinash usullari",
  "Birjinslilik va barqarorlikni tekshirish usullari", "Natija shakllari", "Statistik tahlil usuli", "Tayinlangan qiymat manbai, kuzatuvchanligi, noaniqligi",
  "Turli usullarda olingan natijalarni ishlash", "Baholash mezonlari", "Oraliq hisobot va beriladigan ma’lumotlar",
  "Natijalarni tarqatish doirasi", "Namuna yo‘qolsa, kechiksa yoki shikastlansa",
];
const STAFF = ["coordinator", "tech", "quality", "director"];
// Super administrator – owner belgisi bor direktor. Belgi portal orqali berilmaydi, uni faqat ensureOwner qo‘yadi.
export const OWNER = "Super administrator";
const ownerOnly = me => me.owner || fail("Bu amal faqat super administrator uchun.", 403);
// Super administrator portalni boshqa rol nomidan ko‘rganda faqat shu amallar ishlaydi. Ro‘yxatga faqat bazani o‘zgartirmaydigan amal qo‘shiladi.
const VIEW = ["home", "me", "notes", "report", "labHome", "labRound", "labHistory", "tickets", "dashboard", "programs", "round", "newsAll", "inquiries", "labs", "audit", "users", "settings"];
const day = 864e5;

export class AppError extends Error { constructor(m, status = 400) { super(m); this.status = status; } }
const fail = (m, s) => { throw new AppError(m, s); };
const iso = t => new Date(t).toISOString();
/** Sana Toshkent vaqti bilan (UTC+5). */
export const localDate = t => iso(t + 5 * 36e5).slice(0, 10);
export function addWorkdays(t, n) {
  while (n > 0) { t += day; const d = new Date(t + 5 * 36e5).getUTCDay(); if (d && d !== 6) n--; }
  return t;
}
const str = (v, name, { max = 300, req = true } = {}) => {
  v = v == null ? "" : String(v).trim();
  if (req && !v) fail(`"${name}" maydonini to‘ldiring.`);
  if (v.length > max) fail(`"${name}" ${max} belgidan oshmasin.`);
  return v;
};
export const parseNum = v => {
  if (typeof v === "number") return v;
  const s = String(v ?? "").trim().replace(/\s/g, "").replace(",", ".");
  return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s) ? Number(s) : NaN;
};
const num = (v, name, { min = -Infinity, req = true } = {}) => {
  if ((v === "" || v == null) && !req) return null;
  const n = parseNum(v);
  if (!Number.isFinite(n) || n < min) fail(`"${name}" uchun to‘g‘ri son kiriting.`);
  return n;
};
const date = (v, name, req = true) => {
  v = str(v, name, { req, max: 10 });
  if (v && (!/^\d{4}-\d\d-\d\d$/.test(v) || isNaN(Date.parse(v)))) fail(`"${name}" sanasi noto‘g‘ri.`);
  return v;
};
const email = v => { v = str(v, "Email", { max: 120 }).toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) fail("Email manzili noto‘g‘ri."); return v; };
const password = v => { v = String(v ?? ""); if (v.length < 10) fail("Parol kamida 10 belgidan iborat bo‘lsin."); if (v.length > 200) fail("Parol juda uzun."); return v; };

export function createApp(db, sys) {
  const now = () => sys.now();
  const must = (c, id, what) => db.get(c, String(id ?? "")) || fail(`${what} topilmadi.`, 404);
  const audit = (me, action, target, detail = "") =>
    db.put("audit", { id: sys.id(), at: iso(now()), user: me?.name || "Tizim", userId: me?.id || null, role: me?.role || "", action, target, detail });
  const notify = (to, text, link = "") => {
    const users = db.list("users").filter(u => !u.disabled && (to.org ? u.orgId === to.org : to.roles.includes(u.role)));
    for (const u of users) db.put("notes", { id: sys.id(), at: iso(now()), userId: u.id, text, link, read: false });
  };
  const stageIx = r => STAGES.findIndex(s => s[0] === r.stage);
  const orgName = id => db.get("orgs", id)?.name || "";
  const seesNames = me => me.role === "coordinator" || me.role === "director"; // 4.2.5
  const accepted = rid => db.list("apps").filter(a => a.roundId === rid && a.status === "accepted");
  const round = id => must("rounds", id, "Raund");
  const settings = () => db.get("settings", "main") || { id: "main", name: "Malaka tekshiruvi portali", legal: "", address: "", phone: "", email: "", accreditation: "", about: "", hours: "" };
  const newCode = rid => {
    const used = new Set(db.list("apps").filter(a => a.roundId === rid).map(a => a.code));
    for (let i = 0; i < 5000; i++) { const c = "L" + String(100 + Math.floor(sys.random() * 900)); if (!used.has(c)) return c; }
    fail("Bo‘sh ishtirokchi kodi qolmadi.");
  };

  // Laboratoriya ma’lumotlari: ro‘yxatdan o‘tishda va rad etilgan arizani qayta yuborishda bir xil tekshiriladi.
  const orgForm = d => {
    const o = { name: str(d.org, "Tashkilot nomi"), stir: str(d.stir, "STIR", { max: 9 }), lab: str(d.lab, "Laboratoriya nomi"), region: str(d.region, "Hudud"), address: str(d.address, "Manzil"), accreditation: str(d.accreditation, "Akkreditatsiya raqami", { req: false }), contact: str(d.contact, "Mas’ul shaxs"), phone: str(d.phone, "Telefon", { max: 40 }) };
    if (!/^\d{9}$/.test(o.stir)) fail("STIR 9 ta raqamdan iborat bo‘ladi.");
    return o;
  };

  // Dastur rasmi: "auto" – nomga mos tayyor rasm, "own" – yuklangan rasm, "none" – rasmsiz. Yuklangani alohida saqlanadi va /img/<id> manzilidan beriladi.
  const pic = p => ({ pic: p.pic || "auto", image: p.image ? sys.inlineImages ? db.get("images", p.image)?.data || "" : "/img/" + p.image : "" });
  const imageData = v => {
    v = String(v); const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(v);
    if (!m) fail("Rasm JPG, PNG yoki WEBP bo‘lsin."); if (v.length > 7e5) fail("Rasm juda katta, 500 KB dan oshmasin.");
    let h; try { h = atob(m[2].slice(0, 16)); } catch { fail("Rasm fayli buzilgan."); }
    if (!{ jpeg: h.startsWith("\xff\xd8\xff"), png: h.startsWith("\x89PNG"), webp: h.startsWith("RIFF") && h.slice(8, 12) === "WEBP" }[m[1]]) fail("Rasm fayli buzilgan.");
    return v;
  };
  const publicProgram = p => ({ ...pic(p), id: p.id, code: p.code, title: p.title, field: p.field, matrix: p.matrix, objective: p.objective, criteria: p.criteria, assigned: p.assigned, evaluation: p.evaluation, confidentiality: p.confidentiality, frequency: p.frequency, analytes: p.analytes });
  const publicRound = r => {
    const p = db.get("programs", r.programId);
    return { id: r.id, code: r.code, programId: r.programId, title: p.title, field: p.field, matrix: p.matrix, stage: r.stage, cancelled: !!r.cancelled, dates: r.dates, price: r.price, capacity: r.capacity, analytes: r.analytes.map(a => ({ id: a.id, name: a.name, unit: a.unit, decimals: a.decimals })) };
  };
  const publicNews = n => ({ id: n.id, at: n.at, kind: n.kind, title: n.title, summary: n.summary, body: n.body, link: n.link || "" });
  const postNews = (kind, title, summary, body, link) => db.put("news", { id: sys.id(), at: iso(now()), kind, title, summary, body, link, published: true, auto: true });
  // Ochiq saytga faqat umumiy sonlar chiqadi, 5 tadan kam ishtirokchili raund bo‘yicha foiz berilmaydi.
  const summary = r => {
    if (r.stage !== "published") return null;
    const v = r.evaluation.analytes.flatMap(a => a.rows).filter(x => x.verdict !== "none"), n = new Set(r.evaluation.analytes.flatMap(a => a.rows.map(x => x.code))).size;
    return n < 5 ? null : { participants: n, results: v.length, ok: Math.round(100 * v.filter(x => x.verdict === "ok").length / v.length) };
  };
  const labApp = a => ({ id: a.id, roundId: a.roundId, status: a.status, reason: a.reason, code: a.code, at: a.at, paid: !!a.paid, shipment: a.shipment || null, note: a.note });
  const parseResults = (r, values, partial) => {
    const out = {};
    for (const an of r.analytes) {
      const v = values?.[an.id] || {}, raw = str(v.raw, an.name, { req: false, max: 40 });
      if (!raw) { if (!partial && !v.skip) fail(`"${an.name}" natijasini kiriting yoki "Aniqlanmadi" ni belgilang.`); out[an.id] = { raw: "", skip: !!v.skip }; continue; }
      const cens = /^[<>]/.test(raw), n = cens ? parseNum(raw.slice(1)) : parseNum(raw);
      if (!Number.isFinite(n)) fail(`"${an.name}": son yoki "<0,1" ko‘rinishida kiriting.`);
      const U = num(v.U, `${an.name}, U`, { min: 0, req: false }), k = num(v.k, `${an.name}, k`, { min: 1, req: false }) ?? 2;
      out[an.id] = { raw, value: cens ? null : n, U, k, method: str(v.method, "Usul", { req: false, max: 160 }) };
    }
    if (!partial && !Object.values(out).some(o => o.raw)) fail("Kamida bitta natija kiriting.");
    return out;
  };
  const open = r => r.stage === "results" && localDate(now()) <= r.dates.deadline;
  const report = r => {
    const p = db.get("programs", r.programId), e = r.evaluation;
    return { settings: settings(), round: publicRound(r), program: publicProgram(p), evaluation: e, report: r.report, checks: r.analytes.map(a => ({ id: a.id, name: a.name, unit: a.unit, homogeneity: a.homogeneity?.result || null, stability: a.stability?.result || null, cfg: a.cfg })) };
  };

  // Har bir amal: [ruxsat etilgan rollar yoki "public"/"any", funksiya(me, d)]
  const A = {
    /* ---------- Ochiq ---------- */
    home: ["public", () => {
      const rounds = db.list("rounds").filter(r => !r.cancelled && db.get("programs", r.programId)?.active && (r.stage !== "plan" || r.announced));
      return {
        settings: settings(),
        ...(sys.seed ? { sample: !!db.get("sample", "main") } : {}),
        programs: db.list("programs").filter(p => p.active).map(publicProgram),
        rounds: rounds.map(r => ({ ...publicRound(r), summary: summary(r) })).sort((a, b) => a.dates.regClose.localeCompare(b.dates.regClose)),
        news: db.list("news").filter(n => n.published).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 200).map(publicNews),
        labs: db.list("orgs").filter(o => o.status === "active").length,
      };
    }],
    ask: ["public", (_, d) => {
      const q = { id: sys.id(), at: iso(now()), kind: ["question", "program", "partner"].includes(d.kind) ? d.kind : "question", name: str(d.name, "Ismingiz", { max: 120 }), org: str(d.org, "Tashkilot", { req: false }), contact: str(d.contact, "Telefon yoki email", { max: 120 }), text: str(d.text, "Xabar", { max: 3000 }), status: "new" };
      if (!d.agree) fail("Ma’lumotlaringiz javob berish uchun ishlatilishiga rozilik bildiring.");
      db.put("inquiries", q); notify({ roles: ["coordinator", "director"] }, `Saytdan yangi savol: ${q.name}`, "inquiries"); return { ok: true };
    }],
    register: ["public", (_, d) => {
      const mail = email(d.email), pw = password(d.password);
      const org = { id: sys.id(), ...orgForm(d), email: mail, status: "pending", at: iso(now()) };
      if (!d.agree) fail("Maxfiylik shartlariga rozilik bildiring.");
      if (db.list("users").some(u => u.email === mail)) fail("Bu email bilan ro‘yxatdan o‘tib bo‘lmaydi. Hisobingiz bo‘lsa, kiring.");
      org.consentAt = iso(now());
      db.put("orgs", org);
      db.put("users", { id: sys.id(), email: mail, name: org.contact, role: "lab", orgId: org.id, pass: sys.hash(pw), at: iso(now()) });
      audit(null, "Laboratoriya ro‘yxatdan o‘tdi", org.name);
      notify({ roles: ["coordinator", "director"] }, `Yangi laboratoriya tasdiq kutmoqda: ${org.name}`, "labs");
      return { ok: true };
    }],

    /* ---------- Umumiy ---------- */
    me: ["any", me => ({ id: me.id, name: me.name, email: me.email, role: me.role, roleName: me.owner ? OWNER : ROLES[me.role], owner: !!me.owner, mustChange: !!me.mustChange, org: me.orgId ? db.get("orgs", me.orgId) : null, unread: db.list("notes").filter(n => n.userId === me.id && !n.read).length })],
    notes: ["any", me => db.list("notes").filter(n => n.userId === me.id).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 100)],
    readNotes: ["any", me => { for (const n of db.list("notes")) if (n.userId === me.id && !n.read) db.put("notes", { ...n, read: true }); return { ok: true }; }],
    changePassword: ["any", (me, d) => {
      if (!sys.verify(String(d.old ?? ""), me.pass)) fail("Amaldagi parol noto‘g‘ri.");
      db.put("users", { ...me, pass: sys.hash(password(d.password)), mustChange: false });
      audit(me, "Parol almashtirildi", me.email); return { ok: true };
    }],
    report: ["any", (me, d) => {
      const r = round(d.id);
      if (me.role === "lab") {
        if (r.stage !== "published" || !accepted(r.id).some(a => a.orgId === me.orgId)) fail("Hisobot hali ochiq emas.", 403);
        return { ...report(r), myCode: accepted(r.id).find(a => a.orgId === me.orgId).code };
      }
      if (!r.evaluation) fail("Bu raund hali baholanmagan.");
      return report(r);
    }],

    /* ---------- Laboratoriya ---------- */
    labHome: [["lab"], me => {
      const apps = db.list("apps").filter(a => a.orgId === me.orgId);
      return apps.map(a => {
        const r = round(a.roundId), res = db.get("results", a.id);
        return { ...labApp(a), round: publicRound(r), open: open(r), submittedAt: res?.submittedAt || null, draft: !!res && !res.submittedAt };
      }).sort((a, b) => b.at.localeCompare(a.at));
    }],
    resubmitLab: [["lab"], (me, d) => {
      const o = must("orgs", me.orgId, "Laboratoriya"); if (o.status !== "rejected") fail("Faqat rad etilgan arizani qayta yuborish mumkin.");
      const n = { ...o, ...orgForm(d), status: "pending", reason: "", lastReason: o.reason, resentAt: iso(now()) };
      db.put("orgs", n); db.put("users", { ...me, name: n.contact }); audit(me, "Laboratoriya arizani qayta yubordi", n.name);
      notify({ roles: ["coordinator", "director"] }, `Laboratoriya arizani tuzatib, qayta yubordi: ${n.name}`, "labs"); return { ok: true };
    }],
    apply: [["lab"], (me, d) => {
      const r = round(d.roundId), org = db.get("orgs", me.orgId);
      if (org.status === "ended") fail("Tasdiq bekor qilingan, yangi raundga ariza bera olmaysiz.");
      if (org.status !== "active") fail("Laboratoriyangiz hali tasdiqlanmagan. Tasdiqlangach ariza bera olasiz.");
      if (r.stage !== "registration" || r.cancelled || localDate(now()) > r.dates.regClose) fail("Bu raundga ariza qabul qilish yopilgan.");
      if (db.list("apps").some(a => a.roundId === r.id && a.orgId === me.orgId && a.status !== "rejected")) fail("Bu raundga arizangiz bor.");
      const a = { id: sys.id(), roundId: r.id, orgId: me.orgId, status: "new", at: iso(now()), note: str(d.note, "Izoh", { req: false, max: 1000 }), address: str(d.address || org.address, "Namuna yetkazish manzili") };
      db.put("apps", a); audit(me, "Ariza yuborildi", r.code);
      notify({ roles: ["coordinator"] }, `${r.code} raundiga yangi ariza`, `round-${r.id}-apps`);
      return labApp(a);
    }],
    labRound: [["lab"], (me, d) => {
      const r = round(d.id), a = db.list("apps").find(x => x.roundId === r.id && x.orgId === me.orgId && x.status === "accepted") || fail("Siz bu raund ishtirokchisi emassiz.", 403);
      const res = db.get("results", a.id);
      // Ko‘rish rejimida ham provayder qoidasi amal qiladi: qoralama va muddatgacha topshirilgan natija ko‘rinmaydi.
      const hidden = !!me.view && !!res && (stageIx(r) < 4 || !res.submittedAt);
      return { app: labApp(a), round: publicRound(r), instruction: r.instruction || "", open: open(r), result: hidden ? { hidden, values: {}, submittedAt: res.submittedAt } : res && { values: res.values, submittedAt: res.submittedAt, analyst: res.analyst, testedAt: res.testedAt, versions: res.history.length }, feedback: !!db.get("feedback", a.id) };
    }],
    receive: [["lab"], (me, d) => {
      const a = must("apps", d.appId, "Ariza"); if (a.orgId !== me.orgId || !a.shipment) fail("Namuna hali yuborilmagan.", 403);
      if (a.shipment.receivedAt) fail("Qabul allaqachon tasdiqlangan.");
      const cond = d.condition === "bad" ? "bad" : "good", note = str(d.note, "Holat tavsifi", { req: cond === "bad", max: 500 });
      db.put("apps", { ...a, shipment: { ...a.shipment, receivedAt: iso(now()), condition: cond, receiveNote: note } });
      const r = round(a.roundId); audit(me, "Namuna qabul qilindi", `${r.code} / ${a.code}`, cond === "bad" ? note : "Yaroqli");
      if (cond === "bad") notify({ roles: ["coordinator", "quality"] }, `${r.code}, ${a.code}: namuna shikastlangan yoki yaroqsiz`, `round-${r.id}-apps`);
      return { ok: true };
    }],
    saveResults: [["lab"], (me, d) => {
      const a = must("apps", d.appId, "Ariza"); if (a.orgId !== me.orgId || a.status !== "accepted") fail("Ruxsat yo‘q.", 403);
      const r = round(a.roundId); if (!open(r)) fail("Natija qabul qilish yopiq.");
      const old = db.get("results", a.id), submit = !!d.submit;
      if (old?.submittedAt && !submit) fail("Topshirilgan natija qoralamaga qaytmaydi. O‘zgartirib, qayta topshiring.");
      const values = parseResults(r, d.values, !submit);
      const history = old?.submittedAt ? [...old.history, { at: old.submittedAt, by: old.by, values: old.values, reason: str(d.reason, "O‘zgartirish sababi", { max: 500 }) }] : old?.history || [];
      db.put("results", { id: a.id, roundId: r.id, code: a.code, values, analyst: str(d.analyst, "Sinovchi", { req: submit }), testedAt: date(d.testedAt, "Sinov sanasi", submit), history, submittedAt: submit ? iso(now()) : null, by: me.name });
      if (submit) audit(me, old?.submittedAt ? "Natija qayta topshirildi" : "Natija topshirildi", `${r.code} / ${a.code}`);
      return { ok: true };
    }],
    labHistory: [["lab"], me => db.list("apps").filter(a => a.orgId === me.orgId && a.status === "accepted").flatMap(a => {
      const r = round(a.roundId); if (r.stage !== "published") return [];
      return r.evaluation.analytes.flatMap(x => { const w = x.rows.find(q => q.code === a.code); return w ? [{ roundId: r.id, round: r.code, at: r.report.at, programId: r.programId, analyte: x.name, unit: x.unit, type: x.type, value: w.raw, xpt: x.xpt, decimals: x.decimals, score: w.score, verdict: w.verdict }] : []; });
    }).sort((a, b) => a.at.localeCompare(b.at))],
    sendFeedback: [["lab"], (me, d) => {
      const a = must("apps", d.appId, "Ariza"); if (a.orgId !== me.orgId || round(a.roundId).stage !== "published") fail("Ruxsat yo‘q.", 403);
      const g = k => { const n = Number(d[k]); return n >= 1 && n <= 5 ? Math.round(n) : fail("Har bir savolga 1 dan 5 gacha baho bering."); };
      db.put("feedback", { id: a.id, roundId: a.roundId, at: iso(now()), instruction: g("instruction"), sample: g("sample"), report: g("report"), text: str(d.text, "Takliflar", { req: false, max: 2000 }) });
      return { ok: true };
    }],

    /* ---------- Shikoyat va apellyatsiya (7.6, 7.7) ---------- */
    tickets: ["any", me => db.list("tickets").filter(t => me.role !== "lab" || t.orgId === me.orgId).sort((a, b) => b.at.localeCompare(a.at)).map(t => ({ ...t, ...(me.role === "tech" ? { by: "", orgId: "" } : {}), org: me.role === "lab" || me.role === "quality" || seesNames(me) ? orgName(t.orgId) : "Yashirin", round: t.roundId ? db.get("rounds", t.roundId)?.code : "", late: t.status !== "closed" && localDate(now()) > (t.ackAt ? t.dueAnswer : t.dueAck) }))],
    openTicket: [["lab"], (me, d) => {
      if (d.roundId && !db.list("apps").some(a => a.roundId === d.roundId && a.orgId === me.orgId)) fail("Bu raundda qatnashmagansiz.", 403);
      const t0 = now(), n = Math.max(0, ...db.list("tickets").map(t => Number(t.no.split("-")[2]) || 0)) + 1;
      const t = { id: sys.id(), no: `SH-${localDate(t0).slice(0, 4)}-${String(n).padStart(3, "0")}`, kind: d.kind === "appeal" ? "appeal" : "complaint", orgId: me.orgId, by: me.name, roundId: d.roundId || "", text: str(d.text, "Mazmuni", { max: 4000 }), status: "new", at: iso(t0), dueAck: localDate(addWorkdays(t0, 3)), dueAnswer: localDate(addWorkdays(t0, 15)) };
      db.put("tickets", t); audit(me, t.kind === "appeal" ? "Apellyatsiya berildi" : "Shikoyat berildi", t.no);
      notify({ roles: ["quality", "director"] }, `Yangi murojaat: ${t.no}`, "tickets"); return { no: t.no };
    }],
    ackTicket: [["quality", "director"], (me, d) => {
      const t = must("tickets", d.id, "Murojaat"); if (t.status !== "new") fail("Qabul allaqachon tasdiqlangan.");
      db.put("tickets", { ...t, status: "review", ackAt: iso(now()), ackBy: me.name }); audit(me, "Murojaat qabul qilindi", t.no);
      notify({ org: t.orgId }, `${t.no} murojaatingiz qabul qilindi va ko‘rib chiqilmoqda`, "tickets"); return { ok: true };
    }],
    closeTicket: [["quality", "director", "tech"], (me, d) => {
      const t = must("tickets", d.id, "Murojaat"); if (t.status !== "review") fail("Avval qabulni tasdiqlang.");
      const r = t.roundId && db.get("rounds", t.roundId);
      if (r && [r.evaluation?.byId, r.report?.byId, r.reviewedById].includes(me.id)) fail("Siz bu raundni baholashda yoki tasdiqlashda qatnashgansiz. Qarorni ishda qatnashmagan shaxs qabul qiladi (7.6.7).", 403);
      db.put("tickets", { ...t, status: "closed", finding: str(d.finding, "Tekshiruv natijasi", { max: 4000 }), decision: str(d.decision, "Qaror va chora", { max: 4000 }), closedAt: iso(now()), closedBy: me.name });
      audit(me, "Murojaat yopildi", t.no); notify({ org: t.orgId }, `${t.no} bo‘yicha javob tayyor`, "tickets"); return { ok: true };
    }],

    /* ---------- Provayder ---------- */
    dashboard: [STAFF, me => {
      const today = localDate(now()), rounds = db.list("rounds").filter(r => !r.cancelled);
      return {
        pendingLabs: db.list("orgs").filter(o => o.status === "pending").length,
        newApps: db.list("apps").filter(a => a.status === "new").length,
        inquiries: db.list("inquiries").filter(q => q.status === "new").length,
        tickets: db.list("tickets").filter(t => t.status !== "closed").length,
        lateTickets: db.list("tickets").filter(t => t.status !== "closed" && today > (t.ackAt ? t.dueAnswer : t.dueAck)).length,
        rounds: rounds.sort((a, b) => b.dates.report.localeCompare(a.dates.report)).map(r => { const ap = accepted(r.id); return { ...publicRound(r), accepted: ap.length, newApps: db.list("apps").filter(a => a.roundId === r.id && a.status === "new").length, submitted: ap.filter(a => db.get("results", a.id)?.submittedAt).length, evaluated: !!r.evaluation, late: { registration: r.dates.regClose, shipping: r.dates.ship, results: r.dates.deadline, evaluation: r.dates.report }[r.stage] < today }; }),
      };
    }],
    programs: [STAFF, () => db.list("programs").sort((a, b) => a.code.localeCompare(b.code)).map(p => ({ ...p, ...pic(p) }))],
    saveProgram: [["coordinator", "tech", "director"], (me, d) => {
      const old = d.id ? must("programs", d.id, "Dastur") : null;
      const code = str(d.code, "Kod", { max: 30 });
      if (db.list("programs").some(p => p.code === code && p.id !== old?.id)) fail("Bu kodli dastur bor.");
      const analytes = (d.analytes || []).filter(a => a.name).map(a => ({ id: a.id || sys.id(), name: str(a.name, "Ko‘rsatkich"), unit: str(a.unit, "Birlik", { max: 30 }), decimals: Math.min(8, Math.max(0, Math.round(num(a.decimals ?? 2, "Kasr xonalari"))))}));
      if (!analytes.length) fail("Kamida bitta ko‘rsatkich kiriting.");
      const mode = ["auto", "own", "none"].includes(d.pic) ? d.pic : old?.pic || "auto", fresh = mode === "own" && d.image ? imageData(d.image) : "";
      if (mode === "own" && !fresh && !old?.image) fail("Rasm faylini tanlang yoki boshqa rasm turini belgilang.");
      const p = { id: old?.id || sys.id(), pic: mode, image: fresh ? sys.id() : mode === "own" ? old.image : "", code, title: str(d.title, "Nomi"), field: str(d.field, "Yo‘nalish"), matrix: str(d.matrix, "Namuna turi"), objective: str(d.objective, "Maqsad", { max: 2000 }), criteria: str(d.criteria, "Qatnashish mezonlari", { max: 2000 }), assigned: str(d.assigned, "Tayinlangan qiymat usuli", { max: 1000 }), evaluation: str(d.evaluation, "Baholash mezoni", { max: 1000 }), confidentiality: str(d.confidentiality, "Maxfiylik", { max: 1000 }), frequency: str(d.frequency, "Davriylik", { req: false }), analytes, plan: PLAN_ITEMS.map((n, i) => str(d.plan?.[i], n, { req: false, max: 3000 })), active: !!d.active };
      if (fresh) db.put("images", { id: p.image, programId: p.id, data: fresh }); if (old?.image && old.image !== p.image) db.del("images", old.image);
      db.put("programs", p); audit(me, old ? "Dastur o‘zgartirildi" : "Dastur yaratildi", p.code); return p;
    }],
    saveRound: [["coordinator", "director"], (me, d) => {
      const old = d.id ? round(d.id) : null, p = must("programs", old?.programId || d.programId, "Dastur");
      if (old && stageIx(old) >= 4) fail("Baholash bosqichidagi raund ma’lumotlari o‘zgartirilmaydi.");
      const code = str(d.code, "Raund kodi", { max: 30 });
      if (db.list("rounds").some(r => r.code === code && r.id !== old?.id)) fail("Bu kodli raund bor.");
      const dates = { regOpen: date(d.regOpen, "Ariza boshlanishi"), regClose: date(d.regClose, "Ariza tugashi"), ship: date(d.ship, "Namuna yuborish"), deadline: date(d.deadline, "Natija muddati"), report: date(d.report, "Hisobot") };
      const v = Object.values(dates); if (v.some((x, i) => i && x < v[i - 1])) fail("Sanalar ketma-ketligi noto‘g‘ri: ariza, yuborish, natija, hisobot tartibida bo‘lsin.");
      const r = { ...(old || { id: sys.id(), programId: p.id, stage: "plan", analytes: p.analytes.map(a => ({ ...a, cfg: { xptMethod: "consensus", sigmaMethod: "robust", scoreType: "auto" } })) }), code, dates, price: str(d.price, "Narx", { req: false, max: 60 }), capacity: num(d.capacity, "Ishtirokchilar soni", { min: 1, req: false }), announced: !!d.announced, instruction: str(d.instruction, "Yo‘riqnoma", { req: false, max: 10000 }) };
      db.put("rounds", r); audit(me, old ? "Raund o‘zgartirildi" : "Raund yaratildi", r.code, old ? `Muddat: ${old.dates.deadline} → ${dates.deadline}` : "");
      if (old && old.stage !== "plan" && JSON.stringify(old.dates) !== JSON.stringify(dates)) for (const a of accepted(r.id)) notify({ org: a.orgId }, `${r.code}: raund sanalari o‘zgardi, natija muddati ${dates.deadline}`, `my-${r.id}`);
      return { id: r.id };
    }],
    round: [STAFF, (me, d) => {
      const r = round(d.id), p = db.get("programs", r.programId), names = seesNames(me);
      const apps = db.list("apps").filter(a => a.roundId === r.id).sort((a, b) => a.at.localeCompare(b.at));
      const res = apps.map(a => db.get("results", a.id)).filter(x => x?.submittedAt);
      return {
        ...r, program: publicProgram(p), planDone: p.plan.filter(Boolean).length, names,
        apps: names ? apps.map(a => { const o = db.get("orgs", a.orgId); return { ...a, org: o.name, lab: o.lab, phone: o.phone, accreditation: o.accreditation, submitted: !!db.get("results", a.id)?.submittedAt }; }) : apps.filter(a => a.code).map(a => ({ id: a.id, code: a.code, status: a.status, shipment: a.shipment && { sentAt: a.shipment.sentAt, receivedAt: a.shipment.receivedAt, condition: a.shipment.condition }, submitted: !!db.get("results", a.id)?.submittedAt })),
        // Muddat tugagunicha hech kim oraliq natijani ko‘rmaydi.
        results: stageIx(r) >= 4 ? res.map(x => ({ code: x.code, values: x.values, submittedAt: x.submittedAt, testedAt: x.testedAt, changed: x.history.length })) : [],
        submittedCount: res.length,
        feedback: db.list("feedback").filter(f => f.roundId === r.id).map(({ id, ...f }) => f),
      };
    }],
    moveStage: [["coordinator", "director"], (me, d) => {
      const r = round(d.id), i = stageIx(r), next = STAGES[i + 1]?.[0];
      if (r.cancelled) fail("Raund bekor qilingan.");
      if (!next || next === "published") fail("Hisobotni texnik rahbar tasdiqlaydi.");
      const p = db.get("programs", r.programId), ap = accepted(r.id), warn = [];
      if (next === "registration" && p.plan.some(x => !x)) warn.push(`Dastur rejasida ${p.plan.filter(x => !x).length} ta band to‘ldirilmagan (7.2.1.3)`);
      if (next === "shipping") {
        if (!ap.length) fail("Qabul qilingan ishtirokchi yo‘q.");
        if (db.list("apps").some(a => a.roundId === r.id && a.status === "new")) fail("Ko‘rib chiqilmagan arizalar bor.");
      }
      if (next === "results") {
        if (!r.instruction) fail("Ishtirokchi yo‘riqnomasini kiriting (7.3.5).");
        const no = r.analytes.filter(a => !a.homogeneity).map(a => a.name); if (no.length) warn.push(`Birjinslilik tekshirilmagan: ${no.join(", ")} (7.3.2)`);
        if (ap.some(a => !a.shipment)) warn.push(`${ap.filter(a => !a.shipment).length} ishtirokchiga namuna yuborilmagan`);
      }
      if (next === "evaluation") {
        if (localDate(now()) <= r.dates.deadline && ap.some(a => !db.get("results", a.id)?.submittedAt)) fail(`Natija muddati ${r.dates.deadline} gacha va hamma ham topshirmagan. Muddat tugagach baholashga o‘ting.`);
        if (!db.list("results").some(x => x.roundId === r.id && x.submittedAt)) fail("Topshirilgan natija yo‘q.");
      }
      if (warn.length && !d.confirm) return { warn };
      db.put("rounds", { ...r, stage: next, announced: true });
      audit(me, "Bosqich o‘zgardi", r.code, `${STAGES[i][1]} → ${STAGES[i + 1][1]}${warn.length ? `. Ogohlantirish bilan: ${warn.join("; ")}` : ""}`);
      if (next === "registration" && p.active) postNews("Raund", `${r.code}: ariza qabul qilish boshlandi`, `${p.title}. Arizalar ${r.dates.regClose.split("-").reverse().join(".")} gacha qabul qilinadi.`, `“${p.title}” dasturi bo‘yicha ${r.code} raundiga ariza qabul qilish ochildi.\n\nNamuna: ${p.matrix}.\nKo‘rsatkichlar: ${r.analytes.map(a => a.name).join(", ")}.\nNatija topshirish muddati: ${r.dates.deadline.split("-").reverse().join(".")}.`, `#program-${p.id}`);
      const msg = { shipping: "ariza qabul qilish yopildi, namunalar yuboriladi", results: `natija qabul qilish ochildi, muddat ${r.dates.deadline}`, evaluation: "natijalar qabul qilindi, baholash boshlandi" }[next];
      if (msg) for (const a of ap) notify({ org: a.orgId }, `${r.code}: ${msg}`, `my-${r.id}`);
      return { ok: true };
    }],
    cancelRound: [["director"], (me, d) => {
      const r = round(d.id); if (r.stage === "published") fail("E’lon qilingan raund bekor qilinmaydi.");
      const why = str(d.reason, "Sabab", { max: 1000 }); db.put("rounds", { ...r, cancelled: why }); audit(me, "Raund bekor qilindi", r.code, why);
      for (const a of accepted(r.id)) notify({ org: a.orgId }, `${r.code} raundi bekor qilindi: ${why}`); return { ok: true };
    }],
    decideApp: [["coordinator", "director"], (me, d) => {
      const a = must("apps", d.id, "Ariza"), r = round(a.roundId); if (a.status !== "new") fail("Ariza ko‘rib chiqilgan.");
      if (d.accept) {
        if (stageIx(r) > 1) fail("Ro‘yxatga olish bosqichi tugagan.");
        if (r.capacity && accepted(r.id).length >= r.capacity) fail("Ishtirokchilar soni to‘lgan.");
        const code = newCode(r.id);
        db.put("apps", { ...a, status: "accepted", code, decidedAt: iso(now()), decidedBy: me.name }); audit(me, "Ariza qabul qilindi", `${r.code} / ${code}`);
        notify({ org: a.orgId }, `${r.code}: arizangiz qabul qilindi. Kodingiz ${code}, uni boshqalarga bildirmang`, `my-${r.id}`);
      } else {
        const why = str(d.reason, "Rad etish sababi", { max: 1000 });
        db.put("apps", { ...a, status: "rejected", reason: why, decidedAt: iso(now()), decidedBy: me.name }); audit(me, "Ariza rad etildi", r.code, why);
        notify({ org: a.orgId }, `${r.code}: arizangiz rad etildi. Sabab: ${why}`);
      }
      return { ok: true };
    }],
    setPaid: [["coordinator", "director"], (me, d) => { const a = must("apps", d.id, "Ariza"); db.put("apps", { ...a, paid: !!d.paid }); audit(me, d.paid ? "To‘lov belgilandi" : "To‘lov belgisi olindi", round(a.roundId).code, a.code || ""); return { ok: true }; }],
    ship: [["coordinator", "director"], (me, d) => {
      const a = must("apps", d.id, "Ariza"), r = round(a.roundId); if (!["shipping", "results"].includes(r.stage) || a.status !== "accepted") fail("Namuna yuborish bosqichi emas.");
      const again = a.shipment ? [...(a.shipment.previous || []), { ...a.shipment, previous: undefined }] : [];
      db.put("apps", { ...a, shipment: { sentAt: iso(now()), sample: str(d.sample, "Namuna raqami", { max: 40 }), track: str(d.track, "Jo‘natma raqami", { req: false, max: 80 }), previous: again } });
      audit(me, again.length ? "Namuna qayta yuborildi" : "Namuna yuborildi", `${r.code} / ${a.code}`, d.sample);
      notify({ org: a.orgId }, `${r.code}: namuna yuborildi${d.track ? `, jo‘natma ${d.track}` : ""}. Qabul qilgach portalda tasdiqlang`, `my-${r.id}`); return { ok: true };
    }],
    remind: [["coordinator", "director"], (me, d) => {
      const r = round(d.id); if (r.stage !== "results") fail("Natija qabul qilish bosqichi emas.");
      const who = accepted(r.id).filter(a => !db.get("results", a.id)?.submittedAt);
      for (const a of who) notify({ org: a.orgId }, `${r.code}: natijangiz hali topshirilmagan, muddat ${r.dates.deadline}`, `my-${r.id}`);
      audit(me, "Eslatma yuborildi", r.code, `${who.length} ishtirokchi`); return { count: who.length };
    }],

    /* ---------- Statistika ---------- */
    saveChecks: [["coordinator", "tech"], (me, d) => {
      const r = round(d.id), an = r.analytes.find(a => a.id === d.analyteId) || fail("Ko‘rsatkich topilmadi."); if (r.stage === "published") fail("Raund yopilgan.");
      const sigma = num(d.sigma, "σpt", { min: 0 }); if (!(sigma > 0)) fail("σpt noldan katta bo‘lsin.");
      try {
        if (d.kind === "stability") an.stability = { first: d.first, last: d.last, sigma, by: me.name, at: iso(now()), result: stability(d.first, d.last, sigma) };
        else an.homogeneity = { rows: d.rows, sigma, by: me.name, at: iso(now()), result: homogeneity(d.rows, sigma) };
      } catch (e) { fail(e.message); }
      db.put("rounds", r); const x = d.kind === "stability" ? an.stability.result : an.homogeneity.result;
      audit(me, d.kind === "stability" ? "Barqarorlik hisoblandi" : "Birjinslilik hisoblandi", `${r.code}, ${an.name}`, x.ok ? "Mezon bajarildi" : "Mezon bajarilmadi"); return x;
    }],
    evaluate: [["coordinator"], (me, d) => {
      const r = round(d.id); if (r.stage !== "evaluation") fail("Raund baholash bosqichida emas.");
      if (r.review) fail("Baholash tasdiqqa yuborilgan. Avval qaytarib oling.");
      const res = db.list("results").filter(x => x.roundId === r.id && x.submittedAt), excl = d.excluded || {};
      const analytes = r.analytes.map(an => {
        const c = d.cfg?.[an.id] || an.cfg, n = (k, o) => num(c[k], `${an.name}: ${k}`, { req: false, ...o });
        const cfg = { xptMethod: ["consensus", "crm", "formulation", "reference", "expert"].includes(c.xptMethod) ? c.xptMethod : "consensus", xpt: n("xpt"), uxpt: n("uxpt", { min: 0 }), trace: str(c.trace, "Kuzatuvchanlik", { req: false, max: 500 }), sigmaMethod: str(c.sigmaMethod, "σpt usuli"), sigma: n("sigma", { min: 0 }), percent: n("percent", { min: 0 }), factor: n("factor", { min: 0 }), sR: n("sR", { min: 0 }), sr: n("sr", { min: 0 }), m: n("m", { min: 1 }), scoreType: ["auto", "z", "zp", "zeta", "en"].includes(c.scoreType) ? c.scoreType : "auto" };
        an.cfg = cfg;
        const all = res.map(x => ({ code: x.code, ...x.values[an.id] })).filter(x => x.raw);
        const ex = all.filter(x => excl[an.id]?.[x.code]).map(x => ({ code: x.code, raw: x.raw, reason: str(excl[an.id][x.code], `${x.code}: hisobdan chiqarish sababi`) })), out = new Set(ex.map(x => x.code));
        let e; try { e = evaluate({ ...cfg }, all.filter(x => !out.has(x.code))); } catch (err) { fail(`${an.name}: ${err.message}`); }
        for (const [k, t] of [["homogeneity", "Birjinslilik"], ["stability", "Barqarorlik"]]) {
          const q = an[k]?.result; if (!q) e.notes.push(`${t} tekshiruvi kiritilmagan.`); else if (!q.ok) e.notes.push(`${t} mezoni bajarilmagan${q.okExt ? " (kengaytirilgan mezon bajarilgan)" : ""}: xpt noaniqligiga ta’sirini baholang.`);
        }
        return { id: an.id, name: an.name, unit: an.unit, decimals: an.decimals, cfg, excluded: ex, ...e };
      });
      const ev = { at: iso(now()), by: me.name, byId: me.id, analytes, comment: str(d.comment, "Sharh", { req: false, max: 6000 }) };
      db.put("rounds", { ...r, evaluation: ev }); audit(me, "Baholash hisoblandi", r.code, analytes.map(a => `${a.name}: p=${a.p}`).join("; ")); return ev;
    }],
    sendReview: [["coordinator"], (me, d) => {
      const r = round(d.id); if (r.stage !== "evaluation" || !r.evaluation) fail("Avval baholashni hisoblang.");
      db.put("rounds", { ...r, review: !!d.on }); audit(me, d.on ? "Baholash tasdiqqa yuborildi" : "Baholash qaytarib olindi", r.code);
      if (d.on) notify({ roles: ["tech"] }, `${r.code}: baholash tasdiq kutmoqda`, `round-${r.id}-report`); return { ok: true };
    }],
    approve: [["tech"], (me, d) => {
      const r = round(d.id); if (r.stage !== "evaluation" || !r.review) fail("Tasdiqlash uchun yuborilgan baholash yo‘q.");
      if (r.evaluation.byId === me.id) fail("Hisobni bajargan shaxs uni o‘zi tasdiqlay olmaydi.", 403);
      if (!d.ok) { const why = str(d.reason, "Qaytarish sababi", { max: 1000 }); db.put("rounds", { ...r, review: false }); audit(me, "Baholash qaytarildi", r.code, why); notify({ roles: ["coordinator"] }, `${r.code}: baholash qaytarildi. ${why}`, `round-${r.id}-eval`); return { ok: true }; }
      const old = r.reports || [], v = old.length + 1;
      const rep = { no: `${r.code}-H${v}`, version: v, at: iso(now()), by: me.name, byId: me.id, replaces: old.at(-1)?.no || "", change: v > 1 ? r.reopenReason : "" };
      db.put("rounds", { ...r, stage: "published", review: false, report: rep, reports: [...old, { ...rep, evaluation: r.evaluation }] });
      const pr = db.get("programs", r.programId), sm = summary({ ...r, stage: "published" });
      if (v === 1 && pr.active) postNews("Raund", `${r.code}: raund yakunlandi`, `${pr.title} bo‘yicha yakuniy hisobot ishtirokchilarga ochildi.`, `${r.code} raundi yakunlandi, hisobot ishtirokchilar kabinetida.${sm ? `\n\nQatnashgan laboratoriyalar: ${sm.participants}.\nBaholangan natijalar: ${sm.results}, shundan ${sm.ok} % qoniqarli.` : ""}\n\nLaboratoriyalar nomi va kodlari e’lon qilinmaydi.`, `#program-${pr.id}`);
      audit(me, "Hisobot e’lon qilindi", rep.no); for (const a of accepted(r.id)) notify({ org: a.orgId }, `${r.code}: yakuniy hisobot tayyor`, `report-${r.id}`); return { ok: true };
    }],
    reopen: [["tech", "director"], (me, d) => {
      const r = round(d.id); if (r.stage !== "published") fail("Raund e’lon qilinmagan.");
      const why = str(d.reason, "O‘zgarish sababi", { max: 1000 }); db.put("rounds", { ...r, stage: "evaluation", reopenReason: why }); audit(me, "Hisobot tuzatishga ochildi", r.report.no, why);
      for (const a of accepted(r.id)) notify({ org: a.orgId }, `${r.report.no} hisoboti qaytarib olindi, tuzatilgan hisobot e’lon qilinadi. Sabab: ${why}`); return { ok: true };
    }],

    /* ---------- Yangiliklar va saytdan kelgan savollar ---------- */
    newsAll: [["coordinator", "director"], () => db.list("news").sort((a, b) => b.at.localeCompare(a.at))],
    saveNews: [["coordinator", "director"], (me, d) => {
      const old = d.id ? must("news", d.id, "Yangilik") : null, link = str(d.link, "Havola", { req: false, max: 500 });
      if (link && !/^https?:\/\/\S+$/.test(link) && !/^#[a-z0-9-]+$/i.test(link)) fail("Havola https:// bilan boshlansin.");
      const n = { id: old?.id || sys.id(), at: old?.at || iso(now()), kind: NEWS_KINDS.includes(d.kind) ? d.kind : NEWS_KINDS[0], title: str(d.title, "Sarlavha", { max: 200 }), summary: str(d.summary, "Qisqa mazmun", { max: 400 }), body: str(d.body, "Matn", { max: 20000 }), link, published: !!d.published, by: me.name };
      db.put("news", n); audit(me, old ? "Yangilik o‘zgartirildi" : "Yangilik qo‘shildi", n.title, n.published ? "Saytda" : "Yashirin"); return n;
    }],
    inquiries: [["coordinator", "director"], () => db.list("inquiries").sort((a, b) => (a.status !== "new") - (b.status !== "new") || b.at.localeCompare(a.at))],
    closeInquiry: [["coordinator", "director"], (me, d) => { const q = must("inquiries", d.id, "Savol"); db.put("inquiries", { ...q, status: "done", answer: str(d.answer, "Nima javob berildi", { max: 2000 }), doneBy: me.name, doneAt: iso(now()) }); audit(me, "Sayt savoliga javob berildi", q.name); return { ok: true }; }],

    /* ---------- Boshqaruv ---------- */
    labs: [["coordinator", "director"], () => db.list("orgs").sort((a, b) => (a.status !== "pending") - (b.status !== "pending") || a.name.localeCompare(b.name, undefined, { numeric: true })).map(o => ({ ...o, rounds: db.list("apps").filter(a => a.orgId === o.id && a.status === "accepted").length }))],
    decideLab: [["coordinator", "director"], (me, d) => {
      const o = must("orgs", d.id, "Laboratoriya"), st = d.accept ? "active" : "rejected";
      if (o.status === "ended") fail("Tasdiq bekor qilingan. Uni direktor qayta tiklaydi.");
      if (d.accept ? o.status === "active" : o.status !== "pending") fail("Laboratoriya arizasi allaqachon ko‘rib chiqilgan.");
      const reason = d.accept ? "" : str(d.reason, "Sabab", { max: 500 });
      db.put("orgs", { ...o, status: st, reason }); audit(me, d.accept ? "Laboratoriya tasdiqlandi" : "Laboratoriya rad etildi", o.name, reason);
      notify({ org: o.id }, d.accept ? "Laboratoriyangiz tasdiqlandi. Endi raundlarga ariza bera olasiz" : `Ro‘yxatdan o‘tish rad etildi. Sabab: ${reason}. Ma’lumotlarni tuzatib, qayta yuborishingiz mumkin`, d.accept ? "calendar" : "cabinet"); return { ok: true };
    }],
    // Namuna yuborish boshlanmagan raundlardagi arizalar bekor bo‘ladi. Boshlangan raund oxirigacha boradi: natija va hisobot laboratoriyada qoladi.
    endLab: [["director"], (me, d) => {
      const o = must("orgs", d.id, "Laboratoriya"); if (o.status !== "active") fail("Faqat tasdiqlangan laboratoriyaning tasdig‘i bekor qilinadi.");
      const reason = str(d.reason, "Sabab", { max: 500 }); let count = 0;
      for (const a of db.list("apps")) if (a.orgId === o.id && ["new", "accepted"].includes(a.status) && stageIx(round(a.roundId)) < 2) {
        db.put("apps", { ...a, status: "rejected", code: null, reason: `Tasdiq bekor qilingan: ${reason}`, decidedAt: iso(now()), decidedBy: me.name }); count++;
      }
      db.put("orgs", { ...o, status: "ended", reason, endedAt: iso(now()) }); audit(me, "Tasdiq bekor qilindi", o.name, count ? `${reason}. Bekor bo‘lgan arizalar: ${count}` : reason);
      notify({ org: o.id }, `Tasdiq bekor qilindi. Sabab: ${reason}`, "cabinet"); return { count };
    }],
    restoreLab: [["director"], (me, d) => {
      const o = must("orgs", d.id, "Laboratoriya"); if (o.status !== "ended") fail("Tasdiq bekor qilinmagan.");
      db.put("orgs", { ...o, status: "active", reason: "" }); audit(me, "Tasdiq qayta tiklandi", o.name);
      notify({ org: o.id }, "Tasdiq qayta tiklandi. Raundlarga yana ariza bera olasiz", "calendar"); return { ok: true };
    }],
    users: [["director"], () => db.list("users").map(({ pass, ...u }) => ({ ...u, org: u.orgId ? orgName(u.orgId) : "" })).sort((a, b) => (a.role === "lab") - (b.role === "lab") || a.name.localeCompare(b.name))],
    addUser: [["director"], (me, d) => {
      const mail = email(d.email); if (!STAFF.includes(d.role)) fail("Rolni tanlang."); if (db.list("users").some(u => u.email === mail)) fail("Bu email band.");
      const temp = sys.secret(); db.put("users", { id: sys.id(), email: mail, name: str(d.name, "F.I.Sh."), role: d.role, pass: sys.hash(temp), mustChange: true, at: iso(now()) }); audit(me, "Xodim qo‘shildi", mail, ROLES[d.role]); return { temp };
    }],
    resetUser: [["director"], (me, d) => { const u = must("users", d.id, "Foydalanuvchi"), temp = sys.secret(); if (u.owner) ownerOnly(me); db.put("users", { ...u, pass: sys.hash(temp), mustChange: true, epoch: (u.epoch || 0) + 1 }); audit(me, "Parol tiklandi", u.email); return { temp }; }],
    toggleUser: [["director"], (me, d) => { const u = must("users", d.id, "Foydalanuvchi"); if (u.id === me.id) fail("O‘zingizni o‘chira olmaysiz."); if (u.owner) ownerOnly(me); db.put("users", { ...u, disabled: !u.disabled, epoch: (u.epoch || 0) + 1 }); audit(me, u.disabled ? "Hisob yoqildi" : "Hisob o‘chirildi", u.email); return { ok: true }; }],
    audit: [["quality", "director"], (me, d) => db.list("audit").sort((a, b) => b.at.localeCompare(a.at)).filter(a => !d.q || `${a.user} ${a.action} ${a.target} ${a.detail}`.toLowerCase().includes(String(d.q).toLowerCase())).slice(0, 300).map(a => me.role === "quality" && a.role === "lab" ? { ...a, user: "Laboratoriya" } : a)],
    /* ---------- Taqdimot uchun namuna ma’lumotlar ---------- */
    // Generator alohida xotirada ishlaydi, haqiqiy yozuvlarga tegmaydi. Qo‘shilgan idlar "sample" yozuvida saqlanadi.
    loadSample: [["director"], me => {
      ownerOnly(me);
      if (!sys.seed) fail("Bu nusxada namuna yuklash yoqilmagan."); if (db.get("sample", "main")) fail("Namuna ma’lumotlar allaqachon yuklangan.");
      const M = {}, c = x => x && structuredClone(x);
      sys.seed({ list: k => Object.values(M[k] || {}).map(c), get: (k, i) => c(M[k]?.[i]), put: (k, o) => { (M[k] ??= {})[o.id] = c(o); return o; } }, sys);
      for (const [k, f, n] of [["programs", "code", "Dastur kodi"], ["rounds", "code", "Raund kodi"], ["users", "email", "Email"]]) { const used = new Set(db.list(k).map(x => x[f])), x = Object.values(M[k]).find(x => used.has(x[f])); if (x) fail(`${n} band: ${x[f]}. Namuna yuklanmadi.`); }
      // Namuna direktori kerak emas: uning xabarlari shu administratorga beriladi. Namuna paroli kodda ochiq, shuning uchun almashtiriladi.
      const boss = Object.values(M.users).find(u => u.role === "director").id, pass = sys.hash(sys.secret() + sys.secret()); delete M.users[boss];
      for (const u of Object.values(M.users)) u.pass = pass;
      for (const n of Object.values(M.notes)) if (n.userId === boss) n.userId = me.id;
      const no0 = Math.max(0, ...db.list("tickets").map(t => Number(t.no.split("-")[2]) || 0));
      for (const [i, t] of Object.values(M.tickets).entries()) { const old = t.no; t.no = `${old.slice(0, 8)}${String(no0 + i + 1).padStart(3, "0")}`; for (const n of Object.values(M.notes)) n.text = n.text.replace(old, t.no); for (const a of Object.values(M.audit)) if (a.target === old) a.target = t.no; }
      const s = settings(), filled = {}; for (const [k, v] of Object.entries(M.settings.main)) if (k !== "id" && !s[k] && v) filled[k] = v;
      db.put("settings", { ...s, ...filled }); delete M.settings;
      const ids = []; for (const [k, all] of Object.entries(M)) for (const o of Object.values(all)) { db.put(k, o); ids.push(o.id); }
      db.put("sample", { id: "main", at: iso(now()), ids, filled }); audit(me, "Namuna ma’lumotlar yuklandi", "Portal", `${ids.length} yozuv`);
      return { count: ids.length };
    }],
    removeSample: [["director"], me => {
      ownerOnly(me);
      const s = db.get("sample", "main") || fail("Namuna ma’lumotlar yuklanmagan."), ids = new Set(s.ids), colls = ["programs", "images", "rounds", "orgs", "users", "apps", "results", "feedback", "tickets", "notes", "news", "inquiries", "audit"];
      // Namunaga keyin ulangan yozuvlar ham (masalan, namuna dasturida ochilgan raund) egasiz qolmasligi uchun birga o‘chadi. Jurnalda haqiqiy xodim yozuvlari qoladi.
      const mine = (k, x) => ids.has(x.id) || (k === "audit" ? ids.has(x.userId) : [x.programId, x.roundId, x.orgId, x.userId, ...String(x.link || "").split("-")].some(i => i && ids.has(i)));
      let count = 0; for (const k of colls) for (const x of db.list(k)) if (mine(k, x)) { ids.add(x.id); db.del(k, x.id); count++; }
      const st = settings(); for (const [k, v] of Object.entries(s.filled)) if (st[k] === v) st[k] = "";
      db.put("settings", st); db.del("sample", "main"); audit(me, "Namuna ma’lumotlar olib tashlandi", "Portal", `${count} yozuv`);
      return { count };
    }],
    settings: [["director"], () => settings()],
    saveSettings: [["director"], (me, d) => { const s = { id: "main" }; for (const [k, n] of [["name", "Portal nomi"], ["legal", "Yuridik nomi"], ["address", "Manzil"], ["phone", "Telefon"], ["email", "Email"], ["accreditation", "Akkreditatsiya"], ["hours", "Ish vaqti"]]) s[k] = str(d[k], n, { req: k === "name" }); s.about = str(d.about, "Provayder haqida", { req: false, max: 5000 }); db.put("settings", s); audit(me, "Sozlamalar o‘zgartirildi", s.name); return s; }],
  };

  /** Ko‘rish rejimi: as = "guest", xodim roli yoki "lab:<tashkilot id>". Faqat super administrator uchun, faqat o‘qish. */
  const viewer = (real, action, as) => {
    if (!real || real.disabled) fail("Avval tizimga kiring.", 401);
    if (real.role !== "director" || !real.owner || real.mustChange) fail("Bu amal uchun ruxsatingiz yo‘q.", 403);
    if (!VIEW.includes(action)) fail("Ko‘rish rejimida o‘zgartirib bo‘lmaydi.", 403);
    if (as === "guest") return null;
    if (as.startsWith("lab:")) { const o = must("orgs", as.slice(4), "Laboratoriya"); return { id: "", view: true, role: "lab", orgId: o.id, name: o.contact, email: o.email }; }
    if (!STAFF.includes(as)) fail("Bunday rol yo‘q.");
    return { id: "", view: true, role: as, name: ROLES[as], email: "" };
  };

  return {
    call(userId, action, data = {}, as = "") {
      const def = Object.hasOwn(A, action) ? A[action] : fail("Bunday amal yo‘q.", 404);
      const real = userId ? db.get("users", userId) : null, me = as ? viewer(real, action, String(as)) : real;
      if (def[0] !== "public") {
        if (!me || me.disabled) fail("Avval tizimga kiring.", 401);
        if (def[0] !== "any" && !def[0].includes(me.role)) fail("Bu amal uchun ruxsatingiz yo‘q.", 403);
        if (me.mustChange && !["me", "changePassword"].includes(action)) fail("Avval vaqtinchalik parolni almashtiring.", 403);
      }
      return def[1](me, data && typeof data === "object" ? data : {});
    },
    audit,
    /** Super administrator bo‘lmasa, uni belgilaydi: ADMIN_EMAIL egasi, topilmasa eng birinchi direktor. */
    ensureOwner(mail) {
      const all = db.list("users").filter(u => u.role === "director"); if (all.some(u => u.owner)) return;
      const u = all.find(x => x.email === mail) || all.find(x => !x.disabled); if (!u) return;
      db.put("users", { ...u, owner: true }); audit(null, "Super administrator belgilandi", u.email);
    },
  };
}
