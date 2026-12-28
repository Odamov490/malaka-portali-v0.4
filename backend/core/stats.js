// ISO 13528:2022 bo‘yicha statistik hisoblar. Tashqi kutubxonasiz, brauzerda ham, serverda ham bir xil ishlaydi.

export const sum = a => a.reduce((s, x) => s + x, 0);
export const mean = a => sum(a) / a.length;
export const variance = a => { const m = mean(a); return sum(a.map(x => (x - m) ** 2)) / (a.length - 1); };
export const sd = a => Math.sqrt(variance(a));
export const median = a => {
  const s = [...a].sort((x, y) => x - y), h = s.length >> 1;
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
};
export const madE = a => { const m = median(a); return 1.483 * median(a.map(x => Math.abs(x - m))); };

/** C.3.1 — A algoritmi: robast o‘rtacha x* va robast standart og‘ish s*. */
export function algorithmA(data) {
  const p = data.length;
  if (p < 2) return { x: p ? data[0] : NaN, s: NaN, iterations: 0, p };
  let x = median(data), s = madE(data), n = 0;
  // Natijalarning yarmidan ko‘pi bir xil bo‘lsa MAD = 0 bo‘ladi: oddiy standart og‘ishdan boshlanadi.
  if (s === 0) s = sd(data);
  if (s === 0) return { x, s: 0, iterations: 0, p };
  for (; n < 1000; n++) {
    const d = 1.5 * s;
    const w = data.map(v => Math.min(x + d, Math.max(x - d, v)));
    const x1 = mean(w), s1 = 1.134 * sd(w);
    const done = Math.abs(x1 - x) <= 1e-9 * s && Math.abs(s1 - s) <= 1e-9 * s;
    x = x1; s = s1;
    if (done || s === 0) break;
  }
  return { x, s, iterations: n + 1, p };
}

/** C.5.2 — Qn usuli bo‘yicha standart og‘ish. h = [p/2] + 1 (Croux va Rousseeuw). */
export function qn(data) {
  const p = data.length;
  if (p < 2) return NaN;
  const d = [];
  for (let i = 0; i < p; i++) for (let j = i + 1; j < p; j++) d.push(Math.abs(data[i] - data[j]));
  d.sort((a, b) => a - b);
  const h = Math.floor(p / 2) + 1, k = h * (h - 1) / 2;
  const small = { 2: 0.399356, 3: 0.99365, 4: 0.51321, 5: 0.84401, 6: 0.6122, 7: 0.85877, 8: 0.66993, 9: 0.87344, 10: 0.72014, 11: 0.88906, 12: 0.75743 };
  const r = p % 2
    ? (1.6019 + (-2.128 - 5.172 / p) / p) / p
    : (3.6756 + (1.965 + (6.987 - 77 / p) / p) / p) / p;
  return 2.2219 * d[k - 1] * (small[p] ?? 1 / (r + 1));
}

const F1 = [2.10, 2.01, 1.94, 1.88, 1.83, 1.79, 1.75, 1.72, 1.69, 1.67, 1.64, 1.62, 1.60, 1.59];
const F2 = [1.43, 1.25, 1.11, 1.01, 0.93, 0.86, 0.80, 0.75, 0.71, 0.68, 0.64, 0.62, 0.59, 0.57];
const C95 = [.727, .680, .638, .602, .570, .541, .515, .492, .471, .452, .434, .418, .403, .389];
const C99 = [.838, .794, .754, .718, .684, .653, .624, .599, .575, .553, .532, .514, .496, .480];

