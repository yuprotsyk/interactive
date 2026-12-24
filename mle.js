/* ============================================================
   mle.js: метод максимальної правдоподібності для однопараметричних сімейств.
   Глобальний об'єкт MLE. Потрібні Stat (common.js), Dist (distributions.js) і Rand (random.js) для генератора;
   сама математика від Rand не залежить.

   Вибірка x₁…xₙ незалежна й однаково розподілена з f(x; θ), один невідомий параметр θ.
     L(θ) = ∏ f(xᵢ; θ),   ℓ(θ) = Σ ln f(xᵢ; θ),   θ̂ = argmax ℓ(θ).
   Інформація Фішера на одне спостереження: I(θ) = −E[∂² ln f(X; θ)/∂θ²].
   Асимптотично θ̂ ≈ N(θ, 1/(n·I(θ))); інтервал Вальда θ̂ ± z·/√(n·I(θ̂)).

   Сімейства (ключ: параметр, ОМП, I(θ)):
     bernoulli    p, k/n,    1/(p(1−p))
     poisson      λ, x̄,      1/λ
     exponential  λ, 1/x̄,    1/λ²      (інтенсивність; середнє 1/λ)
     normal       μ, x̄,      1/σ²      (σ відома, opts.sigma, за замовчуванням 1)
     uniform      θ, max xᵢ, не визначена (нерегулярний випадок: носій залежить від θ)

   Точні властивості оцінки (див. theory):
     exponential: E θ̂ = nλ/(n−1) (n ≥ 2), Var θ̂ = n²λ²/((n−1)²(n−2)) (n ≥ 3);
     uniform:     E θ̂ = nθ/(n+1),         Var θ̂ = nθ²/((n+1)²(n+2)).

   Джерела: Casella, Berger, Statistical Inference, 2nd ed., розд. 7 (ОМП) і 10 (асимптотика, інформація Фішера);
   Wasserman, All of Statistics, розд. 9. Числові еталони: scipy.stats (tests/fixtures/mle.json).
   Значення null означає «не визначено»; ℓ = −Infinity означає L = 0.
   ============================================================ */
