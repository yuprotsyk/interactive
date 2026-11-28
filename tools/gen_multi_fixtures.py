"""Еталони для tests/multiple.mjs: statsmodels.multipletests (bonferroni, holm, fdr_bh), scipy.stats (p-значення z, потужність).
Запуск: python3 tools/gen_multi_fixtures.py"""
import json
import numpy as np
from scipy import stats
from statsmodels.stats.multitest import multipletests

rng = np.random.default_rng(11)
out = {"adjust": [], "pz": [], "power": [], "fwer": []}
for m in (1, 2, 5, 10, 20, 50):
    z = rng.normal(0, 1, m) + np.where(np.arange(m) < m // 4, 3.0, 0.0)
    p = np.round(2 * stats.norm.sf(np.abs(z)), 12)
    if m == 10: p[3] = p[4]  # зв'язок (рівні p)
    row = {"p": p.tolist()}
    for name, meth in (("bonferroni", "bonferroni"), ("holm", "holm"), ("bh", "fdr_bh")):
        row[name] = multipletests(p, alpha=0.05, method=meth)[1].tolist()
        row[name + "_rej"] = multipletests(p, alpha=0.05, method=meth)[0].tolist()
    out["adjust"].append(row)
for z in (0.0, 0.5, 1.0, 1.96, 3.3, 5.0, 8.0):
    out["pz"].append({"z": z, "p": float(2 * stats.norm.sf(z))})
for lam in (2.0, 3.0, 4.0):
    for c in (0.05, 0.05 / 20, 0.001):
        zc = stats.norm.isf(c / 2)
        out["power"].append({"lambda": lam, "c": c, "power": float(stats.norm.sf(zc - lam) + stats.norm.cdf(-zc - lam))})
for m in (1, 5, 20, 100):
    out["fwer"].append({"m": m, "alpha": 0.05, "v": 1 - 0.95 ** m})
json.dump(out, open("tests/fixtures/multiple.json", "w"), indent=1)
print("ok")
