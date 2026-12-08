// Браузерна перевірка сторінки: multiple-testing. Зерно фіксоване (5): перше дослідження m = 20, усі H₀ істинні.
import assert from "node:assert";

const U = (name) => new URL("../../../" + name, import.meta.url).href;

export default async function (h) {
  const errors = [];
  for (const [w, dark] of [[375, false], [1280, false], [1280, true]]) {
    const ctx = await h.browser.newContext({ viewport: { width: w, height: 900 }, colorScheme: dark ? "dark" : "light" });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(String(e)));
    p.on("console", (m) => { if (m.type() === "error" && !/fonts|ERR_/.test(m.text())) errors.push(m.text()); });
    await p.goto(U("multiple-testing.html"));
    await p.waitForTimeout(500);
    const info = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, h1: document.querySelectorAll("h1").length,
      open: document.querySelector(".ml-explain details").open }));
    assert.ok(info.over <= 0, `${w}px: горизонтальне прокручування`);
    assert.equal(info.h1, 1); assert.equal(info.open, false, "«Докладніше» має бути згорнутим");

    if (w === 1280 && !dark) {
      const rows = async () => p.$$eval("#tbl tbody tr", (trs) => trs.map((t) => [...t.querySelectorAll("td")].map((d) => d.textContent)));
      const read = async () => Object.fromEntries(await p.$$eval("#dl > div", (ds) => ds.map((d) => [d.querySelector("dt").textContent, d.querySelector("dd").textContent])));
      let t = await rows(), r = await read();
      assert.equal(r["Без поправки: 1 − (1 − α)^m₀"], "0,6415");
      assert.deepEqual(t.map((x) => x.slice(0, 3)), [["Без поправки", "2", "2"], ["Бонферроні", "0", "0"], ["Холм", "0", "0"], ["Бенджаміні–Хохберг", "0", "0"]]);
      assert.equal(t[0].length, 5, "без істинних ефектів стовпця «Потужність» немає");
      await p.click("#b1000"); t = await rows(); r = await read();
      assert.equal(r["Кількість досліджень"].replace(/\s/g, ""), "1001");
      assert.deepEqual(t.map((x) => [x[3], x[4]]), [["0,623", "0,623"], ["0,055", "0,055"], ["0,055", "0,055"], ["0,056", "0,056"]]);
      // істинні ефекти: з'являється потужність, а λ стає доступним
      assert.ok(await p.$eval("#lSeg button", (b) => b.disabled));
      await p.click("#eSeg button:nth-child(3)"); t = await rows(); r = await read();
      assert.equal(t[0].length, 6); assert.equal(r["Кількість істинних H₀ m₀"], "15");
      assert.ok(!(await p.$eval("#lSeg button", (b) => b.disabled)));
      assert.equal(r["Межа FWER для Бонферроні й Холма: m₀α/m"], "0,0375");
      // найменша кількість перевірок і α = 0,01
      await p.click("#mSeg button:nth-child(1)"); await p.click("#aSeg button:nth-child(2)"); r = await read();
      assert.equal(r["Кількість істинних H₀ m₀"], "4");
      const text = await p.evaluate(() => document.body.innerText);
      assert.ok(!/NaN|Infinity|undefined/.test(text), "службові слова в тексті");
    }
    await ctx.close();
  }
  assert.deepEqual(errors, []);
}