var MLE = (function () {
  "use strict";
  var S = (typeof Stat !== "undefined") ? Stat : require("./common.js");
  var D = (typeof Dist !== "undefined") ? Dist : require("./distributions.js");
  var M = {};

  /* Межі й типові значення для інтерфейсу: lo, hi, step, def (істинне θ за замовчуванням). */
  M.FAMILIES = {
    bernoulli:   { key: "bernoulli",   param: "p", discrete: true,  lo: 0.02, hi: 0.98, step: 0.01, def: 0.3 },
    poisson:     { key: "poisson",     param: "λ", discrete: true,  lo: 0.2,  hi: 15,   step: 0.1,  def: 2 },
    exponential: { key: "exponential", param: "λ", discrete: false, lo: 0.2,  hi: 5,    step: 0.1,  def: 1 },
    normal:      { key: "normal",      param: "μ", discrete: false, lo: -5,   hi: 5,    step: 0.1,  def: 0 },
    uniform:     { key: "uniform",     param: "θ", discrete: false, lo: 1,    hi: 20,   step: 0.5,  def: 10 }
  };
  M.KEYS = ["bernoulli", "poisson", "exponential", "normal", "uniform"];

  function sigmaOf(opts) { return opts && opts.sigma > 0 ? opts.sigma : 1; }
  function sum(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s; }
  function max(a) { var m = -Infinity; for (var i = 0; i < a.length; i++) if (a[i] > m) m = a[i]; return m; }
  function min(a) { var m = Infinity; for (var i = 0; i < a.length; i++) if (a[i] < m) m = a[i]; return m; }
  function finite(v) { return typeof v === "number" && isFinite(v); }

  /** Чи годиться вибірка для сімейства (значення з носія). */
  M.valid = function (fam, data) {
    if (!data || !data.length) return false;
    for (var i = 0; i < data.length; i++) {
      var x = data[i];
      if (!finite(x)) return false;
      if (fam === "bernoulli" && x !== 0 && x !== 1) return false;
      if (fam === "poisson" && (x < 0 || Math.floor(x) !== x)) return false;
      if ((fam === "exponential" || fam === "uniform") && x < 0) return false;
    }
    return true;
  };

  /**
   * Лог-правдоподібність ℓ(θ). −Infinity, якщо L(θ) = 0 або θ поза допустимою областю
   * для цієї вибірки; null, якщо вхід некоректний.
   */
  M.logLik = function (fam, data, theta, opts) {
    if (!M.valid(fam, data) || !finite(theta)) return null;
    var n = data.length, s = sum(data), i;
    if (fam === "bernoulli") {
      if (theta < 0 || theta > 1) return -Infinity;
      if (theta === 0) return s === 0 ? 0 : -Infinity;
      if (theta === 1) return s === n ? 0 : -Infinity;
      return s * Math.log(theta) + (n - s) * Math.log(1 - theta);
    }
    if (fam === "poisson") {
      if (theta < 0) return -Infinity;
      if (theta === 0) return s === 0 ? 0 : -Infinity;
      var lf = 0;
      for (i = 0; i < n; i++) lf += S.lgamma(data[i] + 1);
      return s * Math.log(theta) - n * theta - lf;
    }
    if (fam === "exponential") {
      if (theta <= 0) return -Infinity;
      return n * Math.log(theta) - theta * s;
    }
    if (fam === "normal") {
      var sg = sigmaOf(opts), q = 0;
      for (i = 0; i < n; i++) q += (data[i] - theta) * (data[i] - theta);
      return -n * Math.log(sg * Math.sqrt(2 * Math.PI)) - q / (2 * sg * sg);
    }
    if (fam === "uniform") {
      if (theta <= 0 || theta < max(data)) return -Infinity;
      return -n * Math.log(theta);
    }
    return null;
  };

  /** Оцінка максимальної правдоподібності (замкнена форма). null, якщо її немає (наприклад, x̄ = 0 у показникового). */
  M.mle = function (fam, data) {
    if (!M.valid(fam, data)) return null;
    var n = data.length, mean = sum(data) / n;
    if (fam === "bernoulli" || fam === "poisson" || fam === "normal") return mean;
    if (fam === "exponential") return mean > 0 ? 1 / mean : null;
    if (fam === "uniform") { var m = max(data); return m > 0 ? m : null; }
    return null;
  };

  /** Інформація Фішера на одне спостереження I(θ); null, якщо не визначена (межа, нерегулярний випадок). */
  M.fisher = function (fam, theta, opts) {
    if (!finite(theta)) return null;
    if (fam === "bernoulli") return theta > 0 && theta < 1 ? 1 / (theta * (1 - theta)) : null;
    if (fam === "poisson") return theta > 0 ? 1 / theta : null;
    if (fam === "exponential") return theta > 0 ? 1 / (theta * theta) : null;
    if (fam === "normal") { var sg = sigmaOf(opts); return 1 / (sg * sg); }
    return null;
  };

  /** Асимптотична стандартна похибка 1/√(n·I(θ)) за даним θ. */
  M.asymSE = function (fam, theta, n, opts) {
    var I = M.fisher(fam, theta, opts);
    return I === null || !(n > 0) ? null : 1 / Math.sqrt(n * I);
  };

  /** Інтервал Вальда θ̂ ± z/√(n·I(θ̂)) рівня level (за замовчуванням 0,95): {theta, se, z, lo, hi} або null. */
  M.wald = function (fam, data, level, opts) {
    var th = M.mle(fam, data);
    if (th === null) return null;
    var se = M.asymSE(fam, th, data.length, opts);
    if (se === null) return null;
    var z = D.critical("z", level === undefined ? 0.95 : level);
    return { theta: th, se: se, z: z, lo: th - z * se, hi: th + z * se };
  };

  /**
   * Точні властивості оцінки θ̂ (за істинного θ і обсягу n): {mean, variance, exact}.
   * Для Бернуллі, Пуассона й нормального вони точні й збігаються з 1/(nI); для показникового й
   * рівномірного видно зміщення. mean або variance дорівнює null, якщо не існує за цього n.
   */
  M.theory = function (fam, theta, n, opts) {
    if (!finite(theta) || !(n >= 1)) return null;
    if (fam === "bernoulli") return { mean: theta, variance: theta * (1 - theta) / n };
    if (fam === "poisson") return { mean: theta, variance: theta / n };
    if (fam === "normal") { var sg = sigmaOf(opts); return { mean: theta, variance: sg * sg / n }; }
    if (fam === "exponential") {
      return {
        mean: n > 1 ? n * theta / (n - 1) : null,
        variance: n > 2 ? n * n * theta * theta / ((n - 1) * (n - 1) * (n - 2)) : null
      };
    }
    if (fam === "uniform") {
      return { mean: n * theta / (n + 1), variance: n * theta * theta / ((n + 1) * (n + 1) * (n + 2)) };
    }
    return null;
  };

  /** Асимптотичний розподіл оцінки: N(θ, 1/(n·I(θ))) → {mean, sd}; null для нерегулярного випадку. */
  M.asymptotic = function (fam, theta, n, opts) {
    var se = M.asymSE(fam, theta, n, opts);
    return se === null ? null : { mean: theta, sd: se };
  };

  /**
   * Щільність точного розподілу θ̂ за істинного θ (там, де вона записується просто), інакше null:
   * нормальний: N(μ, σ²/n); показниковий: обернений гамма-розподіл (nλ)ⁿ t^(−n−1) e^(−nλ/t)/Γ(n);
   * рівномірний: n tⁿ⁻¹/θⁿ на [0; θ].
   */
  M.estimatorPdf = function (fam, t, theta, n, opts) {
    if (!finite(t) || !finite(theta) || !(n >= 1)) return null;
    if (fam === "normal") return D.normal.pdf(t, { mu: theta, sigma: sigmaOf(opts) / Math.sqrt(n) });
    if (fam === "exponential") {
      if (t <= 0 || theta <= 0) return 0;
      return Math.exp(n * Math.log(n * theta) - (n + 1) * Math.log(t) - n * theta / t - S.lgamma(n));
    }
    if (fam === "uniform") {
      if (t < 0 || t > theta) return 0;
      return Math.exp(Math.log(n) + (n - 1) * Math.log(t) - n * Math.log(theta));
    }
    return null;
  };

  /** Щільність (або ймовірність) одного спостереження f(x; θ), для графіка вибірки. */
  M.density = function (fam, x, theta, opts) {
    if (!finite(x) || !finite(theta)) return null;
    if (fam === "bernoulli") return x === 1 ? theta : x === 0 ? 1 - theta : 0;
    if (fam === "poisson") return theta > 0 ? D.poisson.pmf(x, { lam: theta }) : (x === 0 ? 1 : 0);
    if (fam === "exponential") return theta > 0 ? D.exponential.pdf(x, { lam: theta }) : 0;
    if (fam === "normal") return D.normal.pdf(x, { mu: theta, sigma: sigmaOf(opts) });
    if (fam === "uniform") return theta > 0 ? D.uniform.pdf(x, { a: 0, b: theta }) : 0;
    return null;
  };

  /** Одне спостереження з f(·; θ) за допомогою генератора rng (Rand.create). */
  M.sampleOne = function (fam, theta, rng, opts) {
    if (fam === "bernoulli") return rng.bernoulli(theta);
    if (fam === "poisson") {            // метод Кнута; для λ ≤ 30 точний
      var L = Math.exp(-theta), k = 0, p = 1;
      do { k++; p *= rng.next(); } while (p > L);
      return k - 1;
    }
    if (fam === "exponential") return rng.exp(theta);
    if (fam === "normal") return theta + sigmaOf(opts) * rng.normal();
    if (fam === "uniform") return theta * rng.next();
    return null;
  };

  /** Вибірка обсягу n. */
  M.sample = function (fam, theta, n, rng, opts) {
    var out = [];
    for (var i = 0; i < n; i++) out.push(M.sampleOne(fam, theta, rng, opts));
    return out;
  };

  /**
   * Числовий максимум унімодальної f на [lo; hi] методом золотого перерізу (для перевірки замкненої ОМП).
   * Значення −Infinity і NaN вважаються найгіршими.
   */
  M.maximize = function (f, lo, hi, tol) {
    var g = (Math.sqrt(5) - 1) / 2, a = lo, b = hi;
    tol = tol || 1e-10;
    function val(x) { var v = f(x); return finite(v) ? v : -Infinity; }
    var c = b - g * (b - a), d = a + g * (b - a), fc = val(c), fd = val(d);
    for (var i = 0; i < 300 && (b - a) > tol; i++) {
      if (fc > fd) { b = d; d = c; fd = fc; c = b - g * (b - a); fc = val(c); }
      else { a = c; c = d; fc = fd; d = a + g * (b - a); fd = val(d); }
    }
    return (a + b) / 2;
  };

  /**
   * Область θ для графіка ℓ(θ): від θ̂ в обидва боки, доки ℓ не впаде на drop (за замовчуванням 8) нижче максимуму
   * або не буде досягнуто межу області. {lo, hi}; null, якщо ОМП немає.
   */
  M.plotRange = function (fam, data, drop, opts) {
    var th = M.mle(fam, data);
    if (th === null) return null;
    drop = drop || 8;
    var n = data.length, fmax = M.logLik(fam, data, th, opts);
    var dom = fam === "bernoulli" ? [0, 1] : fam === "normal" ? [-Infinity, Infinity] : fam === "uniform" ? [th, Infinity] : [0, Infinity];
    var se = M.asymSE(fam, th, n, opts);
    var h0 = se !== null ? se : (fam === "bernoulli" || fam === "poisson") ? 1 / n : Math.max(Math.abs(th), 1) * 0.1;
    function f(t) { return M.logLik(fam, data, t, opts); }
    function scan(dir) {
      var d = h0, prev = th, t, v, bound = dir < 0 ? dom[0] : dom[1];
      for (var i = 0; i < 200; i++) {
        t = th + dir * d;
        if (dir < 0 ? t <= bound : t >= bound) { t = bound; v = f(t); if (finite(v) && v > fmax - drop) return t; }
        else { v = f(t); }
        if (!(v > fmax - drop)) {                    // перетин між prev і t: бісекція
          var a = prev, b = t;
          for (var j = 0; j < 40; j++) { var m = (a + b) / 2, fm = f(m); if (fm > fmax - drop) a = m; else b = m; }
          return (a + b) / 2;
        }
        prev = t; d *= 1.4;
      }
      return t;
    }
    var lo = fam === "uniform" ? th : scan(-1), hi = scan(1);
    if (fam === "uniform") lo = Math.max(0, th - 0.25 * (hi - th));
    return { lo: lo, hi: hi };
  };

  M.sum = sum; M.max = max; M.min = min;
  return M;
})();

if (typeof module !== "undefined" && module.exports) module.exports = MLE;
