// Namuna ma’lumotlar. Barcha tashkilotlar, odamlar va natijalar o‘ylab topilgan.
import { createApp, localDate, PLAN_ITEMS } from "./app.js";
export const DEMO_PASSWORD = "namuna-2026";
export const DEMO_USERS = { lab: "lab3@namuna.uz", coordinator: "koordinator@namuna.uz", tech: "texnik@namuna.uz", quality: "sifat@namuna.uz", director: "direktor@namuna.uz" };

export function seed(db, sys) {
  const real = sys.now(), D = 864e5, H = sys.hash(DEMO_PASSWORD);
  let T = real - 420 * D, n = 0, r = 20261;
  const rnd = () => { r = (r * 1103515245 + 12345) % 2147483648; return r / 2147483648; };
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const app = createApp(db, { ...sys, now: () => T, id: () => "d" + (n++).toString(36), random: rnd, hash: () => H });
  const at = d => localDate(real + d * D), go = d => { T = real + d * D; };

  db.put("settings", { id: "main", name: "Malaka tekshiruvi portali", legal: "Namuna provayder", address: "Toshkent shahri", phone: "+998 71 555 01 00", email: "aloqa@namuna.uz", accreditation: "", hours: "Dushanba–juma, 9:00–18:00", about: "Namuna provayder laboratoriyalar uchun malaka tekshiruvi dasturlarini tashkil qiladi. Biz ishtirokchilarga sinov xizmati ko‘rsatmaymiz, shuning uchun natijalarni xolis baholaymiz.\n\nIshimiz ISO/IEC 17043 talablari asosida tuzilgan: har bir raund uchun reja, namunalarning birjinsliligi va barqarorligi tekshiruvi, ISO 13528 bo‘yicha statistik baholash hamda mustaqil tasdiqlangan hisobot." });
  const staff = {};
  for (const [role, name] of [["director", "Rustam Aliyev"], ["coordinator", "Nodira Karimova"], ["tech", "Sherzod Yusupov"], ["quality", "Malika Tosheva"]]) {
    staff[role] = "u" + role; db.put("users", { id: staff[role], email: DEMO_USERS[role], name, role, pass: H, at: new Date(T).toISOString() });
  }
  const C = staff.coordinator, X = staff.tech;
  const regions = ["Toshkent shahri", "Samarqand", "Buxoro", "Farg‘ona", "Andijon", "Namangan", "Navoiy", "Qashqadaryo", "Surxondaryo", "Xorazm", "Jizzax", "Sirdaryo", "Toshkent viloyati", "Qoraqalpog‘iston", "Toshkent shahri", "Samarqand"];
  const people = ["Aziz Rahimov", "Dilnoza Ergasheva", "Bekzod Nazarov", "Gulnora Saidova", "Jasur Umarov", "Kamola Ismoilova", "Otabek Qodirov", "Sevara Xolmatova", "Ulug‘bek Sobirov", "Zilola Hamidova", "Farrux Jo‘rayev", "Nargiza Mirzayeva", "Sanjar Tursunov", "Lola Abdullayeva", "Anvar Yo‘ldoshev", "Shahnoza Raxmatova"];
  const labs = people.map((contact, i) => {
    app.call(null, "register", { org: `Namuna sinov markazi №${i + 1}`, stir: String(300100200 + i * 37), lab: "Elektrotexnika mahsulotlarini sinash laboratoriyasi", region: regions[i], address: `${regions[i]}, Sinov ko‘chasi, ${i + 1}-uy`, accreditation: "", contact, phone: `+998 71 555 01 ${String(i + 10)}`, email: `lab${i + 1}@namuna.uz`, password: DEMO_PASSWORD, agree: true });
    const u = db.list("users").find(q => q.email === `lab${i + 1}@namuna.uz`);
    if (i < 15) app.call(C, "decideLab", { id: u.orgId, accept: true });
    return { uid: u.id, org: u.orgId, bias: gauss() * 0.55 };
  });
  labs[2].bias = 0.7;

  const base = { criteria: "Shu ko‘rsatkichlarni sinaydigan har qanday laboratoriya. Akkreditatsiya shart emas.", confidentiality: "Har bir ishtirokchi tasodifiy kod oladi. Hisobotda faqat kodlar ko‘rsatiladi. Kod kimga tegishliligini faqat koordinator va rahbar biladi.", active: true };
  const plan = PLAN_ITEMS.map((_, i) => ["Koordinator N. Karimova, texnik rahbar Sh. Yusupov", "Birjinslilik sinovi: shartnoma asosidagi laboratoriya", base.criteria, "12 dan 20 tagacha sinov laboratoriyasi", "Namunani odatdagi usulda ikki marta sinash, o‘rtacha qiymat va kengaytirilgan noaniqlikni topshirish", "Dastur tavsifida ko‘rsatilgan", "Muhit harorati, kontakt qarshiligi, tarmoq kuchlanishi, asboblarni kalibrlash", "Bir partiyadan tanlash, quruq xonada saqlash, zarbdan himoyalangan qadoqda yuborish", "Zavod yorlig‘i yopilgan namunalar, tasodifiy kodlar", "Yuborish xabari, yo‘riqnoma, yakuniy hisobot", "Yiliga ikki marta", "Yo‘riqnomaga muvofiq", "10 namuna, ikki takror, ISO 13528 B ilova", "Portaldagi elektron shakl", "A algoritmi, z va z′", "Referent laboratoriya qiymati yoki konsensus", "Usul natija bilan birga so‘raladi, guruhlar solishtiriladi", "|z| ≤ 2 qoniqarli, 2 < |z| < 3 shubhali, |z| ≥ 3 qoniqarsiz", "Oraliq hisobot berilmaydi", "Faqat ishtirokchilarga", "Zaxira namunadan qayta yuboriladi"][i]);
  const prog = (d, full = true) => app.call(C, "saveProgram", { ...base, ...d, plan: full ? plan : plan.map((x, i) => i < 16 ? x : "") });
  const cable = prog({ code: "MT-KABEL", title: "Kabel va simlarni sinash", field: "Kabel mahsulotlari", matrix: "PVX izolyatsiyali mis sim 1×2,5 mm²", objective: "Kabel mahsulotlarining tomir qarshiligi va izolyatsiya ko‘rsatkichlarini aniqlashda laboratoriyalar natijasining to‘g‘riligini baholash.", assigned: "Tomir qarshiligi: referent laboratoriya qiymati. Izolyatsiya ko‘rsatkichlari: ishtirokchilar robast o‘rtachasi (A algoritmi).", evaluation: "z yoki z′. |z| ≤ 2 qoniqarli, 2 < |z| < 3 shubhali, |z| ≥ 3 qoniqarsiz.", frequency: "Yiliga 2 marta", analytes: [{ name: "Tomir qarshiligi, 20 °C", unit: "Om/km", decimals: 2 }, { name: "Izolyatsiya qalinligi", unit: "mm", decimals: 3 }, { name: "Izolyatsiyaning uzilish mustahkamligi", unit: "N/mm²", decimals: 1 }] });
  const led = prog({ code: "MT-LED", title: "LED lampalar parametrlari", field: "Yoritish texnikasi", matrix: "LED lampa E27, 9 W, 100 soat yondirilgan", objective: "LED lampalarning quvvati va yorug‘lik oqimini o‘lchash malakasini baholash.", assigned: "Ishtirokchilar robast o‘rtachasi (A algoritmi).", evaluation: "z yoki z′, σpt oldindan belgilanadi.", frequency: "Yiliga 1 marta", analytes: [{ name: "Iste’mol quvvati", unit: "W", decimals: 2 }, { name: "Yorug‘lik oqimi", unit: "lm", decimals: 0 }] });
  const home = prog({ code: "MT-MAISHIY", title: "Maishiy elektr jihozlar xavfsizligi", field: "Maishiy texnika", matrix: "Elektr choynak, 2000 W, 230 V", objective: "Maishiy jihozlarning iste’mol quvvati va sirqish tokini o‘lchash malakasini baholash.", assigned: "Ishtirokchilar robast o‘rtachasi (A algoritmi).", evaluation: "z yoki z′, σpt raund natijalaridan yoki oldindan belgilanadi.", frequency: "Yiliga 1 marta", analytes: [{ name: "Iste’mol quvvati", unit: "W", decimals: 0 }, { name: "Sirqish toki", unit: "mA", decimals: 3 }] });
  const meter = prog({ code: "MT-MULTIMETR", title: "Raqamli multimetrni kalibrlash", field: "Kalibrlash", matrix: "Raqamli multimetr, navbat bilan yuboriladi", objective: "Elektr kattaliklar bo‘yicha kalibrlash laboratoriyalarining o‘lchash imkoniyatini baholash.", assigned: "Referent laboratoriya qiymati, metrologik kuzatuvchan.", evaluation: "En. |En| < 1 qoniqarli.", frequency: "Yiliga 1 marta", analytes: [{ name: "10 V o‘zgarmas kuchlanishdagi xato", unit: "mV", decimals: 3 }] }, false);

  const instr = "1. Namunani kelgan kuni qabul qilib, holati va qadog‘ini portalda tasdiqlang.\n2. Sinovdan oldin namunani 23 ± 5 °C haroratli quruq xonada kamida 24 soat ushlab turing.\n3. Kundalik usulingizda sinang. Tomir qarshiligini 20 °C ga keltiring, tarmoqqa ulanadigan jihozlarni nominal kuchlanishda o‘lchang.\n4. Kuchlanish ostidagi sinovlarda elektr xavfsizligi qoidalariga rioya qiling.\n5. Ikki takrorning o‘rtachasini ko‘rsatilgan kasr xonalarigacha yozing. Kengaytirilgan noaniqlik U va qamrov koeffitsiyenti k ni qo‘shing.\n6. Natijani boshqa ishtirokchilar bilan muhokama qilmang.";
  const make = (p, code, d, more = {}) => {
    const { id } = app.call(C, "saveRound", { programId: p.id, code, regOpen: at(d[0]), regClose: at(d[1]), ship: at(d[2]), deadline: at(d[3]), report: at(d[4]), price: "Kelishuv asosida", capacity: 20, instruction: instr, announced: true, ...more });
    return id;
  };
  const move = id => { const w = app.call(C, "moveStage", { id, confirm: true }); return w; };
  const conf = ["GOST IEC", "IEC", "Ichki usul"];
  const an = id => db.get("rounds", id).analytes;
  function run(id, d, truth, upto, who = 14) {
    go(d[0]); move(id);
    for (const l of labs.slice(0, who)) app.call(l.uid, "apply", { roundId: id });
    go(d[1]); const apps = db.list("apps").filter(a => a.roundId === id);
    for (const a of apps) { app.call(C, "decideApp", { id: a.id, accept: true }); app.call(C, "setPaid", { id: a.id, paid: true }); }
    go(d[2]); move(id);
    apps.forEach((a, i) => app.call(C, "ship", { id: a.id, sample: `N-${String(i + 1).padStart(2, "0")}`, track: `UZ${100200 + i}` }));
    an(id).forEach((x, i) => {
      const [m, s] = truth[i], f = v => Number(v.toFixed(4));
      app.call(C, "saveChecks", { id, analyteId: x.id, kind: "homogeneity", sigma: s, rows: Array.from({ length: 10 }, () => { const b = m + gauss() * s * 0.1; return [f(b + gauss() * s * 0.2), f(b + gauss() * s * 0.2)]; }) });
    });
    move(id); go(d[2] + 3);
    for (const [i, a] of apps.entries()) if (i !== 2 || upto !== "results") app.call(labs[i].uid, "receive", { appId: a.id, condition: "good" });
    apps.forEach((a, i) => {
      if (upto === "results" && (i > 8 || i === 2)) return;
      go(upto === "results" ? d[2] + 4 : d[3] - 5 + rnd() * 4);
      const values = Object.fromEntries(an(id).map((x, j) => {
        const [m, s] = truth[j]; let e = labs[i].bias + gauss() * 0.75;
        if (i === 7 && j === 1) e = 3.6; if (i === 11 && j === 0) e = -2.5; if (i === 2 && truth[j][2]) e = truth[j][2];
        return [x.id, { raw: (m + e * s).toFixed(x.decimals).replace(".", ","), U: (s * (0.7 + rnd() * 0.8)).toFixed(x.decimals + 1), k: 2, method: conf[Math.floor(rnd() * 3)] }];
      }));
      app.call(labs[i].uid, "saveResults", { appId: a.id, values, analyst: "Sinovchi", testedAt: localDate(T), submit: true });
    });
    if (upto === "results") return;
    go(d[3] + 1);
    an(id).forEach((x, i) => { const [m, s] = truth[i], g = () => Number((m + gauss() * s * 0.05).toFixed(4)); app.call(C, "saveChecks", { id, analyteId: x.id, kind: "stability", sigma: s, first: [g(), g(), g()], last: [g(), g(), g()] }); });
    move(id); if (upto === "evaluation") return;
    go(d[4] - 1); app.call(C, "evaluate", { id, cfg: Object.fromEntries(an(id).map((x, i) => [x.id, truth[i][3]])), comment: "Natijalarning aksariyati qoniqarli. Shubhali yoki qoniqarsiz baho olgan laboratoriyalarga o‘lchash asboblarining kalibrlanganini, ulash sxemasini va haroratga tuzatishni qayta tekshirish tavsiya etiladi." });
    app.call(C, "sendReview", { id, on: true }); app.call(X, "approve", { id, ok: true });
  }
  const cons = { xptMethod: "consensus", scoreType: "auto" };
  const wcfg = (R, k) => [[R, 0.06, k[0], { xptMethod: "reference", xpt: R, uxpt: 0.007, trace: "Referent laboratoriya, kalibrlangan mikroommetr", sigmaMethod: "prescribed", sigma: 0.06, scoreType: "auto" }], [0.862, 0.025, k[1], { ...cons, sigmaMethod: "percent", percent: 3 }], [15.8, 0.7, k[2], { ...cons, sigmaMethod: "precision", sR: 0.75, sr: 0.35, m: 2 }]];
  const rounds = [
    [cable, "KABEL-2025-2", [-400, -380, -370, -345, -325], wcfg(7.21, [0.5, 0.6, -0.4]), "published", 13],
    [led, "LED-2026-1", [-270, -250, -240, -215, -195], [[9.12, 0.1, 0.7, { ...cons, sigmaMethod: "prescribed", sigma: 0.1 }], [812, 16, 1.1, { ...cons, sigmaMethod: "prescribed", sigma: 16 }]], "published", 12],
    [cable, "KABEL-2026-1", [-150, -130, -120, -95, -75], wcfg(7.28, [0.9, 1.5, -0.2]), "published", 14],
    [home, "MAISHIY-2026-1", [-75, -55, -45, -4, 14], [[1985, 20, 0.6], [0.214, 0.015, -0.8]], "evaluation", 13],
    [cable, "KABEL-2026-2", [-45, -20, -12, 12, 30], [[7.17, 0.06], [0.848, 0.025], [16.3, 0.7]], "results", 14],
  ];
  for (const [p, code, d, truth, upto, who] of rounds) { go(d[0] - 15); run(make(p, code, d), d, truth, upto, who); }
  go(-12); const open = make(led, "LED-2027-1", [-10, 21, 32, 60, 80]); go(-10); move(open);
  for (const i of [0, 4, 5]) { go(-8 + i); app.call(labs[i].uid, "apply", { roundId: open, note: i === 4 ? "Namunani juma kunigacha qabul qilamiz." : "" }); }
  go(-6); make(meter, "MULTIMETR-2027-1", [25, 50, 65, 125, 150], { capacity: 10 });
  go(-60); const pub = db.list("rounds").find(q => q.code === "KABEL-2026-1").id;
  app.call(labs[7].uid, "openTicket", { kind: "complaint", roundId: pub, text: "Izolyatsiya qalinligi bo‘yicha z′ qiymatimiz shubhali chiqdi. Hisob qanday bajarilganini tushuntirib berishingizni so‘raymiz." });
  const t1 = db.list("tickets")[0].id; go(-58); app.call(staff.quality, "ackTicket", { id: t1 }); go(-50);
  app.call(staff.quality, "closeTicket", { id: t1, finding: "Hisob qayta tekshirildi, xato topilmadi. Tayinlangan qiymat A algoritmi bilan olingan.", decision: "Laboratoriyaga hisoblash tartibi yuborildi. Natija o‘zgarmaydi." });
  go(-1); app.call(labs[2].uid, "openTicket", { kind: "complaint", roundId: "", text: "Namuna kuryerdan kechikib keldi, yetkazish muddati haqida oldinroq xabar berilsa." });
  const words = ["Yo‘riqnoma tushunarli, muddatlar qulay.", "Hisobotdagi grafiklar foydali bo‘ldi.", "", "Sim bo‘lagi biroz uzunroq bo‘lsa, takroriy sinov uchun yetardi.", ""];
  for (const q of db.list("rounds").filter(q => q.stage === "published")) { T = Date.parse(q.report.at) + 3 * D; for (const [i, a] of db.list("apps").filter(a => a.roundId === q.id).slice(0, 5).entries()) app.call(labs[i].uid, "sendFeedback", { appId: a.id, instruction: 5 - (i % 2), sample: i === 3 ? 3 : 5, report: 4 + (i % 2), text: words[i] }); }
  const news = [
    [-90, "Standart", "Konsensus qiymat uchun kamida 12 ishtirokchi", "O‘ZAK.R-11 tayinlangan qiymatni tanlash tartibini belgilaydi.", "O‘zbekiston akkreditatsiya markazining O‘ZAK.R-11 qo‘llanmasida (02-00 tahrir) tayinlangan qiymat manbalari afzallik tartibida keltirilgan: sertifikatlangan standart namuna, qiymati oldindan ma’lum namuna tayyorlash, etalon bo‘yicha kalibrlash, ekspert laboratoriya qiymati, so‘ng kamida 12 ishtirokchi natijasidan robast baho.\n\nShuning uchun ishtirokchilar soni ko‘p bo‘lgan raundlarda baho ishonchliroq chiqadi. Hamkasb laboratoriyalaringizga ham raund haqida xabar bering.", ""],
    [-52, "Maslahat", "Natija topshirishda eng ko‘p uchraydigan to‘rt xato", "Birlik, kasr xonalari, noaniqlik va muddat.", "1. Birlik. Natijani yo‘riqnomadagi birlikda bering, mA o‘rniga µA yozilsa natija qo‘pol xato hisoblanadi.\n2. Kasr xonalari. Portalda ko‘rsatilgan sondan ortiq yoki kam yaxlitlamang.\n3. Noaniqlik. U kengaytirilgan noaniqlik, unga qamrov koeffitsiyenti k ni qo‘shib yozing.\n4. Muddat. Oxirgi kunga qoldirmang: muddatdan keyin portal natija qabul qilmaydi.", ""],
    [-3, "E’lon", "2027-yil raundlari jadvali e’lon qilindi", "LED lampalar va multimetrni kalibrlash raundlari rejaga kiritildi.", "2027-yil uchun dastlabki raundlar jadvalga qo‘yildi. LED lampalar bo‘yicha arizalar hozir qabul qilinmoqda, multimetrni kalibrlash raundiga ariza qabul qilish keyinroq ochiladi.\n\nKerakli dasturni topmagan bo‘lsangiz, aloqa sahifasidan taklif yuboring.", "#calendar"],
  ];
  for (const [d, kind, title, sum, body, link] of news) { go(d); app.call(C, "saveNews", { kind, title, summary: sum, body, link, published: true }); }
  go(-2); app.call(null, "ask", { kind: "program", name: "Botir Olimov", org: "Namuna elektr buyumlari zavodi", contact: "+998 71 555 01 77", text: "Rozetka va vilkalarning qizishi bo‘yicha dastur ochish rejangiz bormi?", agree: true });
  go(-1); app.call(null, "ask", { kind: "question", name: "Madina Sultonova", org: "Namuna elektr sinov markazi", contact: "+998 71 555 01 78", text: "Akkreditatsiyasi yo‘q laboratoriya ham raundda qatnasha oladimi?", agree: true });
  go(-5); app.call(null, "ask", { kind: "partner", name: "Ravshan Aminov", org: "Namuna metrologiya xizmati", contact: "+998 71 555 01 79", text: "Referent laboratoriya sifatida hamkorlik qilmoqchimiz.", agree: true });
  app.call(C, "closeInquiry", { id: db.list("inquiries").find(q => q.kind === "partner").id, answer: "Telefon orqali bog‘lanildi, uchrashuv belgilandi." });
  for (const x of db.list("notes")) if (Date.parse(x.at) < real - 14 * D) db.put("notes", { ...x, read: true });
}
