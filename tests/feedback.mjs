// Посилання зворотного зв'язку: адреса форми issue, кодування, відповідність шаблону.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const Stat = require("../common.js");

test("feedbackUrl: репозиторій, шаблон, заголовок і адреса сторінки закодовано", () => {
  const u = new URL(Stat.feedbackUrl("Множинні перевірки та p-hacking", "multiple-testing.html"));
  assert.equal(u.origin + u.pathname, "https://github.com/yuprotsyk/interactive/issues/new");
  assert.equal(u.searchParams.get("template"), "feedback.yml");
  assert.equal(u.searchParams.get("title"), "[Множинні перевірки та p-hacking] ");
  assert.equal(u.searchParams.get("page"), "https://yuprotsyk.github.io/interactive/multiple-testing.html");
});

test("feedbackUrl: спеціальні символи в назві не ламають адресу", () => {
  const u = new URL(Stat.feedbackUrl("A & B = «C»? #1", "x.html"));
  assert.equal(u.searchParams.get("title"), "[A & B = «C»? #1] ");
  assert.equal([...u.searchParams.keys()].join(","), "template,title,page");
});

test("шаблон форми: файл існує, має поле page, яке підставляє посилання, і потрібні ключі", () => {
  const y = readFileSync(new URL("../.github/ISSUE_TEMPLATE/feedback.yml", import.meta.url), "utf8");
  for (const k of ["name:", "description:", "body:", "labels:", "id: page", "id: kind", "id: where", "id: what"]) assert.ok(y.includes(k), "немає " + k);
});
