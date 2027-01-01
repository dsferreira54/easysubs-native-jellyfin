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
  const start = async () => {
    await open("Lesson");
    await cueStart();
    await expect(word).toHaveText("Hello");
  };
  await start();
  await session("Custom");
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
