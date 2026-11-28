/* ============================================================
   multiple.js: множинні перевірки гіпотез. Глобальний об'єкт Multi.
   Потрібні Dist (distributions.js) і генератор Rand (його передає викликач).

   Є m гіпотез H₁, …, Hₘ і p-значення p₁, …, pₘ; m₀ з гіпотез істинні. Відхилено R гіпотез, з них V істинних (хибні відкриття).
   FWER = P(V ≥ 1). FDR = E[V/R], де V/R := 0 при R = 0.
   Правила відхилення за рівня α (нерівності нестрогі, як у statsmodels):
     без поправки:  pᵢ ≤ α.
     Бонферроні:    pᵢ ≤ α/m. FWER ≤ m₀α/m ≤ α за будь-якої залежності p-значень (нерівність Бонферроні).
     Холм:          p₍₁₎ ≤ … ≤ p₍ₘ₎; відхиляють H₍₁₎, …, H₍ₖ₎ для найбільшого k, при якому p₍ⱼ₎ ≤ α/(m − j + 1) для всіх j ≤ k.
                    FWER ≤ α за будь-якої залежності; відхиляє не менше гіпотез, ніж Бонферроні.
     Бенджаміні–Хохберг: відхиляють H₍₁₎, …, H₍ₖ₎ для найбільшого k, при якому p₍ₖ₎ ≤ kα/m.
                    Для незалежних p-значень FDR ≤ m₀α/m (теорема Бенджаміні–Хохберга).
   Скориговані p-значення: правило «скориговане p ≤ α» дає те саме відхилення, що правила вище.
   Для m незалежних перевірок, де всі H₀ істинні, P(хоча б одне p ≤ α) = 1 − (1 − α)^m.
   Симуляція: тест — двобічний z-тест; для істинного ефекту z = λ + N(0; 1), інакше z ~ N(0; 1); p = 2(1 − Φ(|z|)).
   ============================================================ */
(function (root) {
  "use strict";

  var D = root.Dist || (typeof require !== "undefined" ? require("./distributions.js") : null);
  var METHODS = [
    { id: "none", name: "Без поправки" },
    { id: "bonferroni", name: "Бонферроні" },
    { id: "holm", name: "Холм" },
    { id: "bh", name: "Бенджаміні–Хохберг" }
  ];

  /** P(хоча б одне p ≤ α) для m0 незалежних істинних H₀. */
  function fwerIndep(m0, alpha) { return 1 - Math.pow(1 - alpha, m0); }

  /** Двобічне p-значення z-статистики: 2(1 − Φ(|z|)) = Q(1/2, z²/2). */
  function pTwoSided(z) { return z === 0 ? 1 : D.gammaQ(0.5, z * z / 2); }

  /** Порядок індексів за зростанням p (стабільний). */
  function order(p) {
    var idx = p.map(function (_, i) { return i; });
    idx.sort(function (a, b) { return p[a] - p[b] || a - b; });
    return idx;
  }

  /** Скориговані p-значення: "none" (без змін), "bonferroni", "holm", "bh". */
  function adjust(p, method) {
    var m = p.length, i, out = new Array(m);
    if (method === "none") return p.slice();
    if (method === "bonferroni") { for (i = 0; i < m; i++) out[i] = Math.min(1, m * p[i]); return out; }
    var idx = order(p), run;
    if (method === "holm") {
      run = 0;
      for (i = 0; i < m; i++) { run = Math.max(run, (m - i) * p[idx[i]]); out[idx[i]] = Math.min(1, run); }
      return out;
    }
    if (method === "bh") {
      run = 1;
      for (i = m - 1; i >= 0; i--) { run = Math.min(run, m * p[idx[i]] / (i + 1)); out[idx[i]] = Math.min(1, run); }
      return out;
    }
    throw new Error("невідомий метод: " + method);
  }

  /** Масив булевих значень: чи відхилено кожну гіпотезу. */
  function reject(p, method, alpha) {
    return adjust(p, method).map(function (a) { return a <= alpha * (1 + 1e-12); });
  }

  /** Порогові лінії для графіка відсортованих p (i = 1…m): значення порога для i-ї за порядком гіпотези. */
  function threshold(method, m, i, alpha) {
    if (method === "none") return alpha;
    if (method === "bonferroni") return alpha / m;
    if (method === "holm") return alpha / (m - i + 1);
    if (method === "bh") return i * alpha / m;
    throw new Error("невідомий метод: " + method);
  }

  /** Одне дослідження: m тестів, перші m1 мають істинний ефект зі зсувом λ (в одиницях стандартної похибки). */
  function simulate(m, m1, lambda, rng) {
    var p = [], alt = [], i, z;
    for (i = 0; i < m; i++) {
      alt.push(i < m1);
      z = (i < m1 ? lambda : 0) + rng.normal();
      p.push(pTwoSided(z));
    }
    return { p: p, alt: alt };
  }

  /** Підрахунок: R відхилено, V хибно (істинна H₀ відхилена), S істинних ефектів знайдено. */
  function tally(study, method, alpha) {
    var rej = reject(study.p, method, alpha), R = 0, V = 0, S = 0, i;
    for (i = 0; i < rej.length; i++) if (rej[i]) { R++; if (study.alt[i]) S++; else V++; }
    return { R: R, V: V, S: S };
  }

  /** Накопичувач повторень для методу: частота V ≥ 1, середнє V/max(R, 1), середня частка знайдених ефектів. */
  function acc() { return { n: 0, anyFalse: 0, fdp: 0, power: 0, powerN: 0 }; }
  function accAdd(a, t, m1) {
    a.n++;
    if (t.V >= 1) a.anyFalse++;
    a.fdp += t.R > 0 ? t.V / t.R : 0;
    if (m1 > 0) { a.power += t.S / m1; a.powerN++; }
  }
  function accRes(a) {
    return a.n ? { fwer: a.anyFalse / a.n, fdr: a.fdp / a.n, power: a.powerN ? a.power / a.powerN : null } : null;
  }

  /** Потужність двобічного z-тесту з порогом c (на одну гіпотезу) за зсуву λ: Φ(λ − z_c) + Φ(−λ − z_c), z_c = z₁₋c/₂. */
  function powerAt(lambda, c) {
    var zc = D.critical("z", 1 - c);
    function Phi(x) { return D.normal.cdf(x, { mu: 0, sigma: 1 }); }
    return Phi(lambda - zc) + Phi(-lambda - zc);
  }

  var api = { METHODS: METHODS, fwerIndep: fwerIndep, pTwoSided: pTwoSided, adjust: adjust, reject: reject, threshold: threshold,
    simulate: simulate, tally: tally, acc: acc, add: accAdd, res: accRes, powerAt: powerAt };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Multi = api;
})(typeof window !== "undefined" ? window : globalThis);
