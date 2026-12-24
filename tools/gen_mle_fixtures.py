"""Еталони для tests/mle.mjs: scipy. Лог-правдоподібності на готових вибірках, ОМП (scipy.fit там, де є),
точні розподіли оцінок (обернений гамма для показникового, бета для максимуму рівномірного, нормальний),
критичне значення z. Запуск: python3 tools/gen_mle_fixtures.py"""
import json
import numpy as np
import scipy
from scipy import stats

rng = np.random.default_rng(2026)
out = {"scipy": scipy.__version__, "numpy": np.__version__, "cases": [], "estimator": [], "z": {}}

def add(fam, data, thetas, opts=None, mle=None):
    opts = opts or {}
    data = [float(v) for v in data]
    if fam == "bernoulli":
        ll = [float(np.sum(stats.bernoulli.logpmf(data, t))) for t in thetas]
    elif fam == "poisson":
        ll = [float(np.sum(stats.poisson.logpmf(data, t))) for t in thetas]
    elif fam == "exponential":
        ll = [float(np.sum(stats.expon.logpdf(data, scale=1 / t))) for t in thetas]
    elif fam == "normal":
        ll = [float(np.sum(stats.norm.logpdf(data, loc=t, scale=opts.get("sigma", 1)))) for t in thetas]
    elif fam == "uniform":
        ll = [float(np.sum(stats.uniform.logpdf(data, loc=0, scale=t))) for t in thetas]
        ll = [v if np.isfinite(v) else None for v in ll]      # None = L(θ) = 0
    out["cases"].append({"fam": fam, "data": data, "opts": opts, "thetas": thetas, "ll": ll, "mle": mle})

add("bernoulli", [1] * 7 + [0] * 13, [0.1, 0.35, 0.5, 0.9], mle=7 / 20)
add("bernoulli", [0, 0, 0, 0], [0.1, 0.5], mle=0.0)
add("poisson", [2, 3, 1, 0, 4], [0.5, 2, 3.5], mle=2.0)
add("poisson", [0, 0, 0], [0.3, 1.0], mle=0.0)
d = [0.5, 1.2, 0.8, 2.0]
loc, scale = stats.expon.fit(d, floc=0)
add("exponential", d, [0.3, 1 / np.mean(d), 2.0], mle=float(1 / scale))
loc, scale = stats.norm.fit([1, 2, 3])
add("normal", [1, 2, 3], [0, 1.5, 2, 4], mle=float(loc))
x = np.round(rng.normal(3, 2, 25), 3).tolist()
loc, scale = stats.norm.fit(x)
add("normal", x, [2.5, float(loc), 3.5], {"sigma": 2.0}, mle=float(loc))
add("uniform", [2, 5, 7], [6, 7, 8, 12], mle=7.0)

# Точні розподіли оцінки
for n in (3, 5, 12, 40):
    lam = 1.7
    d = stats.invgamma(a=n, scale=n * lam)
    out["estimator"].append({"fam": "exponential", "n": n, "theta": lam,
        "mean": float(d.mean()) if n > 1 else None, "var": float(d.var()) if n > 2 else None,
        "pdf": [[t, float(d.pdf(t))] for t in (0.8, 1.5, 1.7, 2.5, 4.0)]})
    th = 8.0
    d = stats.beta(n, 1, scale=th)
    out["estimator"].append({"fam": "uniform", "n": n, "theta": th, "mean": float(d.mean()), "var": float(d.var()),
        "pdf": [[t, float(d.pdf(t))] for t in (1.0, 4.0, 7.0, 7.9, 8.0, 8.5)]})
    d = stats.norm(loc=1.5, scale=2.0 / np.sqrt(n))
    out["estimator"].append({"fam": "normal", "n": n, "theta": 1.5, "sigma": 2.0, "mean": 1.5, "var": float(d.var()),
        "pdf": [[t, float(d.pdf(t))] for t in (0.0, 1.0, 1.5, 2.2)]})

out["z"] = {str(l): float(stats.norm.ppf(0.5 + l / 2)) for l in (0.8, 0.9, 0.95, 0.99)}
json.dump(out, open("tests/fixtures/mle.json", "w"), indent=1)
print("ok", len(out["cases"]), len(out["estimator"]))
