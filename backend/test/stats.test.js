import test from "node:test"; import assert from "node:assert/strict";
import * as S from "../core/stats.js";
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
const HOM = [[.185, .194], [.187, .189], [.182, .186], [.188, .196], [.191, .181], [.188, .18], [.187, .196], [.177, .186], [.179, .187], [.188, .196]];

test("Birjinslilik: ISO 13528 Excel fayli (v2.2) bilan bir xil", () => {
  const h = S.homogeneity(HOM, 0.02807);
  near(h.mean, 0.18715); near(h.sx, 0.003979461158387042); near(h.sw, 0.005563272418280455); near(h.ss, 0.0006009252125773289);
  near(h.limit, 0.008421); near(h.limitExt, 0.01282873310502639); near(h.cochran, 0.16155088852988692);
  assert.equal(h.c99, .718); assert.ok(h.ok && h.okExt && !h.outlier);
});
test("Birjinslilik: noto‘g‘ri kirish rad etiladi", () => {
  assert.throws(() => S.homogeneity(HOM.slice(0, 6), 1)); assert.throws(() => S.homogeneity([...HOM.slice(1), [1, NaN]], 1));
  assert.equal(S.homogeneity(HOM, 0.0001).ok, false);
});
test("A algoritmi: Excel AlgA_demo_1.1 (10-iteratsiya x*=21,57723, s*=2,81273) limitiga yetadi", () => {
  const a = S.algorithmA([17.57, 19.5, 21, 20.155, 20.3, 20.705, 22, 21.185, 24.14, 25, 45]);
  near(a.x, 21.577228859590036, 1e-3); near(a.s, 2.81273259738148, 2e-3);
});
test("A algoritmi: bir xil natijalar, manfiy qiymatlar", () => {
  assert.deepEqual([S.algorithmA([5, 5, 5]).x, S.algorithmA([5, 5, 5]).s], [5, 0]);
  const p = S.algorithmA([1, 2, 3, 4, 50]), n = S.algorithmA([-1, -2, -3, -4, -50]); near(p.x, -n.x, 1e-6); near(p.s, n.s, 1e-6);
  assert.ok(S.algorithmA([5, 5, 5, 5, 9]).s > 0);
});
test("Qn: Excel misoli va normal taqsimotda siljimaganlik", () => {
  near(S.qn([4, 3, 5, 4, 6, 45, 5, 5, 7, 6, 7, 5, 6, 4, 6, 5]), 1.7948486679431443, 1e-9);
  let r = 7; const u = () => (r = (r * 48271) % 2147483647) / 2147483647, g = () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
  for (const p of [6, 10, 15, 16]) { let s = 0; for (let i = 0; i < 8000; i++) s += S.qn(Array.from({ length: p }, g)); near(s / 8000, 1, 0.03); }
});
test("Ballar: qo‘lda hisoblangan qiymatlar", () => {
  near(S.score.z(10.5, 10, .25), 2); near(S.score.zp(11, 10, .3, .4), 2); near(S.score.zeta(11, 10, .3, .4), 2); near(S.score.en(10.5, 10, .3, .4), 1);
  assert.deepEqual([2, 2.01, 2.99, 3, -3].map(v => S.verdict("z", v)), ["ok", "warn", "warn", "bad", "bad"]);
  assert.deepEqual([.99, 1, -1].map(v => S.verdict("en", v)), ["ok", "bad", "bad"]);
});
test("σpt usullari", () => {
  near(S.horwitz(1, 1e-6), 0.02 * (1e-6) ** .8495 / 1e-6); near(S.horwitz(100, 1e-9), 22); near(S.sigmaFromPrecision(.5, .3, 1), .5); near(S.sigmaFromPrecision(.5, .3, 2), Math.sqrt(.25 - .045));
});
test("evaluate: z/z′ tanlovi, konsensus noaniqligi, senzurlangan natija", () => {
  const rs = [9.8, 9.9, 10, 10.1, 10.2, 10, 9.95, 10.05, 10, 10.1, 9.9, 10].map((v, i) => ({ code: "L" + i, value: v, raw: String(v) }));
  const base = { xptMethod: "consensus", sigmaMethod: "prescribed", scoreType: "auto" };
  const a = S.evaluate({ ...base, sigma: .5 }, rs), b = S.evaluate({ ...base, sigma: .05 }, rs);
  near(a.u, 1.25 * a.robust.s / Math.sqrt(12)); assert.equal(a.type, "z"); assert.equal(b.type, "zp");
  const c = S.evaluate({ ...base, sigma: .5 }, [...rs, { code: "X", value: null, raw: "<0,1" }]); near(c.xpt, a.xpt); assert.equal(c.rows.at(-1).verdict, "none"); assert.equal(c.p, 12); assert.equal(c.n, 13);
  assert.throws(() => S.evaluate({ xptMethod: "crm", sigmaMethod: "prescribed", sigma: 1 }, rs)); assert.throws(() => S.evaluate({ ...base }, rs));
  assert.ok(S.evaluate({ ...base, sigma: .5 }, rs.slice(0, 8)).notes.some(n => n.includes("12")));
});
