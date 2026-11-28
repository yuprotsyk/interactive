// Перевірка multiple.js: скориговані p за statsmodels, p-значення й потужність за scipy, властивості процедур симуляцією.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const require = createRequire(import.meta.url);
globalThis.Stat = require("../common.js");
globalThis.Dist = require("../distributions.js");
globalThis.Rand = require("../random.js");
const Multi = require("../multiple.js");
const fx = JSON.parse(readFileSync(new URL("./fixtures/multiple.json", import.meta.url), "utf8"));
const near = (a, b, tol, label) => assert.ok(Math.abs(a - b) <= tol, `${label}: ${a} проти ${b}`);

test("скориговані p-значення збігаються зі statsmodels (Бонферроні, Холм, Бенджаміні–Хохберг)", () => {
  for (const row of fx.adjust) for (const k of ["bonferroni", "holm", "bh"]) {
    const a = Multi.adjust(row.p, k);
    a.forEach((v, i) => near(v, row[k][i], 1e-12, `${k} m=${row.p.length} i=${i}`));
    assert.deepEqual(Multi.reject(row.p, k, 0.05), row[k + "_rej"], `відхилення ${k} m=${row.p.length}`);
  }
});

test("двобічне p-значення z збігається зі scipy", () => {
  for (const r of fx.pz) near(Multi.pTwoSided(r.z), r.p, 1e-12 + 1e-9 * r.p, "p(z=" + r.z + ")");
});

test("потужність z-тесту й 1 − (1 − α)^m збігаються зі scipy", () => {
  for (const r of fx.power) near(Multi.powerAt(r.lambda, r.c), r.power, 1e-9, `потужність λ=${r.lambda} c=${r.c}`);
  for (const r of fx.fwer) near(Multi.fwerIndep(r.m, r.alpha), r.v, 1e-12, "FWER m=" + r.m);
});

test("Холм відхиляє не менше за Бонферроні; відхилення за правилом порогів збігається зі скоригованим p", () => {
  const rng = Rand.create(3);
  for (let t = 0; t < 300; t++) {
    const s = Multi.simulate(20, 5, 3, rng), a = 0.05;
    const b = Multi.reject(s.p, "bonferroni", a), h = Multi.reject(s.p, "holm", a), g = Multi.reject(s.p, "bh", a);
    b.forEach((x, i) => { if (x) assert.ok(h[i], "Холм ⊇ Бонферроні"); if (h[i]) assert.ok(g[i], "BH ⊇ Холм"); });
    // правило Холма за порогами α/(m − j + 1) із зупинкою
    const idx = s.p.map((_, i) => i).sort((x, y) => s.p[x] - s.p[y] || x - y); let k = 0;
    while (k < 20 && s.p[idx[k]] <= Multi.threshold("holm", 20, k + 1, a) * (1 + 1e-12)) k++;
    assert.equal(h.filter(Boolean).length, k, "Холм: число відхилень");
    // правило BH: найбільше k з p₍ₖ₎ ≤ kα/m
    let kb = 0; for (let j = 1; j <= 20; j++) if (s.p[idx[j - 1]] <= Multi.threshold("bh", 20, j, a) * (1 + 1e-12)) kb = j;
    assert.equal(g.filter(Boolean).length, kb, "BH: число відхилень");
  }
});

test("симуляція: FWER ≈ 1 − (1 − α)^m без поправки, ≤ α з поправками Бонферроні й Холма; FDR (BH) ≤ m₀α/m", () => {
  const rng = Rand.create(2026), R = 20000, m = 20, a = 0.05, res = {};
  for (const k of ["none", "bonferroni", "holm", "bh"]) res[k] = Multi.acc();
  for (let t = 0; t < R; t++) { const s = Multi.simulate(m, 0, 0, rng); for (const k in res) Multi.add(res[k], Multi.tally(s, k, a), 0); }
  const sd = (p) => Math.sqrt(p * (1 - p) / R);
  near(Multi.res(res.none).fwer, Multi.fwerIndep(m, a), 4 * sd(Multi.fwerIndep(m, a)), "FWER без поправки");
  for (const k of ["bonferroni", "holm", "bh"]) near(Multi.res(res[k]).fwer, a, 0.012, "FWER " + k + " при m₀ = m"); // BH за повної H₀ дає FWER = FDR ≈ α
  // змішаний випадок: m₀ = 15, 5 ефектів λ = 3
  const mix = {}; for (const k of ["none", "bonferroni", "holm", "bh"]) mix[k] = Multi.acc();
  for (let t = 0; t < R; t++) { const s = Multi.simulate(m, 5, 3, rng); for (const k in mix) Multi.add(mix[k], Multi.tally(s, k, a), 5); }
  const m0 = 15, bound = m0 * a / m;
  assert.ok(Multi.res(mix.bonferroni).fwer <= bound + 0.01 && Multi.res(mix.holm).fwer <= bound + 0.01, "FWER ≤ m₀α/m");
  near(Multi.res(mix.bh).fdr, bound, 0.01, "FDR BH ≈ m₀α/m (незалежні, неперервні)");
  assert.ok(Multi.res(mix.bh).fdr <= bound + 0.005, "FDR ≤ m₀α/m");
  // потужність: Бонферроні за теорією
  near(Multi.res(mix.bonferroni).power, Multi.powerAt(3, a / m), 0.01, "потужність Бонферроні");
  near(Multi.res(mix.none).power, Multi.powerAt(3, a), 0.01, "потужність без поправки");
  assert.ok(Multi.res(mix.holm).power >= Multi.res(mix.bonferroni).power - 1e-9);
  assert.ok(Multi.res(mix.bh).power >= Multi.res(mix.holm).power - 0.005);
});

test("граничні випадки: m = 1, однакові p, p = 0 і 1", () => {
  assert.deepEqual(Multi.adjust([0.03], "holm"), [0.03]);
  assert.deepEqual(Multi.adjust([0.03], "bh"), [0.03]);
  assert.deepEqual(Multi.adjust([0, 1], "bonferroni"), [0, 1]);
  Multi.adjust([0.2, 0.2, 0.2], "bh").forEach((v) => near(v, 0.2, 1e-15, "BH, однакові p"));
  near(Multi.fwerIndep(1, 0.05), 0.05, 1e-15, "m = 1");
  assert.throws(() => Multi.adjust([0.1], "x"));
});
