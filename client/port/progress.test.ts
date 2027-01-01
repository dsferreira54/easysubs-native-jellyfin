import { expect, it } from "vitest";
import { NativeProgressClock, progressTime } from "./progress";

it("moves on every frame between uneven Desktop samples without jumping on delivery", () => {
  const clock = new NativeProgressClock();
  let position = 1000;
  let last = clock.read(position, 1, 0);
  for (let t = 16; t <= 4000; t += 16) {
    if (t % 272 === 0 || t % 272 === 112) position = 1000 + t + (t % 272 === 0 ? -8 : 8);
    const next = clock.read(position, 1, t);
    expect(next - last).toBeGreaterThan(12);
    expect(next - last).toBeLessThan(20);
    expect(Math.abs(next - 1000 - t)).toBeLessThan(25);
    last = next;
  }
});

it("stops during a stall and snaps to pauses and seeks", () => {
  const clock = new NativeProgressClock();
  clock.read(1000, 1, 0);
  clock.read(1120, 1, 140);
  expect(clock.read(1120, 1, 400)).toBe(clock.read(1120, 1, 900));
  expect(clock.read(1240, 1, 910)).toBe(1240);
  expect(clock.read(1240, 0, 960)).toBe(1240);
  expect(clock.read(1240, 0, 1500)).toBe(1240);
  expect(clock.read(300, 0, 1600)).toBe(300);
  expect(clock.read(300, 1, 1800)).toBe(300);
  expect(clock.read(6300, 1, 1900)).toBe(6300);
  expect(clock.read(1000, 1, 1916)).toBe(1000);
});

it("tracks rate changes and allows slower reports at half speed", () => {
  const clock = new NativeProgressClock();
  clock.read(0, 0.5, 0);
  expect(clock.read(0, 0.5, 280)).toBe(140);
  expect(clock.read(140, 2, 280)).toBe(140);
  expect(clock.read(140, 2, 320)).toBe(220);
});

it("reads Web video time directly", () => {
  const video = document.createElement("video");
  video.currentTime = 3.4567;
  expect(progressTime(video)).toBe(3457);
  video.currentTime = 1;
  expect(progressTime(video)).toBe(1000);
});
