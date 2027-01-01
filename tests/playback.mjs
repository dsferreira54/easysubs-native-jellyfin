import { expect } from "../client/node_modules/@playwright/test/index.mjs";
import assert from "node:assert/strict";

// Measure against the decoded video's clock, independently of EasySubs and PlaybackManager.
async function measure(video, boundary, count) {
  const timings = await video.evaluate(
    async (v, { boundary, count }) => {
      v.pause();
      v.currentTime = boundary - 0.6;
      await new Promise((resolve) => v.addEventListener("seeked", resolve, { once: true }));
      const words = ["Hello", "We", "Look", "Today"];
      const nextFrame = () => new Promise((done) => requestAnimationFrame(done));
      const first = () => document.querySelector("#es .es-sub-item")?.textContent?.trim();
      const results = [];
      let previous = performance.now();
      while (first() !== words[(boundary / 6 - 1) % words.length]) {
        if (performance.now() - previous > 2500) throw new Error("Wrong cue after seek: " + first());
        await nextFrame();
      }
      if (v.playbackRate !== 1) throw new Error("Expected normal playback speed");
      await v.play();
      for (let i = 0; i < count; ++i) {
        const at = boundary + i * 6;
        const expected = words[(at / 6) % words.length];
        while (first() !== expected) {
          if (performance.now() - previous > 10000 || v.currentTime > at + 1)
            throw new Error("Missing cue at " + at + ", saw " + first());
          await nextFrame();
        }
        results.push([at, Math.round((v.currentTime - at) * 1000)]);
        previous = performance.now();
      }
      v.pause();
      return results;
    },
    { boundary, count },
  );
  console.log("Cue boundary (s), displayed minus expected (ms)", JSON.stringify(timings));
  for (const [at, delta] of timings) assert.ok(Math.abs(delta) <= 250, "Sync at " + at + "s: " + delta + "ms");
}

export async function checkPlayback({
  page,
  get,
  open,
  exit,
  session,
  video,
  panel,
  choose,
  close,
  move,
  row,
  drop,
  streams,
}) {
  await open("Lesson");
  const first = get("#es .es-sub-item").first();
  await expect(first).toBeVisible();
  await session("Before timing");
  if (!process.argv.includes("--menus-only")) {
    await measure(video, 6, 10);
    await measure(video, 96, 1);
    await measure(video, 24, 1);
    await session("After 10 transitions, pause and two seeks");
    if (process.argv.includes("--timing-only")) return exit();
  }
  await video.evaluate((v) => {
    v.pause();
    v.currentTime = 1;
  });
  await expect(first).toHaveText("Hello");
  const chooseJellyfin = async (pattern) => {
    await move();
    await get(".btnSubtitles:visible").first().click();
    const items = get(".actionSheetMenuItem");
    await items.filter({ hasText: pattern }).first().click();
    await expect(items).toHaveCount(0);
  };
  const enabled = async () => {
    await panel("General");
    await row("Enabled").locator("label").click();
    await close();
  };
  const cleanup = async () => {
    await exit();
    await expect(get(".es-drop, .es-portal, .es-toast, .es-transcript, .es-sub")).toHaveCount(0);
    assert.deepEqual(await get("body").evaluate((el) => [...el.classList].filter((c) => c.startsWith("es-"))), []);
  };
  const nativeText = () =>
    video.evaluate((v) => {
      const wrapper = document.querySelector(".videoSubtitles");
      if (wrapper && getComputedStyle(wrapper).opacity !== "0") return wrapper.textContent.trim();
      return Array.from(v.textTracks)
        .filter((t) => t.mode === "showing")
        .flatMap((t) => Array.from(t.activeCues ?? []).map((c) => c.text))
        .join("");
    });
  await chooseJellyfin(/Portugu/);
  await expect(first).toHaveText("Olá");
  await enabled();
  await expect(first).toBeHidden();
  await expect.poll(nativeText).toContain("Olá");
  await enabled();
  await expect(first).toHaveText("Olá");
  await chooseJellyfin(/English/);
  await expect(first).toHaveText("Hello");
  await chooseJellyfin(/Desligado|^Off$/);
  await expect(first).toHaveCount(0);
  await chooseJellyfin(/English/);
  await expect(first).toHaveText("Hello");
  console.log("Jellyfin CC: English/Portuguese/off and original text restored");
  await move();
  await get(".btnFullscreen:visible").first().click();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await panel("Second line");
  await choose("Second line", /Same as translation/);
  await expect(get(".es-sub--secondary")).toContainText("Olá");
  await close();
  await move();
  await get(".btnFullscreen:visible").first().click();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);
  await page.keyboard.press("Shift+t");
  await get(".es-transcript__input").fill("sky");
  await expect(get(".es-transcript__line")).toHaveCount(5);
  await get(".es-transcript__close").click();
  await panel("Second line");
  await choose("Second line", /^Off$/);
  await close();
  await session("Web full screen and Jellyfin CC");
  await cleanup();

  await open("Styled");
  await video.evaluate((v) => {
    v.pause();
    v.currentTime = 1;
  });
  await expect(first).toHaveText("Styled");
  const layers = get(".videoPlayerContainer .libassjs-canvas-parent");
  console.log(
    "Styled renderers",
    await get(".videoPlayerContainer canvas, .videoSubtitles, .libassjs-canvas-parent").evaluateAll((nodes) =>
      nodes.map((n) => [n.className, getComputedStyle(n).opacity]),
    ),
  );
  await expect(layers).toHaveCount(1);
  {
    await expect(layers.first()).toHaveCSS("opacity", "0");
    await enabled();
    await expect(layers.first()).toHaveCSS("opacity", "1");
    await enabled();
  }
  await session("External ASS");
  await cleanup();

  await open("Bare");
  await video.evaluate((v) => {
    v.pause();
    v.currentTime = 1;
  });
  await expect(first).toHaveCount(0);
  const file = (line) =>
    "[Script Info]\nScriptType: v4.00+\n[Events]\nFormat: Layer, Start, End, Style, Text\nDialogue: 0,0:00:00.00,0:00:39.00,Default," +
    line +
    "\n";
  await drop("practice.ass", file("Imported first line."));
  await expect(first).toHaveText("Imported");
  await drop("second.ssa", file("Outra legenda."), true);
  await expect(get(".es-sub--secondary")).toHaveText("Outra legenda.");
  await page.keyboard.press("Shift+t");
  await expect(get(".es-transcript__input")).toHaveValue("");
  await get(".es-transcript__close").click();
  await session("No source captions, ASS + Shift-drop SSA");
  await cleanup();
  await open("Lesson");
  await video.evaluate((v) => {
    v.pause();
    v.currentTime = 1;
  });
  await expect(first).toHaveText("Hello");
  // The original keeps the second-line preference, but the file is specific to Bare.
  await expect(get(".es-sub--secondary")).toHaveText("Olá meu amigo.");
  await cleanup();
  await open("Bare");
  await video.evaluate((v) => {
    v.pause();
    v.currentTime = 1;
  });
  await expect(first).toHaveText("Imported");
  await expect(get(".es-sub--secondary")).toHaveText("Outra legenda.");
  await cleanup();
  console.log("Local files restored for their item. Player elements and classes removed on exit.");
  assert.ok(streams.length > 0 && streams.every((s) => s.endsWith("/stream.mp4")));
}
