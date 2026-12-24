// Перевірка mle.js. Запуск: node --test tests/mle.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const require = createRequire(import.meta.url);
globalThis.Stat = require("../common.js");
globalThis.Dist = require("../distributions.js");
globalThis.Rand = require("../random.js");
const MLE = require("../mle.js");
const fx = JSON.parse(readFileSync(new URL("./fixtures/mle.json", import.meta.url), "utf8"));
const near = (a, b, tol, label) => assert.ok(Math.abs(a - b) <= tol, `${label}: ${a} проти ${b}`);

test(`лог-правдоподібність збігається зі scipy ${fx.scipy}`, () => {
  for (const c of fx.cases) {
    c.thetas.forEach((t, i) => {
      const v = MLE.logLik(c.fam, c.data, t, c.opts);
      if (c.ll[i] === null) assert.equal(v, -Infinity, `${c.fam}: L(${t}) = 0`);
      else near(v, c.ll[i], 1e-9, `${c.fam}, θ=${t}`);
    });
  }
});

test("замкнена ОМП збігається зі scipy.fit й з точкою максимуму ℓ (золотий переріз)", () => {
  for (const c of fx.cases) {
    const th = MLE.mle(c.fam, c.data);
    near(th, c.mle, 1e-12, `${c.fam} ОМП`);
    if (c.fam === "uniform") continue;               // нерегулярний випадок: максимум на межі, перевіряється нижче
    const lo = c.fam === "bernoulli" ? 0 : c.fam === "normal" ? th - 5 : 1e-6, hi = c.fam === "bernoulli" ? 1 : th + 10;
    const num = MLE.maximize((t) => MLE.logLik(c.fam, c.data, t, c.opts), lo, hi, 1e-11);
    near(num, th, 1e-5, `${c.fam}: числовий максимум`);
  }
});

test("рівномірний розподіл: ОМП = max, L(θ) = 0 лівіше, а ℓ спадає праворуч", () => {
  const x = [2, 5, 7];
  assert.equal(MLE.mle("uniform", x), 7);
  assert.equal(MLE.logLik("uniform", x, 6.999), -Infinity);
  near(MLE.logLik("uniform", x, 7), -3 * Math.log(7), 1e-12, "ℓ(7)");
  assert.ok(MLE.logLik("uniform", x, 8) < MLE.logLik("uniform", x, 7));
  assert.equal(MLE.fisher("uniform", 7), null);
  assert.equal(MLE.wald("uniform", x), null);
});

test("інформація Фішера: −ℓ''(θ̂) = n·I(θ̂) для регулярних сімейств", () => {
  const cases = [["bernoulli", [1, 0, 0, 1, 1, 0, 1, 0, 0, 0]], ["poisson", [2, 3, 1, 0, 4, 2]],
    ["exponential", [0.5, 1.2, 0.8, 2.0, 0.3]], ["normal", [1, 2, 3.5, 0.2]]];
  for (const [fam, x] of cases) {
    const th = MLE.mle(fam, x), h = 1e-4, n = x.length;
    const l = (t) => MLE.logLik(fam, x, t);
    const second = (l(th + h) - 2 * l(th) + l(th - h)) / (h * h);
    near(-second, n * MLE.fisher(fam, th), 1e-3 * Math.abs(second), `${fam}: n·I`);
  }
  near(MLE.fisher("normal", 3, { sigma: 2 }), 0.25, 1e-15, "I(μ) = 1/σ²");
});

test("межі: k = 0 дає p̂ = 0, ℓ = 0, а інтервал Вальда не визначений", () => {
  assert.equal(MLE.mle("bernoulli", [0, 0, 0, 0]), 0);
  assert.equal(MLE.logLik("bernoulli", [0, 0, 0, 0], 0), 0);
  assert.equal(MLE.logLik("bernoulli", [0, 1], 0), -Infinity);
  assert.equal(MLE.fisher("bernoulli", 0), null);
  assert.equal(MLE.wald("bernoulli", [0, 0, 0, 0]), null);
  assert.equal(MLE.mle("exponential", [0, 0]), null);
  assert.equal(MLE.mle("poisson", []), null);
  assert.equal(MLE.logLik("bernoulli", [0, 2], 0.5), null, "значення поза носієм");
  assert.equal(MLE.logLik("poisson", [1, 2], NaN), null);
});

test("інтервал Вальда: θ̂ ± z/√(n·I(θ̂)), z зі scipy", () => {
  const x = [1, 0, 1, 1, 0, 0, 1, 0, 1, 1];
  const w = MLE.wald("bernoulli", x, 0.95);
  near(w.z, fx.z["0.95"], 1e-9, "z");
  const p = 0.6, se = Math.sqrt(p * (1 - p) / 10);
  near(w.se, se, 1e-12, "SE");
  near(w.lo, p - fx.z["0.95"] * se, 1e-9, "нижня межа");
  near(w.hi, p + fx.z["0.95"] * se, 1e-9, "верхня межа");
  for (const l of [0.8, 0.9, 0.99]) near(MLE.wald("normal", [1, 2, 3], l).z, fx.z[String(l)], 1e-9, `z(${l})`);
});

