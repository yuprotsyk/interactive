// Заголовки й описи сторінок: суфікс проєкту, унікальність, розумна довжина.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
const dir = new URL("../", import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith(".html") && !f.startsWith("google")); // google*.html: файл підтвердження власності
const SUF = " | Ймовірність і статистика";
const meta = (f) => {
  const s = readFileSync(new URL(f, dir), "utf8");
  return { title: (s.match(/<title>([^<]*)<\/title>/) || [])[1], desc: (s.match(/name="description" content="([^"]*)"/) || [])[1] };
};
test("кожна сторінка має title і description", () => {
  for (const f of files) { const m = meta(f); assert.ok(m.title, f + ": немає title"); assert.ok(m.desc, f + ": немає description"); }
});
test("title: суфікс проєкту на сторінках тем, довжина до 80 символів", () => {
  for (const f of files) {
    const { title } = meta(f);
    if (f !== "index.html") assert.ok(title.endsWith(SUF), f + ": немає суфікса");
    assert.ok(title.length <= 80, f + ": title задовгий (" + title.length + ")");
  }
});
test("title і description унікальні", () => {
  for (const k of ["title", "desc"]) {
    const v = files.map((f) => meta(f)[k]);
    assert.equal(new Set(v).size, v.length, k + ": є дублікати");
  }
});
test("description: від 40 до 300 символів", () => {
  for (const f of files) { const n = meta(f).desc.length; assert.ok(n >= 40 && n <= 300, f + ": " + n); }
});

const SITE = "https://yuprotsyk.github.io/interactive/";
const src = (f) => readFileSync(new URL(f, dir), "utf8");
test("canonical і Open Graph збігаються з title, description та адресою сторінки", () => {
  for (const f of files) {
    const s = src(f), m = meta(f), url = f === "index.html" ? SITE : SITE + f;
    assert.ok(s.includes(`<link rel="canonical" href="${url}">`), f + ": canonical");
    assert.ok(s.includes(`<meta property="og:title" content="${m.title}">`), f + ": og:title");
    assert.ok(s.includes(`<meta property="og:description" content="${m.desc}">`), f + ": og:description");
    assert.ok(s.includes(`<meta property="og:url" content="${url}">`), f + ": og:url");
    assert.equal((s.match(/rel="canonical"/g) || []).length, 1, f + ": canonical має бути один");
  }
});
test("sitemap.xml: рівно всі сторінки проєкту", () => {
  const x = src("sitemap.xml");
  const locs = [...x.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).sort();
  const want = files.map((f) => (f === "index.html" ? SITE : SITE + f)).sort();
  assert.deepEqual(locs, want);
});
