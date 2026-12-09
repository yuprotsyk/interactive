// Браузерна перевірка сторінки: maximum-likelihood. Зерно 2026, Бернуллі p = 0,3, n = 30: у вибірці 6 одиниць,
// p̂ = 0,2; ℓ(p̂) = 6·ln 0,2 + 24·ln 0,8 = −15,01; I(p̂) = 1/(0,2·0,8) = 6,25; SE = 1/√(30·6,25) = 0,07303
// (перевірено вручну й у tests/mle.mjs). Значення серії з 1000 вибірок це регресійні числа відтворюваної симуляції.
import assert from "node:assert";

const U = (name) => new URL("../../../" + name, import.meta.url).href;

export default async function (h) {
  const errors = [];
  for (const [w, dark] of [[375, false], [1280, false], [1280, true]]) {
    const ctx = await h.browser.newContext({ viewport: { width: w, height: 900 }, colorScheme: dark ? "dark" : "light" });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(String(e)));
    p.on("console", (m) => { if (m.type() === "error" && !/fonts|ERR_/.test(m.text())) errors.push(m.text()); });
    await p.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
    await p.goto(U("maximum-likelihood.html"));
    await p.waitForTimeout(500);
    const info = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, h1: document.querySelectorAll("h1").length,
      open: document.querySelector(".ml-explain details").open }));
    assert.ok(info.over <= 0, `${w}px: горизонтальне прокручування`);
    assert.equal(info.h1, 1); assert.equal(info.open, false, "«Докладніше» має бути згорнутим");

    if (w === 1280 && !dark) {
      const read = async () => Object.fromEntries(await p.$$eval("#dl > div", (ds) => ds.map((d) => [d.querySelector("dt").textContent, d.querySelector("dd").textContent])));
      const setRange = (id, v) => p.evaluate(([i, x]) => { const e = document.getElementById(i); e.value = String(x); e.dispatchEvent(new Event("input", { bubbles: true })); }, [id, v]);
      const noBad = async (label) => assert.ok(!/NaN|Infinity|undefined|null/.test(await p.evaluate(() => document.body.innerText)), `службові слова: ${label}`);
      let r = await read();
      assert.equal(r["Обсяг вибірки n"], "30");
      assert.equal(r["ℓ(p̂)"], "-15,01".replace("-", "−")); assert.equal(r["Інформація Фішера I(p̂)"], "6,25");
      assert.equal(r["Стандартна похибка 1/√(nI)"], "0,07303");
      assert.equal(r["95 % інтервал Вальда"], "[0,05686; 0,3431]");
      assert.equal(r["Покриває справжнє p?"], "так");
      assert.ok((await p.textContent("#dl")).includes("0,2"));
      assert.equal(await p.locator("#tbody tr").count(), 3, "таблиця серії");
      // пробне значення = оцінка → ℓ(пробне) = ℓ(p̂)
      await p.click("#toMle"); r = await read();
      assert.equal(r["ℓ(пробне значення 0,2)"], r["ℓ(p̂)"]);
      // серія накопичується й скидається до тих самих чисел
      const before = await p.textContent("#tbody");
      await p.click("#b100"); assert.notEqual(await p.textContent("#tbody"), before);
      await p.click("#reset"); assert.equal(await p.textContent("#tbody"), before, "скидання відтворює серію");
      // нова вибірка змінює оцінку, обсяг n змінює SE
      await p.click("#newSample"); const r2 = await read();
      assert.ok(r2["Оцінка p̂ (максимальна правдоподібність)"] !== undefined);
      await setRange("nRange", 120); r = await read(); assert.equal(r["Обсяг вибірки n"], "120");
      assert.ok(Number(r["Стандартна похибка 1/√(nI)"].replace(",", ".")) < 0.07303);
      // усі сім'ї: немає службових слів, є таблиця й графіки
      for (let i = 1; i <= 5; i++) {
        await p.click(`#chips button:nth-child(${i})`);
        assert.equal(await p.getAttribute(`#chips button:nth-child(${i})`, "aria-pressed"), "true");
        await noBad("сім'я " + i);
        assert.ok(await p.locator("#tbody tr").count() >= 2);
        for (const id of ["c1", "c2", "c3"]) { assert.ok((await p.getAttribute("#" + id, "aria-label")).length > 10); }
      }
      // рівномірний розподіл: немає інформації Фішера й інтервалу Вальда; пробне менше за максимум → L = 0
      r = await read(); assert.equal(r["Інформація Фішера"], "не існує"); assert.equal(r["95 % інтервал Вальда"], undefined);
      await setRange("trRange", await p.evaluate(() => Number(document.getElementById("trRange").min)));
      r = await read(); assert.ok(Object.values(r).includes("L = 0"), "L = 0 для пробного θ нижче максимуму");
      assert.ok((await p.textContent("#c1msg")).includes("L(θ) = 0"));
      // показниковий розподіл з n = 1: точні дисперсія й середнє не існують, текст без службових слів
      await p.click("#chips button:nth-child(3)"); await setRange("nRange", 1); await noBad("exp n=1");
      assert.ok((await p.textContent("#warn")).includes("n ≥ 2"));
      // нормальний розподіл: μ = 0, σ = 1
      await p.click("#chips button:nth-child(4)");
      assert.ok((await p.textContent("#srcNote")).includes("σ = 1"));
    }
    await ctx.close();
  }
  assert.deepEqual(errors, []);
}