test("точні розподіли оцінки збігаються зі scipy (invgamma, beta, norm)", () => {
  for (const e of fx.estimator) {
    const th = MLE.theory(e.fam, e.theta, e.n, { sigma: e.sigma });
    if (e.mean === null) assert.equal(th.mean, null); else near(th.mean, e.mean, 1e-9 * Math.abs(e.mean), `${e.fam} n=${e.n}: E`);
    if (e.var === null) assert.equal(th.variance, null); else near(th.variance, e.var, 1e-9 * e.var, `${e.fam} n=${e.n}: Var`);
    for (const [t, d] of e.pdf) near(MLE.estimatorPdf(e.fam, t, e.theta, e.n, { sigma: e.sigma }), d, 1e-9 * Math.max(1, d), `${e.fam} n=${e.n}: pdf(${t})`);
  }
});

test("зміщення: показниковий розподіл nλ/(n−1), рівномірний −θ/(n+1); регулярні симетричні сімейства незміщені", () => {
  near(MLE.theory("exponential", 2, 10).mean, 20 / 9, 1e-12, "E λ̂");
  assert.equal(MLE.theory("exponential", 2, 1).mean, null);
  assert.equal(MLE.theory("exponential", 2, 2).variance, null);
  near(MLE.theory("uniform", 10, 9).mean - 10, -1, 1e-12, "зміщення max");
  for (const f of ["bernoulli", "poisson", "normal"]) assert.equal(MLE.theory(f, 0.4, 7).mean, 0.4);
  near(MLE.theory("bernoulli", 0.3, 20).variance, 0.3 * 0.7 / 20, 1e-15, "Var p̂");
  near(MLE.asymptotic("poisson", 2, 50).sd, Math.sqrt(2 / 50), 1e-15, "асимптотичне SD");
  assert.equal(MLE.asymptotic("uniform", 10, 50), null);
});

test("симуляція із зерном відтворювана; середнє θ̂ близьке до теоретичного", () => {
  const fams = { bernoulli: 0.3, poisson: 2, exponential: 1, normal: 0, uniform: 10 };
  for (const [fam, th0] of Object.entries(fams)) {
    const a = MLE.sample(fam, th0, 20, Rand.create(2026));
    const b = MLE.sample(fam, th0, 20, Rand.create(2026));
    assert.deepEqual(a, b, `${fam}: відтворюваність`);
    assert.ok(MLE.valid(fam, a), `${fam}: значення з носія`);
    const rng = Rand.create(7), n = 30, R = 4000, est = [];
    for (let r = 0; r < R; r++) est.push(MLE.mle(fam, MLE.sample(fam, th0, n, rng)));
    const m = est.reduce((s, v) => s + v, 0) / R, th = MLE.theory(fam, th0, n);
    const sd = Math.sqrt(th.variance);
    near(m, th.mean, 5 * sd / Math.sqrt(R), `${fam}: середнє θ̂ у серії`);
  }
});

test("діапазон графіка: ℓ на межах не вища за ℓ(θ̂) − 8, якщо межа не є межею області", () => {
  const cases = [["bernoulli", [1, 0, 0, 1, 1, 0, 1, 0, 0, 0]], ["poisson", [2, 3, 1, 0, 4, 2]], ["exponential", [0.5, 1.2, 0.8, 2.0, 0.3]],
    ["normal", [1, 2, 3.5, 0.2]], ["uniform", [2, 5, 7]], ["bernoulli", [0, 0, 0, 0]]];
  for (const [fam, x] of cases) {
    const r = MLE.plotRange(fam, x), th = MLE.mle(fam, x), top = MLE.logLik(fam, x, th);
    assert.ok(r.lo <= th && th <= r.hi, `${fam}: θ̂ усередині`);
    const dom = { bernoulli: [0, 1], poisson: [0, Infinity], exponential: [0, Infinity], normal: [-Infinity, Infinity], uniform: [0, Infinity] }[fam];
    if (r.hi < dom[1]) assert.ok(MLE.logLik(fam, x, r.hi) <= top - 8 + 1e-6, `${fam}: права межа`);
    if (r.lo > dom[0] && fam !== "uniform") assert.ok(MLE.logLik(fam, x, r.lo) <= top - 8 + 1e-6, `${fam}: ліва межа`);
  }
  assert.equal(MLE.plotRange("exponential", [0, 0]), null);
});
