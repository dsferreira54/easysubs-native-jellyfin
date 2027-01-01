// Run with the isolated server and synthetic library from tests/setup.py.
import { chromium, expect } from "../client/node_modules/@playwright/test/index.mjs";
import fs from "node:fs";
import assert from "node:assert/strict";

const baseline = process.argv.includes("--baseline");
const origin = "http://127.0.0.1:18096";
const headed = process.argv.includes("--headed");
const browser = await chromium.launch({
  channel: process.env.BROWSER || "chrome",
  headless: !headed,
  args: process.argv.includes("--maximized") ? ["--start-maximized"] : [],
});
const page = await browser.newPage({ viewport: headed ? null : { width: 1440, height: 900 }, locale: "pt-BR" });
page.setDefaultTimeout(10000);
const errors = [];
const tracks = new Set();
const streams = [];
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.stack?.slice(0, 500));
});
page.on("response", (res) => {
  const path = new URL(res.url()).pathname;
  if (path === "/EasySubs/Services" && res.status() >= 400 && res.status() !== 401 && res.status() !== 400)
    console.error("Provider HTTP", res.status(), new URL(res.request().postDataJSON().url).hostname);
  if (/Subtitles\/\d+\/Stream.vtt/i.test(path) && res.ok()) tracks.add(path);
  if (/\/Videos\/[^/]+\/(stream\.|\.m3u8)/i.test(path)) streams.push(path);
});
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
async function session(name) {
  const method = () =>
    page.evaluate(async () => {
      const api = window.ApiClient;
      const sessions = await api.getJSON(api.getUrl("Sessions"));
      return sessions.find((s) => s.DeviceId === api.deviceId() && s.NowPlayingItem)?.PlayState.PlayMethod;
    });
  await expect.poll(method).toBeTruthy();
  const current = await method();
  console.log(name, current);
  assert.equal(current, "DirectPlay");
  if (name.startsWith("MKV")) {
    if (baseline) fs.writeFileSync(".lab/mkv-method", current);
    else if (fs.existsSync(".lab/mkv-method")) assert.equal(current, fs.readFileSync(".lab/mkv-method", "utf8"));
  }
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
  if (!baseline) await get(".es-settings-icon").waitFor({ state: "attached" });
  await move();
}
async function drop(name, data, shiftKey = false) {
  await page.evaluate(
    ({ name, data, shiftKey }) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([data], name, { type: "text/plain" }));
      const target = document.querySelector("video");
      for (const type of ["dragover", "drop"])
        target.dispatchEvent(
          new DragEvent(type, {
            bubbles: true,
            cancelable: true,
            clientX: 300,
            clientY: 200,
            dataTransfer: transfer,
            shiftKey,
          }),
        );
    },
    { name, data, shiftKey },
  );
}
async function exit() {
  await move();
  await page.goBack();
  await expect(get("#es, #es-top, #es-transcript, .es-settings, .es-progress-bar, .es-settings-portal")).toHaveCount(0);
  await expect(video).toHaveCount(0);
}
try {
  await page.goto(origin + "/web/");
  await get("input[type=password]:visible, .card[data-type=User]").first().waitFor();
  if (await text("lab").isVisible()) await text("lab").click();
  const login = get("input[type=text]:visible").first();
  if (await login.isVisible()) await login.fill("lab");
  await get("input[type=password]:visible").first().fill(fs.readFileSync(".lab/password", "utf8"));
  await page.keyboard.press("Enter");
  await get(".card[data-id]").first().waitFor();
  if (process.argv.includes("--split-origin")) {
    // Both addresses reach the lab, but Chromium treats them as distinct origins.
    const apiOrigin = "http://localhost:18096";
    await page.evaluate((apiOrigin) => {
      const api = window.ApiClient;
      const getUrl = api.getUrl.bind(api);
      api.getUrl = (...args) => {
        const url = new URL(getUrl(...args));
        if (url.pathname === "/EasySubs/Services" || url.pathname.endsWith("/Stream.vtt"))
          return apiOrigin + url.pathname + url.search;
        return url.href;
      };
    }, apiOrigin);
    const services = [];
    page.on("response", (res) => {
      const url = new URL(res.url());
      if (url.pathname === "/EasySubs/Services" && res.request().method() === "POST")
        services.push([url.origin, res.status(), res.headers()["access-control-expose-headers"]]);
    });
    await open("Lesson");
    await video.evaluate((v) => {
      v.pause();
      v.currentTime = 1;
    });
    const word = get(".es-sub-item").first();
    await expect(word).toHaveText("Hello");
    await panel("General");
    await choose("Translation service", /Bergamot/);
    await close();
    await word.hover();
    await expect(get(".es-title.es-addable")).toBeVisible({ timeout: 60000 });
    await word.click();
    await expect(get(".es-line-text")).toContainText(/amigo/i, { timeout: 30000 });
    assert.ok(services.length > 0 && services.every(([host]) => host === apiOrigin));
    assert.ok(services.some(([, status, exposed]) => status === 200 && exposed?.includes("X-Provider-Type")));
    await session("Split-origin translation");
    await exit();
    assert.deepEqual(errors, []);
    console.log("PASS split-origin");
  } else if (process.argv.includes("--custom")) {
    const { checkCustom } = await import("./custom.mjs");
    const pause = () => video.evaluate((v) => v.pause());
    const play = () => video.evaluate((v) => v.play());
    const cueStart = async () => {
      await pause();
      await video.evaluate((v) => (v.currentTime = 1));
    };
    await checkCustom({ page, pause, play, cueStart, get, open, exit, session, panel, tab, choose, close, move, row });
    assert.deepEqual(errors, []);
    console.log("PASS custom");
  } else if (process.argv.includes("--playback")) {
    const { checkPlayback } = await import("./playback.mjs");
    await checkPlayback({ page, get, open, exit, session, video, panel, choose, close, move, row, drop, streams });
    assert.deepEqual(errors, []);
    console.log("PASS playback");
  } else if (process.argv.includes("--media")) {
    const { checkMedia } = await import("./media.mjs");
    const cueStart = () =>
      video.evaluate((v) => {
        v.pause();
        v.currentTime = 1;
      });
    await checkMedia({ page, get, open, exit, session, cueStart, panel, choose, close, move, row });
    assert.deepEqual(errors, []);
    console.log("PASS media");
  } else if (baseline) {
    assert.equal(await page.evaluate(() => typeof window.EasySubsNative), "undefined");
    for (const name of ["Lesson", "Embedded"]) {
      await open(name);
      await session(name === "Lesson" ? "MP4 without plugin" : "MKV without plugin");
      await exit();
    }
    console.log("PASS baseline");
  } else {
    const access = await page.evaluate(async () => {
      const post = async (token) =>
        (
          await fetch("../EasySubs/Services", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(token ? { Authorization: 'MediaBrowser Token="' + token + '"' } : {}),
            },
            body: JSON.stringify({ url: "https://example.invalid/", method: "GET", headers: {} }),
          })
        ).status;
      return [await post(), await post(window.ApiClient.accessToken())];
    });
    assert.deepEqual(access, [401, 400]);
    console.log("Service authentication and allowlist", access);
    await open("Lesson");
    await expect(get(".es-sub").first()).toBeVisible();
    await video.evaluate((v) => {
      v.currentTime = 1;
    });
    const word = get(".es-sub-item").first();
    await expect(word).toHaveText("Hello");
    await session("MP4 at start");
    if (process.argv.includes("--bergamot")) {
      await video.evaluate((v) => v.pause());
      await panel("General");
      await choose("Translation service", /Bergamot/);
      await expect(get(".es-settings-content")).toContainText("translates on this device", { timeout: 60000 });
      await close();
      await move();
      await video.evaluate(async (v) => {
        v.currentTime = 1;
        await v.play();
      });
      await expect(word).toHaveText("Hello");
    }
    await word.hover();
    await expect.poll(() => video.evaluate((v) => v.paused)).toBe(true);
    await expect(get(".es-title.es-addable")).toBeVisible({ timeout: 30000 });
    console.log("Word", await get(".es-title.es-addable").innerText());
    await page.screenshot({ path: ".lab/dictionary.png", animations: "disabled" });
    await get(".es-title.es-addable").click();
    await word.click();
    await expect(get(".es-line-text")).toContainText(/amigo/i, { timeout: 20000 });
    console.log("Sentence", await get(".es-line-text").innerText());
    await move();
    await expect.poll(() => video.evaluate((v) => v.paused)).toBe(false);
    await video.evaluate((v) => v.pause());
    await page.keyboard.press("Alt+ArrowRight");
    await expect(word).toHaveText("We");
    await page.keyboard.press("ArrowLeft");
    await expect(word).toHaveText("Hello");
    await page.keyboard.press("h");
    await expect(get(".es-secondary-notice")).toContainText("+0.25s");
    await page.keyboard.press("g");
    await expect(get(".es-secondary-notice")).toContainText("0s");
    await panel("Words");
    await expect(row("Saved words")).toContainText("1 learning");
    await tab("General");
    await row("Enabled").locator("label").click();
    await expect(get(".es-sub").first()).toBeHidden();
    await expect(get("body")).not.toHaveClass(/es-replacing/);
    await session("EasySubs off");
    await row("Enabled").locator("label").click();
    await expect(word).toBeVisible();
    if (process.argv.includes("--bergamot")) {
      await close();
      await video.evaluate((v) => {
        v.currentTime = 7;
      });
      await expect(word).toHaveText("We");
      await page.context().setOffline(true);
      await word.click();
      await expect(get(".es-line-text")).toContainText(/escola/i, { timeout: 20000 });
      console.log("Bergamot offline", await get(".es-line-text").innerText());
      await page.context().setOffline(false);
      await move();
      await panel("General");
    }
    await row("Auto pause").locator("label").click();
    await close();
    await video.evaluate(async (v) => {
      v.currentTime = 5.45;
      await v.play();
    });
    await expect.poll(() => video.evaluate((v) => v.paused && v.currentTime > 5.7 && v.currentTime < 6)).toBe(true);
    await panel("General");
    await row("Auto pause").locator("label").click();
    await tab("Subtitles");
    await row("Subtitles size").locator("button").last().click();
    await expect(row("Subtitles size")).toContainText("105%");
    await choose("Subtitle track", /^Disabled$/);
    await expect(get(".es-sub-item")).toHaveCount(0);
    await choose("Subtitle track", /Portugu/);
    await expect(word).toHaveText("Olá");
    await choose("Subtitle track", /English/);
    await expect(word).toHaveText("Hello");
    await tab("Second line");
    await choose("Second line", /Same as translation/);
    const second = get(".es-sub--secondary").first();
    await expect(second).toContainText("Olá");
    await page.screenshot({ path: ".lab/second-line.png" });
    assert.equal(tracks.size, 2);
    await choose("Position", /Top of the player/);
    await expect(get("#es-top .es-sub--secondary")).toContainText("Olá");
    await choose("Position", /Below the subtitles/);
    await close();
    await page.keyboard.press("v");
    await expect(second).toBeHidden();
    await page.keyboard.press("v");
    await expect(second).toBeVisible();
    await page.keyboard.press("Shift+t");
    await get(".es-transcript__input").fill("sky");
    await expect(get(".es-transcript__line")).toHaveCount(5);
    await get(".es-transcript").evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    await page.screenshot({ path: ".lab/transcript.png" });
    await get(".es-transcript__line").first().click();
    await expect(word).toHaveText("Look");
    await expect.poll(() => video.evaluate((v) => v.currentTime)).toBeCloseTo(12, 0);
    await get(".es-transcript__close").click();
    await get(".es-progress-bar-container").click({ position: { x: 1008, y: 7 } });
    await expect(word).toHaveText("Today");
    await session("After track switches, second line, transcript and seeking");
    await panel("Second line");
    await choose("Second line", /^Off$/);
    await close();
    await drop("sample.srt", "1\n00:00:00,000 --> 00:01:50,000\nSample from SRT.\n\n");
    await expect(word).toHaveText("Sample");
    await drop("sample.vtt", "WEBVTT\n\n00:00:00.000 --> 00:01:50.000\nImported from WebVTT.\n\n");
    await expect(word).toHaveText("Imported");
    await session("After SRT and WebVTT");
    assert.ok(streams.every((s) => s.endsWith("/stream.mp4")) && streams.length);
    await exit();
    console.log("Exited cleanly");
    await open("Embedded");
    await panel("Subtitles");
    await choose("Subtitle track", /English/);
    await expect(word).toBeVisible();
    await expect(word).not.toHaveText("Imported");
    await expect(get(".es-settings")).toHaveCount(1);
    await tab("Words");
    await expect(row("Saved words")).toContainText("1 learning");
    if (process.argv.includes("--bergamot")) {
      await video.evaluate((v) => {
        v.pause();
        v.currentTime = 7;
      });
      await expect(word).toHaveText("We");
      await tab("Second line");
      await choose("Translator", /Bergamot/);
      await choose("Second line", /Same as translation/);
      await expect(second).toContainText(/escola/i, { timeout: 20000 });
      console.log("Auto-translated MKV second line", await second.innerText());
      await choose("Second line", /^Off$/);
    }
    await session("MKV with plugin");
    console.log("Embedded MKV", await word.innerText(), "and persisted vocabulary");
    await close();
    await exit();
    await page.reload();
    await get(".card[data-id], .mainDetailButtons").first().waitFor();
    await open("Lesson");
    await expect(word).toHaveText("Imported");
    await panel("Subtitles");
    await expect(row("Subtitles size")).toContainText("105%");
    await tab("Words");
    await expect(row("Saved words")).toContainText("1 learning");
    await row("Saved words").locator("button").click();
    const download = page.waitForEvent("download");
    await text("Export CSV").click();
    assert.match(fs.readFileSync(await (await download).path(), "utf8"), /hello/i);
    console.log("Reloaded preferences and exported saved word to CSV");
    await close();
    await exit();
    assert.deepEqual(errors, []);
    console.log("PASS");
  }
} catch (e) {
  console.log((await get("body").innerText()).slice(-750));
  await page.screenshot({ path: ".lab/failure.jpg" });
  throw e;
} finally {
  await browser.close();
}