/** B ilova — birjinslilik. rows: har bir namuna uchun ikkita natija [[x1, x2], …]. */
export function homogeneity(rows, sigma) {
  const g = rows.length;
  if (g < 7 || g > 20) throw new Error("Birjinslilik uchun 7 tadan 20 tagacha namuna kerak (odatda kamida 10 ta).");
  if (rows.some(r => r.length !== 2 || r.some(v => !Number.isFinite(v)))) throw new Error("Har bir namunada aynan ikkita son bo‘lishi kerak.");
  const means = rows.map(mean), vars = rows.map(variance);
  const sx2 = variance(means), sw2 = mean(vars), ss2 = Math.max(0, sx2 - sw2 / 2), ss = Math.sqrt(ss2);
  const i = g - 7, total = sum(vars), cochran = total ? Math.max(...vars) / total : 0;
  const out = { g, mean: mean(means), sx: Math.sqrt(sx2), sw: Math.sqrt(sw2), ss, cochran, c95: C95[i], c99: C99[i], outlier: cochran > C99[i] };
  if (sigma > 0) {
    out.limit = 0.3 * sigma;
    out.ok = ss <= out.limit;
    out.limitExt = Math.sqrt(F1[i] * out.limit ** 2 + F2[i] * sw2);
    out.okExt = ss <= out.limitExt;
    out.repeatOk = Math.sqrt(sw2) <= 0.5 * sigma;
  }
  return out;
}

/** B ilova — barqarorlik: |ȳ1 − ȳ2| ≤ 0,3σpt. Kengaytirilgan mezon ikki o‘rtachaning noaniqligini ham hisobga oladi. */
export function stability(first, last, sigma) {
  if (first.length < 2 || last.length < 2) throw new Error("Raund boshi va oxiri uchun kamida ikkitadan natija kerak.");
  const y1 = mean(first), y2 = mean(last), diff = Math.abs(y1 - y2);
  const u = Math.sqrt(variance(first) / first.length + variance(last) / last.length);
  const limit = 0.3 * sigma, limitExt = limit + 2 * u;
  return { y1, y2, diff, limit, limitExt, ok: diff <= limit, okExt: diff <= limitExt };
}

/** 8.4 — Horwitz modeli, Thompson tuzatmasi. c va natija bir xil birlikda; factor — massa ulushiga o‘tkazish (mg/kg = 1e-6). */
export function horwitz(value, factor) {
  const c = value * factor;
  if (!(c > 0) || c > 1) return NaN;
  const s = c < 1.2e-7 ? 0.22 * c : c <= 0.138 ? 0.02 * c ** 0.8495 : 0.01 * Math.sqrt(c);
  return s / factor;
}

/** 8.5 — σpt = √(σR² − σr²(1 − 1/m)). */
export const sigmaFromPrecision = (sR, sr, m) => Math.sqrt(sR ** 2 - sr ** 2 * (1 - 1 / m));

export const score = {
  z: (x, X, s) => (x - X) / s,
  zp: (x, X, s, u) => (x - X) / Math.hypot(s, u),
  zeta: (x, X, ux, u) => (x - X) / Math.hypot(ux, u),
  en: (x, X, Ux, U) => (x - X) / Math.hypot(Ux, U),
};
export function verdict(kind, v) {
  if (!Number.isFinite(v)) return "none";
  const a = Math.abs(v);
  if (kind === "en") return a < 1 ? "ok" : "bad";
  return a <= 2 ? "ok" : a < 3 ? "warn" : "bad";
}

/** Yadro zichligi (10.3): keng polosa 0,75·s*, bir nechta moda bor-yo‘qligini ko‘rish uchun. */
export function kde(data, s, steps = 120) {
  if (data.length < 3) return null;
  const h = 0.75 * (s > 0 ? s : sd(data));
  if (!(h > 0)) return null;
  const m = median(data), lo = m - 5 * h / 0.75, hi = m + 5 * h / 0.75, pts = [];
  for (let i = 0; i <= steps; i++) {
    const x = lo + (hi - lo) * i / steps;
    pts.push([x, sum(data.map(d => Math.exp(-0.5 * ((x - d) / h) ** 2))) / (data.length * h * Math.sqrt(2 * Math.PI))]);
  }
  const top = Math.max(...pts.map(p => p[1]));
  const modes = pts.filter((p, i) => p[1] > 0.15 * top && i && i < steps && p[1] > pts[i - 1][1] && p[1] >= pts[i + 1][1]).map(p => p[0]);
  return { pts, modes, h };
}

/**
 * Bitta ko‘rsatkichni to‘liq baholash.
 * cfg: { xptMethod, xpt, uxpt, sigmaMethod, sigma, percent, factor, sR, sr, m, scoreType }
 * results: [{ code, value, U, k }] — value son bo‘lmasa (masalan "<0,1") hisobga kirmaydi.
 */
