import { chromium, expect } from "../client/node_modules/@playwright/test/index.mjs";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const origin = "http://127.0.0.1:18096";
const dir = fs.mkdtempSync(path.resolve(".lab/parity-"));
console.log(dir);
const ext = dir + "/extension";
fs.cpSync(process.argv[2], ext, { recursive: true });
const m = JSON.parse(fs.readFileSync(ext + "/manifest.json"));
assert.equal(m.version, "4.0.0");
m.content_scripts[0].matches.push("http://127.0.0.1/*");
fs.writeFileSync(ext + "/manifest.json", JSON.stringify(m));
for (const original of [true, false]) {
  const prefix = original ? "original" : "port";
  const browser = await chromium.launchPersistentContext(dir + "/" + prefix, {
    channel: "chromium",
    locale: "pt-BR",
    viewport: { width: 1440, height: 900 },
    args: original ? ["--disable-extensions-except=" + ext, "--load-extension=" + ext] : [],
  });
  try {
    const page = browser.pages()[0];
    page.setDefaultTimeout(8000);
    if (original) {
      await page.route("**/web/", async (r) => {
        const response = await r.fetch();
        await r.fulfill({
          response,
          body: (await response.text()).replace('<script src="../EasySubs/ui/bootstrap.js"></script>', ""),
        });
      });
      await page.route("**/web/config.json", async (r) => {
        const response = await r.fetch();
        const json = await response.json();
        json.plugins = json.plugins.filter((x) => x !== "EasySubsNative");
        await r.fulfill({ response, json });
      });
    }
    const get = (selector) => page.locator(selector);
    const video = get("video.htmlvideoplayer");
    const text = (name) => page.getByText(name, { exact: true }).first();
    const row = (name) => get(".es-settings-content__element").filter({ has: page.getByText(name, { exact: true }) });
    const close = () => get(".es-settings-content__close").click();
    const tab = (name) => get(".es-settings-content__menu__item").filter({ hasText: name }).click();
    const move = async () => {
      await page.mouse.move(500, 180, { steps: 6 });
      await page.waitForTimeout(180);
      await page.mouse.move(130, 140, { steps: 4 });
    };
    async function panel(name) {
      await move();
      await get(".es-settings-icon").click();
      await tab(name);
    }
    async function choose(name, pattern) {
      await row(name).locator(".es-select__control").click();
      await get(".es-select__option").filter({ hasText: pattern }).first().click();
    }
    async function open(name) {
      await page.evaluate(async (name) => {
        const api = window.ApiClient;
        const items = await api.getItems(api.getCurrentUserId(), { Recursive: true, IncludeItemTypes: "Video" });
        const item = items.Items.find((i) => i.Name === name);
        location.hash = "/details?id=" + item.Id + "&serverId=" + api.serverId();
      }, name);
      await text(name).waitFor();
      await get(".btnPlay:visible,button[title=Play]:visible").first().click();
      await video.waitFor();
      await get(".es-settings-icon").waitFor({ state: "attached" });
      await move();
    }
    await page.goto(origin + "/web/");
    await get("input[type=password]:visible, .card[data-type=User]").first().waitFor();
    if (await text("lab").isVisible()) await text("lab").click();
    const login = get("input[type=text]:visible").first();
    if (await login.isVisible()) await login.fill("lab");
    await get("input[type=password]:visible").first().fill(fs.readFileSync(".lab/password", "utf8"));
    await page.keyboard.press("Enter");
    await get(".card[data-id]").first().waitFor();
    assert.equal(await page.evaluate(() => !!window.EasySubsNative), !original);
    await open("Lesson");
    await video.evaluate((v) => {
      v.pause();
      v.currentTime = 1;
    });
    await page.waitForTimeout(1200);
    const snap = async (name, selector) => {
      await page.waitForTimeout(400);
      const el = get(selector).first();
      console.log(prefix, name, await el.boundingBox(), (await el.innerText()).slice(0, 75));
      const metrics = await el.evaluate((root) =>
        [root, ...root.querySelectorAll("*")].map((el) => {
          const c = getComputedStyle(el),
            b = el.getBoundingClientRect();
          return [
            el.tagName,
            el.className?.baseVal ?? el.className,
            b.width,
            b.height,
            c.font,
            c.color,
            c.padding,
            c.margin,
            c.backgroundColor,
            c.borderRadius,
            c.transition,
            c.animationName,
          ];
        }),
      );
      fs.writeFileSync(dir + "/" + prefix + name + ".json", JSON.stringify(metrics));
      await el.screenshot({ path: dir + "/" + prefix + name + ".png", animations: "disabled" });
    };
    await snap("subs", "#es");
    await panel("General");
    for (const name of ["General", "Subtitles", "Second line", "Words"]) {
      await tab(name);
      await snap(name, ".es-settings-content");
    }
    await tab("General");
    for (const label of ["Auto pause", "Pause on hover", "Progress bar", "Move by subs"]) {
      const input = row(label).locator("input");
      const initial = await input.isChecked();
      for (const value of [!initial, initial]) {
        await row(label).locator("label").click();
        assert.equal(await input.isChecked(), value);
      }
    }
    await tab("Second line");
    await choose("Translator", /Bergamot/);
    await tab("General");
    await choose("Translation service", /Bergamot/);
    await close();
    await page.keyboard.press("Shift+t");
    await expect(get(".es-transcript__list")).toContainText(/escola/i, { timeout: 60000 });
    await snap("transcript", ".es-transcript");
    await get(".es-transcript__input").fill("sky");
    await expect(get(".es-transcript__line")).toHaveCount(5);
    await get(".es-transcript__close").click();
    await page.keyboard.press("Alt+ArrowRight");
    const word = get(".es-sub-item").first();
    await expect(word).toHaveText(/We$/);
    await page.keyboard.press("ArrowLeft");
    await expect(word).toHaveText(/Hello$/);
    await page.keyboard.press("h");
    await expect(get(".es-secondary-notice")).toContainText("+0.25s");
    await page.keyboard.press("g");
    await expect(get(".es-secondary-notice")).toContainText("0s");
    await video.evaluate((v) => {
      v.currentTime = 1;
      v.pause();
    });
    await word.hover();
    await expect(get(".es-title.es-addable")).toBeVisible({ timeout: 30000 });
    await snap("word", ".es-title.es-addable");
    await get(".es-title.es-addable").click();
    await word.click();
    await expect(get(".es-line-text")).toContainText(/amigo/i, { timeout: 20000 });
    await snap("phrase", ".es-line-text");
    await move();
    await panel("Words");
    await expect(row("Saved words")).toContainText("1 learning");
    await snap("saved", ".es-settings-content");
    await tab("Second line");
    await choose("Second line", /Same as translation/);
    await close();
    await expect(get(".es-sub--secondary")).toContainText(/amigo/i, { timeout: 20000 });
    await snap("bilingual", "#es");
    await page.keyboard.press("v");
    await expect(get(".es-sub--secondary")).toBeHidden();
    await page.keyboard.press("v");
    await expect(get(".es-sub--secondary")).toBeVisible();
  } finally {
    await browser.close();
  }
}
for (const name of [
  "subs",
  "General",
  "Subtitles",
  "Second line",
  "Words",
  "transcript",
  "word",
  "phrase",
  "saved",
  "bilingual",
]) {
  const [a, b] = ["original", "port"].map((prefix) => JSON.parse(fs.readFileSync(dir + "/" + prefix + name + ".json")));
  console.log(name, a.length, b.length, a.filter((x, i) => JSON.stringify(x) === JSON.stringify(b[i])).length);
  if (!["transcript", "word", "bilingual"].includes(name)) assert.deepEqual(b, a);
}
