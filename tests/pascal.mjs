// Трикутник Паскаля (Comb.row, Comb.isOdd): точні значення проти math.comb, властивості рядків.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
globalThis.Comb = require("../combinatorics.js");
const fx = JSON.parse(readFileSync(new URL("./fixtures/pascal.json", import.meta.url), "utf8"));

test("рядки трикутника Паскаля збігаються з math.comb", () => {
  for (const n in fx.pascal) assert.deepEqual(Comb.row(Number(n)).map(String), fx.pascal[n], "n = " + n);
  assert.deepEqual(Comb.row(-1), []);
});

test("властивості трикутника: правило додавання, симетрія, сума 2ⁿ, знакозмінна сума, парність (Куммер, Лукас)", () => {
  for (let n = 1; n <= 60; n++) {
    const r = Comb.row(n), q = Comb.row(n - 1);
    let sum = BigInt(0), alt = BigInt(0);
    r.forEach((v, k) => {
      sum += v; alt += k % 2 === 0 ? v : -v;
      assert.equal(v, r[n - k], "симетрія");
      if (k > 0 && k < n) assert.equal(v, q[k - 1] + q[k], "правило додавання");
      const odd = v % BigInt(2) === BigInt(1);
      assert.equal(odd, Comb.isOdd(n, k), `парність C(${n}, ${k})`);
      assert.equal(odd, (k & n) === k, `теорема Лукаса для p = 2: C(${n}, ${k})`);
    });
    assert.equal(sum, BigInt(2) ** BigInt(n)); assert.equal(alt, BigInt(0));
  }
  assert.equal(Comb.isOdd(5, 6), false);
});

test("біном Ньютона: (a + b)ⁿ = Σ C(n, k) aⁿ⁻ᵏ bᵏ для цілих a, b", () => {
  for (const [a, b] of [[2, 3], [-1, 4], [5, -7], [0, 3]]) for (let n = 0; n <= 12; n++) {
    let s = 0; Comb.row(n).forEach((c, k) => { s += Number(c) * Math.pow(a, n - k) * Math.pow(b, k); });
    assert.equal(s, Math.pow(a + b, n), `a = ${a}, b = ${b}, n = ${n}`);
  }
});
