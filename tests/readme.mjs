// README: сторінки згруповані й упорядковані так само, як на головній сторінці.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
function fromIndex() {
  const out = []; let g = null;
  for (const m of read("index.html").matchAll(/<h3 class="group-title"[^>]*>([^<]*)<span|<a href="([\w-]+\.html)"/g)) {
    if (m[1]) { g = m[1].trim(); } else out.push(g + " | " + m[2]);
  }
  return out;
}
function fromReadme() {
  const out = []; let g = null;
  for (const line of read("README.md").split("\n")) {
    const h = line.match(/^#### (.+)/), r = line.match(/^\| \[[^\]]*\]\(([\w-]+\.html)\)/);
    if (h) g = h[1].trim(); else if (r) out.push(g + " | " + r[1]);
  }
  return out;
}
test("README: групи й порядок сторінок збігаються з головною", () => {
  assert.deepEqual(fromReadme(), fromIndex());
});
