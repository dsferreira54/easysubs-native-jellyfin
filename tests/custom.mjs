import { expect } from "../client/node_modules/@playwright/test/index.mjs";

// Both clients use the same synthetic Lesson fixture and native subtitle tracks.
export async function checkCustom({
  page,
  pause,
  play,
  cueStart,
  get,
  open,
  exit,
  session,
  panel,
  tab,
  choose,
  close,
  move,
  row,
}) {
  const word = get("#es .es-sub-item").first();
  const second = get(".es-sub--secondary").first();
  const header = get(".osdHeader:visible").first();
  const bottom = get(".videoOsdBottom").first();
  const stroke = row("Text stroke");
  const blur = row("Blur while playing");
  if (process.argv.includes("--multiline")) {
    await open("Dialogue");
    await cueStart();
    await expect(word).toHaveText("Hello");
    const main = get("#es .es-sub:not(.es-sub--secondary)").first();
    const seek = async (ms) => {
      await page.evaluate((ms) => {
        if (window.api?.player) window.api.player.seekTo(ms);
        else document.querySelector("video.htmlvideoplayer").currentTime = ms / 1000;
      }, ms);
    };
    const lines = (el) => el.evaluate((node) => node.innerText.trim().split("\n"));
    await expect.poll(() => lines(main)).toEqual(["Hello my friend.", "We walk to school."]);
    await panel("Second line");
    const selectPortuguese = async (source) => {
      await row("Second line").locator(".es-select__control").click();
      await get(".es-select__option")
        .filter({ hasText: /Portugu/ })
        .filter({ hasText: source })
        .first()
        .click();
    };
    await selectPortuguese(/Track/);
    await choose("Position", /Top of the player/);
    await choose("Show", /Always/);
    await close();
    await expect.poll(() => lines(second)).toEqual(["Olá, meu amigo.", "Vamos para a escola."]);
    await seek(7000);
    await expect.poll(() => lines(main)).toEqual(["One.", "Two.", "Three."]);
    await expect.poll(() => lines(second)).toEqual(["Um.", "Dois.", "Três."]);
    await seek(13000);
    await expect.poll(() => lines(main)).toEqual(["Just one line."]);
    console.log("SRT tracks preserved one, two and three lines");
    await cueStart();
    await panel("Second line");
    await choose("Translator", /Bergamot/);
    await selectPortuguese(/Bergamot/);
    await close();
    await expect(second).toContainText("Olá", { timeout: 60000 });
    await expect.poll(() => lines(second)).toHaveLength(2);
    await seek(7000);
    await expect.poll(() => lines(second)).toHaveLength(3);
    await session("Multiline translation");
    await panel("Second line");
    await selectPortuguese(/Track/);
    await close();
    await exit();
    return;
  }
  const start = async () => {
    await open("Lesson");
    await cueStart();
    await expect(word).toHaveText("Hello");
  };
  await start();
  await session("Custom");
  if (process.argv.includes("--controls")) {
    const button = get(".btnPause").first();
    const toggle = row("Show controls on hover only").locator("label");
    const size = () => page.evaluate(() => [innerWidth, innerHeight]);
    const away = async () => {
      const [width, height] = await size();
      await page.mouse.move(width / 2, height / 2, { steps: 6 });
    };
    const hidden = async () => {
      await expect(bottom).toHaveCSS("opacity", "0");
      await expect(header).toHaveCSS("opacity", "0");
    };
    const checkPause = async (mode) => {
      await away();
      await play();
      await expect(button.locator(".play_arrow")).toHaveCount(0);
      await hidden();
      await page.keyboard.press("Space");
      await expect(button.locator(".play_arrow")).toHaveCount(1);
      await page.waitForTimeout(450);
      await hidden();
      await button.hover();
      await expect(bottom).toHaveCSS("opacity", "1");
      await expect(header).toHaveCSS("opacity", "0");
      await away();
      await hidden();
      await header.locator(".videoOsd-appBar button").first().hover();
      await expect(header).toHaveCSS("opacity", "1");
      await expect(bottom).toHaveCSS("opacity", "0");
      await away();
      await play();
      const [w, h] = await size();
      await page.mouse.click(w / 2, h / 2);
      await expect(button.locator(".play_arrow")).toHaveCount(1);
      await hidden();
      console.log(mode, w, h, "Space, click and hover passed");
    };
    const fullscreen = async () => {
      await move();
      const isFullscreen = () =>
        page.evaluate(() =>
          window.api?.window?.isFullScreen
            ? new Promise((resolve) => window.api.window.isFullScreen(resolve))
            : Boolean(document.fullscreenElement),
        );
      const before = await isFullscreen();
      await get(".btnFullscreen:visible").first().click();
      await expect.poll(isFullscreen).toBe(!before);
      await page.waitForTimeout(450);
    };
    await checkPause("Window");
    await fullscreen();
    await checkPause("Fullscreen");
    await fullscreen();
    await checkPause("Restored");
    await panel("General");
    await toggle.click();
    await close();
    await move();
    await expect(bottom).toHaveCSS("opacity", "1");
    await expect(header).toHaveCSS("opacity", "1");
    await exit();
    await page.reload();
    await get(".card[data-id],.btnPlay").first().waitFor();
    await start();
    await move();
    await expect(bottom).toHaveCSS("opacity", "1");
    await panel("General");
    await expect(toggle.locator("input")).not.toBeChecked();
    await toggle.click();
    await close();
    await away();
    await hidden();
    await session("Controls restored");
    await exit();
    return;
  }

  await move();
  await expect(bottom).toHaveCSS("opacity", "0");
  await expect(header).toHaveCSS("opacity", "0");
  await get(".es-settings-icon").hover();
  await expect(bottom).toHaveCSS("opacity", "1");
  await expect(header).toHaveCSS("opacity", "0");
  await header.locator(".videoOsd-appBar button").first().hover();
  await expect(header).toHaveCSS("opacity", "1");
  await expect(bottom).toHaveCSS("opacity", "0");
  console.log("Independent OSD hover");
  await panel("General");
  await row("Enabled").locator("label").click();
  await close();
  await move();
  await expect(bottom).toHaveCSS("opacity", "1");
  await panel("General");
  await row("Enabled").locator("label").click();
  await tab("Subtitles");
  const change = async (value) => {
    const inc = stroke.locator("[aria-label='Increase text stroke']");
    const dec = stroke.locator("[aria-label='Decrease text stroke']");
    const read = async () => parseFloat(await stroke.locator(".es-stepper__value").innerText()) || 0;
    for (let i = 0; i < 11 && (await read()) !== value; i++) await ((await read()) < value ? inc : dec).click();
    expect(await read()).toBe(value);
  };
  await change(0);
  await expect(word).toHaveCSS("-webkit-text-stroke-width", "0px");
  await change(2);
  await expect(word).toHaveCSS("-webkit-text-stroke-width", "2px");
  await tab("Second line");
  await choose("Second line", /Portuguese|Português/);
  await choose("Position", /Top of the player/);
  await choose("Show", /When paused/);
  await change(1.5);
  await expect(second).toContainText("Olá");
  await expect(second).toHaveCSS("-webkit-text-stroke-width", "1.5px");
  await expect(word).toHaveCSS("-webkit-text-stroke-width", "2px");
  if (await blur.locator("input").isChecked()) await blur.locator("label").click();
  await close();
  console.log("Independent strokes");
  const drag = async (selector) => {
    const box = get(selector);
    const rect = await box.boundingBox();
    const center = await page.evaluate(() => innerWidth / 2);
    const dx = rect.x + rect.width / 2 - center;
    const x = rect.x + 4;
    const y = rect.y + rect.height / 2;
    const target = async (distance, expected) => {
      await page.mouse.move(x - dx + distance, y + 8, { steps: 5 });
      await expect
        .poll(async () => {
          const r = await box.boundingBox();
          return Math.round(r.x + r.width / 2 - center);
        })
        .toBe(expected);
    };
    await page.mouse.move(x, y);
    await page.mouse.down();
    await target(60, 60);
    await target(8, 0);
    await target(-17, 0);
    await target(-45, -45);
    await target(-7, 0);
    await page.mouse.up();
    await expect(get(".es-line-text")).toHaveCount(0);
    await move();
    await expect.poll(async () => (await box.boundingBox()).y).toBeCloseTo(rect.y + 8, 0);
    await page.mouse.move(x - dx, y + 8);
    await page.mouse.down();
    await page.mouse.move(x - dx, y, { steps: 3 });
    await page.mouse.up();
    await expect(get(".es-line-text")).toHaveCount(0);
    await move();
  };
  await drag("#es-subs");
  await drag("#es-top-subs");
  console.log("Snapped and released both subtitle blocks");
  await play();
  await expect(second).toHaveCount(0);
  await expect.poll(async () => get("#es-top-subs").evaluate((el) => el.offsetHeight)).toBe(0);
  await pause();
  await expect(second).toHaveCSS("filter", "none");
  await panel("Second line");
  await blur.locator("label").click();
  await close();
  await move();
  await play();
  await expect(second).toHaveCSS("filter", /blur/);
  await pause();
  await expect(second).toHaveCSS("filter", "none");
  await panel("Second line");
  await choose("Show", /Always/);
  await expect(second).toHaveCSS("filter", "none");
  await expect(blur).toHaveCount(0);
  await choose("Show", /On hover/);
  await expect(second).toHaveCSS("filter", /blur/);
  await choose("Show", /When paused/);
  await blur.locator("label").click();
  await close();
  await session("After custom controls");
  await exit();
  await page.reload();
  await get(".card[data-id],.btnPlay").first().waitFor();
  await start();
  await expect(word).toHaveCSS("-webkit-text-stroke-width", "2px");
  await expect(second).toHaveCSS("-webkit-text-stroke-width", "1.5px");
  await play();
  await expect(second).toHaveCount(0);
  await exit();
}
