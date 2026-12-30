// Grafiklar: SVG, kenglik konteynerga moslashadi.
const V = { ok: "var(--ok)", warn: "var(--warn)", bad: "var(--bad)", none: "var(--mute)" };
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const T = (x, y, t, a = "middle", ex = "") => `<text x="${x}" y="${y}" text-anchor="${a}" ${ex}>${esc(t)}</text>`;

export const draw = {
  // z-ballar ustunlari, tartiblangan
  z(d, W) {
    const rows = d.rows.filter(r => r.score != null).sort((a, b) => a.score - b.score), H = d.h || 290, L = 34, B = 46, en = d.type === "en";
    const lim = en ? 1 : 2, act = en ? 1 : 3, M = Math.max(act + .6, Math.min(6, Math.max(...rows.map(r => Math.abs(r.score))) + .3));
    const y = v => 10 + (H - B - 10) * (M - Math.max(-M, Math.min(M, v))) / (2 * M), w = (W - L) / Math.max(1, rows.length), g = (a, b, f) => `<rect x="${L}" y="${y(a)}" width="${W - L}" height="${y(b) - y(a)}" fill="${f}"/>`;
    let s = g(lim, -lim, "var(--okb)");
    if (!en) s += g(3, 2, "var(--warnb)") + g(-2, -3, "var(--warnb)");
    for (const v of en ? [-1, 0, 1] : [-3, -2, 0, 2, 3]) s += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="currentColor" stroke-opacity="${v ? .3 : .8}" ${v ? 'stroke-dasharray="4 4"' : ""}/>` + T(L - 8, y(v) + 4, String(v).replace("-", "−"), "end");
    rows.forEach((r, i) => {
      const me = r.code === d.me, c = V[r.verdict], h = Math.max(2, Math.abs(y(r.score) - y(0)));
      s += `<rect x="${L + i * w + w * .16}" y="${Math.min(y(r.score), y(0))}" width="${w * .68}" height="${h}" fill="${c}"${me ? ' stroke="currentColor" stroke-width="3"' : ""}><title>${esc(r.code)}: ${r.score.toFixed(2)}</title></rect>`;
      const x = L + i * w + w / 2; if (w > 15 || me) s += `<text transform="translate(${x + 4},${H - 4}) rotate(-90)" ${me ? 'font-weight="700"' : ""}>${esc(r.code)}</text>`;
    });
    return [H, s];
  },
  // Bosh sahifa uchun sodda ko‘rinish: to‘g‘ri qiymat chizig‘i va atrofida laboratoriyalar (doiralar ustma-ust taxlanadi)
  target(d, W) {
    const H = 292, base = 240, top = 92, R = W > 480 ? 16 : 11, r0 = R - 3, X = z => W / 2 + z * (W - 2 * R) / 8, f = z => (d.xpt + z * d.sigma).toFixed(d.decimals).replace(".", ","), put = [], C = { ok: "#8fdcc0", warn: "#ffd071", bad: "#ff8a6e" }, a = Math.abs(d.me), v = a >= 3 ? "bad" : a > 2 ? "warn" : "ok";
    let s = `<rect x="${X(-2)}" y="${top}" width="${X(2) - X(-2)}" height="${base - top}" fill="#8fdcc02e"/>` + T(X(-2) + 8, top + 18, "Qoniqarli", "start") + `<line x1="0" x2="${W}" y1="${base}" y2="${base}" stroke="currentColor" stroke-opacity=".5"/>`;
    for (const z of [-3, -2, 2, 3]) s += `<line x1="${X(z)}" x2="${X(z)}" y1="${top}" y2="${base}" stroke="currentColor" stroke-opacity=".35" stroke-dasharray="4 4"/>` + T(X(z), base + 20, f(z));
    s += `<line x1="${X(0)}" x2="${X(0)}" y1="${top - 8}" y2="${base}" stroke="currentColor" stroke-width="2"/>` + T(X(0), base + 20, f(0), "middle", 'font-weight="700"') + T(W / 2, base + 44, `To‘g‘ri qiymat ${f(0)} ${d.unit}`);
    for (const r of [...d.rows].sort((a, b) => Math.abs(a.score) - Math.abs(b.score))) {
      const x = X(r.score); let y = base - r0 - 3; while (put.some(p => Math.hypot(p[0] - x, p[1] - y) < 2 * r0 + 2)) y -= 4; put.push([x, y]);
      s += `<g opacity=".78"><title>${f(r.score)} ${esc(d.unit)}</title><circle cx="${x}" cy="${y}" r="${r0}" fill="${C[r.verdict]}"/>` + T(x, y + 5, { ok: "✓", warn: "!", bad: "✕" }[r.verdict], "middle", 'style="fill:#10252b;font-weight:700"') + "</g>";
    }
    const x = X(d.me), tx = Math.max(38, Math.min(W - 38, x));
    s += `<line x1="${x}" x2="${x}" y1="60" y2="${base}" stroke="${C[v]}" stroke-width="3"/><circle cx="${x}" cy="${base}" r="5" fill="${C[v]}"/><rect x="${tx - 38}" y="14" width="76" height="46" rx="8" fill="${C[v]}"/>` + T(tx, 32, "Siz", "middle", 'style="fill:#10252b"') + T(tx, 51, f(d.me), "middle", 'style="fill:#10252b;font-weight:700;font-size:17px"');
    return [H, s];
  },
  kde(d, W) {
    const k = d.density, H = 190, top = Math.max(...k.pts.map(p => p[1])), [a, b] = [k.pts[0][0], k.pts.at(-1)[0]], X = v => 8 + (W - 16) * (v - a) / (b - a), Y = v => 150 - 125 * v / top;
    let s = `<path d="M${k.pts.map(p => X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1)).join("L")}" fill="var(--soft)" stroke="var(--link)" stroke-width="2"/><line x1="8" x2="${W - 8}" y1="150" y2="150" stroke="currentColor" stroke-opacity=".4"/>`;
    for (const r of d.rows) if (Number.isFinite(r.value) && r.value >= a && r.value <= b) s += `<line x1="${X(r.value)}" x2="${X(r.value)}" y1="150" y2="160" stroke="currentColor"/>`;
    if (d.xpt >= a && d.xpt <= b) s += `<line x1="${X(d.xpt)}" x2="${X(d.xpt)}" y1="18" y2="150" stroke="#ff7a5c" stroke-width="2"/>` + T(X(d.xpt), 13, `tayinlangan qiymat ${d.xpt.toFixed(d.decimals + 1).replace(".", ",")}`);
    const f = v => v.toFixed(d.decimals).replace(".", ","); s += T(8, 180, f(a), "start") + T(W - 8, 180, f(b), "end");
    return [H, s];
  },
  hom(d, W) {
    const H = 200, all = d.rows.flat(), lo = Math.min(...all), hi = Math.max(...all), m = d.mean, r = Math.max(hi - m, m - lo, d.sigma * .5) * 1.1, Y = v => 90 - 78 * (v - m) / r, w = (W - 10) / d.rows.length;
    let s = `<line x1="0" x2="${W}" y1="90" y2="90" stroke="var(--link)" stroke-width="2"/>`;
    d.rows.forEach((q, i) => { const x = 5 + w * i + w / 2; s += `<line x1="${x}" x2="${x}" y1="${Y(q[0])}" y2="${Y(q[1])}" stroke="currentColor" stroke-opacity=".5"/>` + q.map(v => `<circle cx="${x}" cy="${Y(v)}" r="5" fill="var(--link)"><title>${v}</title></circle>`).join("") + T(x, 194, i + 1); });
    return [H, s];
  },
  trend(d, W) {
    const H = 210, p = d.points, M = 4, Y = v => 12 + 160 * (M - Math.max(-M, Math.min(M, v))) / (2 * M), X = i => 40 + (p.length > 1 ? (W - 110) * i / (p.length - 1) : (W - 110) / 2) + 20;
    let s = `<rect x="34" width="${W - 34}" y="${Y(2)}" height="${Y(-2) - Y(2)}" fill="var(--okb)"/>`;
    for (const v of [-3, 0, 3]) s += `<line x1="34" x2="${W}" y1="${Y(v)}" y2="${Y(v)}" stroke="currentColor" stroke-opacity=".3" ${v ? 'stroke-dasharray="4 4"' : ""}/>` + T(26, Y(v) + 4, String(v).replace("-", "−"), "end");
    s += `<polyline fill="none" stroke="currentColor" stroke-opacity=".5" points="${p.map((q, i) => X(i) + "," + Y(q.score)).join(" ")}"/>`;
    p.forEach((q, i) => { s += `<circle cx="${X(i)}" cy="${Y(q.score)}" r="7" fill="${V[q.verdict]}"/>` + T(X(i), Y(q.score) - 13, q.score.toFixed(2).replace(".", ",").replace("-", "−")) + T(X(i), 202, q.round); });
    return [H, s];
  },
};
const store = new Map(); let n = 0;
export const chart = (kind, data, label) => { const id = "c" + ++n; store.set(id, [kind, data]); return `<div class="chart" id="${id}" role="img" aria-label="${esc(label)}"></div>`; };
const paint = el => { const d = store.get(el.id), W = el.clientWidth; if (!d || W < 50 || el.dataset.w == W) return; el.dataset.w = W; const [H, s] = draw[d[0]](d[1], W); el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" aria-hidden="true">${s}</svg>`; };
export const repaint = el => { el.dataset.w = ""; paint(el); };
const ro = new ResizeObserver(es => es.forEach(e => paint(e.target)));
export const mount = root => { const els = root.querySelectorAll(".chart"), ids = new Set([...els].map(e => e.id)); for (const k of store.keys()) if (!ids.has(k)) store.delete(k); ro.disconnect(); els.forEach(e => { paint(e); ro.observe(e); }); };
addEventListener("beforeprint", () => document.querySelectorAll(".chart").forEach(e => { const d = store.get(e.id); if (!d) return; const [H, s] = draw[d[0]](d[1], 660); e.dataset.w = ""; e.innerHTML = `<svg viewBox="0 0 660 ${H}">${s}</svg>`; }));
addEventListener("afterprint", () => document.querySelectorAll(".chart").forEach(paint));