export function evaluate(cfg, results) {
  const num = results.filter(r => Number.isFinite(r.value)), data = num.map(r => r.value), p = data.length;
  const notes = [];
  if (!p) throw new Error("Sonli natija yo‘q.");
  const a = algorithmA(data), q = qn(data);
  let xpt, u;
  if (cfg.xptMethod === "consensus") {
    if (p < 3) throw new Error("Konsensus qiymat uchun kamida 3 ta sonli natija kerak.");
    xpt = a.x; u = 1.25 * a.s / Math.sqrt(p);
    if (p < 12) notes.push(`Konsensus qiymat ${p} ta natijadan olindi. O‘ZAK.R-11 (G 7.2 d) kamida 12 ishtirokchini nazarda tutadi, usul tanlovini hisobotda asoslang.`);
  } else {
    xpt = cfg.xpt; u = cfg.uxpt;
    if (!Number.isFinite(xpt) || !(u >= 0)) throw new Error("Tayinlangan qiymat va uning standart noaniqligini kiriting.");
    const uc = Math.hypot(u, 1.25 * a.s / Math.sqrt(p));
    if (p >= 3 && Math.abs(a.x - xpt) > 2 * uc) notes.push("Robast o‘rtacha tayinlangan qiymatdan ikki birgalikdagi noaniqlikdan ko‘proq farq qiladi (ISO 13528, 7.8). Sababini o‘rganing.");
  }
  const sigma = {
    prescribed: () => cfg.sigma,
    percent: () => Math.abs(xpt) * cfg.percent / 100,
    horwitz: () => horwitz(xpt, cfg.factor),
    precision: () => sigmaFromPrecision(cfg.sR, cfg.sr, cfg.m || 1),
    robust: () => a.s,
    qn: () => q,
  }[cfg.sigmaMethod]?.();
  const type0 = cfg.scoreType || "auto";
  const needSigma = type0 !== "zeta" && type0 !== "en";
  if (needSigma && !(sigma > 0)) throw new Error("σpt aniqlanmadi yoki nolga teng. Usul va qiymatni tekshiring.");
  const uOk = sigma > 0 ? u <= 0.3 * sigma : null;
  const type = type0 === "auto" ? (uOk ? "z" : "zp") : type0;
  if (needSigma && !uOk) notes.push(type === "zp" ? "u(xpt) > 0,3σpt, shuning uchun z′ qo‘llandi." : "u(xpt) > 0,3σpt: z o‘rniga z′ tavsiya etiladi.");
  if ((cfg.sigmaMethod === "robust" || cfg.sigmaMethod === "qn") && needSigma) notes.push("σpt shu raund natijalaridan olindi: raundlararo z qiymatlarini solishtirishda ehtiyot bo‘ling.");
  const rows = results.map(r => {
    const o = { code: r.code, value: r.value, raw: r.raw, U: r.U ?? null, k: r.k ?? null, method: r.method || "" };
    if (Number.isFinite(r.value)) {
      const Ux = r.U, ux = Ux / (r.k || 2);
      const s = type === "z" ? score.z(r.value, xpt, sigma) : type === "zp" ? score.zp(r.value, xpt, sigma, u)
        : Ux > 0 ? (type === "zeta" ? score.zeta(r.value, xpt, ux, u) : score.en(r.value, xpt, Ux, 2 * u)) : NaN;
      o.score = Number.isFinite(s) ? s : null;
      o.D = r.value - xpt; o.Dp = xpt ? 100 * (r.value - xpt) / xpt : null;
      if (type === "z" || type === "zp") o.zeta = Ux > 0 ? score.zeta(r.value, xpt, ux, u) : null;
    } else o.score = null;
    o.verdict = verdict(type, o.score ?? NaN);
    return o;
  });
  const density = kde(data, a.s);
  if (density && density.modes.length > 1) notes.push("Zichlik grafigida bir nechta cho‘qqi bor: usullar bo‘yicha guruhlarni alohida ko‘rib chiqing.");
  return { p, n: results.length, xpt, u, sigma: sigma > 0 ? sigma : null, uOk, type, robust: { x: a.x, s: a.s }, qn: q, median: median(data), min: Math.min(...data), max: Math.max(...data), rows, notes, density };
}
