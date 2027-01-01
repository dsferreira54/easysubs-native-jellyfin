// Connect only to the isolated Qt WebEngine profile, already logged in to tests/lab.sh.
import { chromium, expect } from "../client/node_modules/@playwright/test/index.mjs";
import assert from "node:assert/strict";
import { checkMedia } from "./media.mjs";

const browser = await chromium.connectOverCDP("http://127.0.0.1:19282", { noDefaults: true });
try {
  const page = browser
    .contexts()[0]
    .pages()
    .find((p) => new URL(p.url()).origin === "http://127.0.0.1:18096");
  assert(page, "Open the lab in Jellyfin Desktop with a disposable profile first");
  assert(
    await page.evaluate(
      () =>
        navigator.userAgent.includes("JellyfinDesktop/") &&
        !!window.api?.player?.getPosition &&
        window.ApiClient?.getCurrentUserId(),
    ),
  );
  await checkDesktop(page);
} finally {
  await browser.close();
}

async function checkDesktop(p) {
  p.setDefaultTimeout(12000);
  const errors = [];
  const negotiations = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (req) => {
    const path = new URL(req.url()).pathname;
    if (/\/(PlaybackInfo|Sessions\/Playing)\/?$/i.test(path)) negotiations.push(path.split("/").pop());
  });
  const baseline = process.argv.includes("--baseline");
  const get = (s) => p.locator(s);
  const wait = (ms) => p.waitForTimeout(ms);
  const open = async (name) => {
    await p.evaluate(async (name) => {
      const api = window.ApiClient;
      const items = await api.getItems(api.getCurrentUserId(), { Recursive: true, IncludeItemTypes: "Video" });
      const item = items.Items.find((i) => i.Name === name);
      location.hash = "/details?id=" + item.Id + "&serverId=" + api.serverId();
    }, name);
    await p.getByText(name, { exact: true }).first().waitFor();
    await get(".btnPlay:visible,button[title=Play]:visible").first().click();
    await get(".btnSubtitles:visible").first().waitFor();
    await wait(800);
  };
  const state = () =>
    p.evaluate(async () => {
      const api = window.ApiClient;
      const s = (await api.getJSON(api.getUrl("Sessions"))).find(
        (s) => s.DeviceId === api.deviceId() && s.NowPlayingItem,
      );
      return [
        s?.Client,
        s?.NowPlayingItem.Name,
        s?.PlayState.PlayMethod,
        s?.PlayState.SubtitleStreamIndex,
        document.querySelectorAll("video").length,
        await new Promise((r) => window.api.player.getPosition(r)),
      ];
    });
  const leave = async () => {
    await p.goBack();
    await get(".btnPlay:visible").first().waitFor();
    await wait(600);
  };
  const pause = async () => {
    await p.evaluate(() => {
      window.api.player.pause();
    });
    await wait(200);
  };
  const seek = async (t) => {
    await p.evaluate((t) => {
      window.api.player.seekTo(t);
    }, t);
    await wait(500);
  };
  const play = async () => {
    await p.evaluate(() => {
      window.api.player.play();
    });
    await wait(100);
  };
  const move = async () => {
    // A small single motion can be filtered by the OSD after the controls fade out.
    await p.mouse.move(500, 180, { steps: 6 });
    await wait(180);
    await p.mouse.move(125, 115, { steps: 4 });
    await wait(200);
  };
  const row = (name) => get(".es-settings-content__element").filter({ has: p.getByText(name, { exact: true }) });
  const tab = (name) => get(".es-settings-content__menu__item").filter({ hasText: name }).click();
  const panel = async (name) => {
    await move();
    await get(".es-settings-icon").click();
    await tab(name);
  };
  const close = () => get(".es-settings-content__close").click();
  const choose = async (name, re) => {
    const ctl = row(name).locator(".es-select__control");
    if (re.test(await ctl.innerText())) return;
    await ctl.click();
    await get(".es-select__option").filter({ hasText: re }).first().click();
  };
  const first = get("#es .es-sub-item").first();
  async function measure(boundary, count) {
    const results = await p.evaluate(
      async ({ boundary, count }) => {
        const mpv = window.api.player;
        const now = () => new Promise((r) => mpv.getPosition(r));
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const next = () => new Promise((r) => requestAnimationFrame(r));
        const word = () => document.querySelector("#es .es-sub-item")?.textContent.trim();
        const words = ["Hello", "We", "Look", "Today"];
        mpv.pause();
        await sleep(200);
        mpv.seekTo(boundary - 1250);
        let start = performance.now();
        while (word() !== words[(boundary / 6000 - 1) % 4] || Math.abs((await now()) - (boundary - 1250)) > 400) {
          if (performance.now() - start > 4000) throw Error("seek " + word() + " at " + (await now()));
          await next();
        }
        const out = [];
        mpv.play();
        for (let i = 0; i < count; i++) {
          let at = boundary + i * 6000;
          start = performance.now();
          while (word() !== words[(at / 6000) % 4]) {
            if (performance.now() - start > 9000) throw Error("cue " + at + " " + word() + " at " + (await now()));
            await next();
          }
          out.push([at, (await now()) - at]);
        }
        mpv.pause();
        return out;
      },
      { boundary, count },
    );
    console.log("mpv boundary (ms), error (ms)", JSON.stringify(results));
    for (const [at, d] of results) assert.ok(Math.abs(d) <= 250, "Sync at " + at + " ms");
  }
  const cueStart = async () => {
    await pause();
    await seek(1000);
  };
  const session = async (label) => {
    const [client, item, method, index, video, position] = await state();
    console.log(label, client, item, method, "track", index, "video elements", video, "mpv ms", position);
    assert.equal(client, "Jellyfin Desktop");
    assert.equal(method, "DirectPlay");
    assert.equal(video, 0);
    assert.ok(Number.isFinite(position));
  };
  const exit = async () => {
    await leave();
    await expect(
      get("#es, #es-top, .es-settings, .es-transcript, .es-drop, .es-portal, .es-toast, .es-sub"),
    ).toHaveCount(0);
    assert.deepEqual(await get("body").evaluate((el) => [...el.classList].filter((c) => c.startsWith("es-"))), []);
    await p.keyboard.press("Shift+t");
    await expect(get(".es-transcript")).toHaveCount(0);
  };
  const toggle = async () => {
    await panel("General");
    await row("Enabled").locator("label").click();
    await close();
  };
  const changeTrack = async (pattern) => {
    await move();
    await get(".btnSubtitles:visible").first().click();
    const items = get(".actionSheetMenuItem");
    await items.filter({ hasText: pattern }).first().click();
    await expect(items).toHaveCount(0);
  };
  const fullscreen = async () => {
    await move();
    const width = await p.evaluate(() => innerWidth);
    await get(".btnFullscreen:visible").first().click();
    await expect.poll(() => p.evaluate(() => innerWidth)).not.toBe(width);
  };
  const file = async (name, data, word) => {
    await panel("Subtitles");
    const [chooser] = await Promise.all([p.waitForEvent("filechooser"), choose("Subtitles from", /Open a file/)]);
    await chooser.setFiles({ name, mimeType: "text/plain", buffer: Buffer.from(data) });
    await expect(first).toHaveText(word);
    await get(".es-settings-content").getByText("Remove", { exact: true }).click();
    await expect(first).toHaveText("Hello");
    await close();
  };
  if (baseline) {
    assert.equal(await p.evaluate(() => typeof window.EasySubsNative), "undefined");
    for (const name of ["Lesson", "Embedded"]) {
      await open(name);
      await session("Without plugin");
      await exit();
    }
  } else if (process.argv.includes("--custom")) {
    const { checkCustom } = await import("./custom.mjs");
    await checkCustom({ page: p, pause, play, cueStart, get, open, exit, session, panel, tab, choose, close, move, row });
    assert.deepEqual(errors, []);
    console.log("PASS custom");
  } else if (process.argv.includes("--progress")) {
    await open("Lesson");
    await cueStart();
    await session("Progress bar");
    const segment = get(".es-progress-bar-element").first();
    await expect(segment).toBeVisible();
    await play();
    // Lesson starts with a six-second cue. Track its actual position in the DOM.
    const stats = await segment.evaluate(async (el) => {
      const start = performance.now();
      const x = () => el.getBoundingClientRect().left;
      let previous = x();
      let frames = 0;
      let moves = 0;
      let backwards = 0;
      while (performance.now() - start < 4000) {
        await new Promise(requestAnimationFrame);
        const current = x();
        frames++;
        if (current < previous) moves++;
        if (current > previous) backwards++;
        previous = current;
      }
      return { frames, moves, backwards };
    });
    console.log("Progress over four seconds", stats);
    await pause();
    const left = () => segment.evaluate((el) => el.getBoundingClientRect().left);
    const paused = await left();
    await wait(350);
    assert.equal(await left(), paused);
    await seek(2000);
    const bar = get(".es-progress-bar-container");
    const width = await bar.evaluate((el) => el.clientWidth);
    assert.ok(Math.abs((0.5 - (await left()) / width) * 30000 - 2000) < 200, "Seek while paused");
    await bar.click({ position: { x: width * 0.6, y: 6 } });
    await expect.poll(async () => Math.abs((await state())[5] - 5000)).toBeLessThan(200);
    await exit();
    assert.ok(stats.moves >= stats.frames * 0.9, "Expected motion on at least 90% of animation frames");
    assert.equal(stats.backwards, 0);
  } else if (process.argv.includes("--media")) {
    const prepareMedia = async () => {
      await cueStart();
      await panel("General");
      await choose("Translate to", /Portuguese/);
      await choose("Translation service", /Bergamot/);
      await tab("Second line");
      await choose("Translator", /Bergamot/);
      await close();
    };
    await checkMedia({ page: p, get, open, exit, session, cueStart: prepareMedia, panel, choose, close, move, row });
  } else {
    await open("Lesson");
    await expect(first).toBeVisible();
    await session("Start");
    await expect(get("#es")).toHaveCount(1);
    await expect(get(".es-settings-icon")).toHaveCount(1);
    assert.ok(negotiations.length, "No playback requests detected");
    console.log("Initial playback requests", negotiations);
    negotiations.length = 0;
    if (!process.argv.includes("--menus-only")) {
      await move();
      await measure(6000, 10);
      await measure(96000, 1);
      await measure(24000, 1);
      await session("After timing");
    }
    await cueStart();
    await panel("General");
    await choose("Translate to", /Portuguese/);
    await choose("Translation service", /Bergamot/);
    await tab("Second line");
    await choose("Translator", /Bergamot/);
    await choose("Second line", /Same as translation/);
    await close();
    await expect(get(".es-sub--secondary")).toContainText("Olá", { timeout: 60000 });
    await p.keyboard.press("v");
    await expect(get(".es-sub--secondary")).toBeHidden();
    await p.keyboard.press("v");
    await expect(get(".es-sub--secondary")).toBeVisible();
    await seek(200);
    await p.keyboard.press("Shift+ArrowRight");
    await expect(first).toHaveText("We");
    await p.keyboard.press("Shift+ArrowLeft");
    await expect(first).toHaveText("Hello");
    await cueStart();
    await play();
    await first.hover();
    await expect(get(".es-title").first()).toBeVisible({ timeout: 30000 });
    const at = (await state())[5];
    await wait(500);
    assert.equal((await state())[5], at);
    await move();
    await expect.poll(async () => (await state())[5]).toBeGreaterThan(at);
    await cueStart();
    await changeTrack(/Portugu/);
    await expect(first).toHaveText("Olá");
    await toggle();
    await expect(first).toBeHidden();
    await toggle();
    await expect(first).toHaveText("Olá");
    await changeTrack(/English/);
    await expect(first).toHaveText("Hello");
    await changeTrack(/Desligado|^Off$/);
    await expect(first).toHaveCount(0);
    await changeTrack(/English/);
    await expect(first).toHaveText("Hello");
    await file("sample.en.srt", "1\n00:00:00,000 --> 00:01:50,000\nSample from SRT.\n\n", "Sample");
    await session("After CC, hover, seek and SRT");
    assert.deepEqual(negotiations, []);
    await exit();
    await open("Embedded");
    await cueStart();
    negotiations.length = 0;
    await panel("Subtitles");
    await choose("Subtitle track", /English/);
    await close();
    await expect(first).toHaveText("Hello");
    await fullscreen();
    await expect(get(".es-sub--secondary")).toContainText("Olá");
    await p.keyboard.press("Shift+t");
    await get(".es-transcript__input").fill("sky");
    await expect(get(".es-transcript__line")).toHaveCount(5);
    await get(".es-transcript__close").click();
    await file("sample.en.vtt", "WEBVTT\n\n00:00:00.000 --> 00:01:50.000\nImported from WebVTT.\n\n", "Imported");
    await fullscreen();
    await session("After full screen, transcript and VTT");
    assert.deepEqual(negotiations, []);
    await exit();
  }
  assert.deepEqual(errors, []);
  console.log("PASS desktop");
}
