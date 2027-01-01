import { allSettled, fork } from "effector";
import { expect, it } from "vitest";
import "@src/models/init";
import {
  $hoverControls,
  hoverControlsChanged,
  $stroke,
  $secondaryStroke,
  $blurWhilePlaying,
  strokeChanged,
  secondaryStrokeChanged,
  blurWhilePlayingChanged,
} from ".";

it("bounds the two independent stroke settings and supports switching them off", async () => {
  const scope = fork();
  expect($stroke.defaultState).toBe(1.5);
  expect($secondaryStroke.defaultState).toBe(1);
  await allSettled(strokeChanged, { scope, params: -0.5 });
  expect(scope.getState($stroke)).toBe(0);
  await allSettled(secondaryStrokeChanged, { scope, params: 5.5 });
  expect(scope.getState($secondaryStroke)).toBe(5);
  expect(scope.getState($stroke)).toBe(0);
});

it("defaults to full hiding and allows the original blur", async () => {
  const scope = fork();
  expect($blurWhilePlaying.defaultState).toBe(false);
  await allSettled(blurWhilePlayingChanged, { scope, params: true });
  expect(scope.getState($blurWhilePlaying)).toBe(true);
});

it("defaults to hover-only controls and allows restoring Jellyfin controls", async () => {
  const scope = fork();
  expect($hoverControls.defaultState).toBe(true);
  await allSettled(hoverControlsChanged, { scope, params: false });
  expect(scope.getState($hoverControls)).toBe(false);
});
