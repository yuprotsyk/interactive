// Браузерна перевірка сторінки: pascal-triangle. Початково n = 6, k = 2, 10 рядків, режим «Правило додавання».
import assert from "node:assert";

const U = (name) => new URL("../../../" + name, import.meta.url).href;

export default async function (h) {
  const errors = [];
  for (const [w, dark] of [[375, false], [1280, false], [1280, true]]) {
    const ctx = await h.browser.newContext({ viewport: { width: w, height: 900 }, colorScheme: dark ? "dark" : "light" });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(String(e)));
    p.on("console", (m) => { if (m.type() === "error" && !/fonts|ERR_/.test(m.text())) errors.push(m.text()); });
    await p.goto(U("pascal-triangle.html"));
    await p.waitForTimeout(500);
    const info = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, h1: document.querySelectorAll("h1").length,
      open: document.querySelector(".ml-explain details").open }));
    assert.ok(info.over <= 0, `${w}px: горизонтальне прокручування`);
    assert.equal(info.h1, 1); assert.equal(info.open, false, "«Докладніше» має бути згорнутим");

    if (w === 1280 && !dark) {
      const read = async () => Object.fromEntries(await p.$$eval("#dl > div", (ds) => ds.map((d) => [d.querySelector("dt").textContent, d.querySelector("dd").textContent])));
      let r = await read();
      assert.equal(r["C(6, 2)"], "15"); assert.equal(r["Симетрія"], "C(6, 4) = 15");
      assert.equal(r["Правило додавання"], "C(5, 1) + C(5, 2) = 5 + 10 = 15");
      assert.equal(r["Сума рядка 6"], "2⁶ = 64"); assert.equal(r["Парність"], "непарне");
      assert.equal(r["P(X = 2), X ~ Bin(6; 1/2)"], "0,2344");
      assert.equal(await p.textContent("#expn"), "(a + b)⁶ = a⁶ + 6a⁵b + 15a⁴b² + 20a³b³ + 15a²b⁴ + 6ab⁵ + b⁶");
      // введення
      await p.fill("#nIn", "9"); await p.fill("#kIn", "4"); r = await read();
      assert.equal(r["C(9, 4)"], "126"); assert.equal(r["Сума рядка 9"].replace(/\s/g, ""), "2⁹=512");
      // крайнє число
      await p.fill("#kIn", "0"); r = await read();
      assert.equal(r["Правило додавання"], "Крайнє число: C(9, 0) = 1");
      // некоректне введення
      await p.fill("#kIn", "12");
      assert.equal(await p.getAttribute("#kIn", "aria-invalid"), "true"); assert.ok(!(await p.$eval("#err", (e) => e.hidden)));
      await p.fill("#nIn", "99"); assert.equal(await p.getAttribute("#nIn", "aria-invalid"), "true");
      await p.fill("#nIn", "3"); await p.fill("#kIn", "1"); r = await read();
      assert.equal(r["C(3, 1)"], "3"); assert.ok(await p.$eval("#err", (e) => e.hidden));
      // клацання на трикутнику: рядок 5, місце 2 (10 рядків)
      const box = await p.$eval("#c1", (c) => { const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width }; });
      const cw = Math.min(60, Math.max(26, box.w / 10)), ch = Math.min(40, Math.max(22, cw * 0.78));
      await p.mouse.click(box.x + box.w / 2 + (2 - 5 / 2) * cw, box.y + 6 + 5 * ch + ch / 2);
      r = await read(); assert.equal(r["C(5, 2)"], "10");
      // 16 рядків, режими
      await p.click("#rSeg button:nth-child(3)"); await p.fill("#nIn", "15"); await p.fill("#kIn", "7"); r = await read();
      assert.equal(r["C(15, 7)"], "6435");
      for (const i of [2, 3, 4]) { await p.click(`#mSeg button:nth-child(${i})`); assert.ok((await p.textContent("#legend1")).length > 0); }
      const text = await p.evaluate(() => document.body.innerText);
      assert.ok(!/NaN|Infinity|undefined/.test(text), "службові слова в тексті");
    }
    if (w === 375) assert.ok(await p.$eval("#rSeg button:nth-child(3)", (b) => b.disabled), "16 рядків недоступні на вузькому екрані");
    await ctx.close();
  }
  assert.deepEqual(errors, []);
}
