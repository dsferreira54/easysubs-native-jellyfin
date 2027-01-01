// Reproduce the two lists read by Jellyfin Web before it deduplicates plugin IDs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../client/public/bootstrap.js", import.meta.url), "utf8");
const name = "EasySubsNative";
for (const [label, config, native] of [
  ["Web", [name], null],
  ["Desktop with cached config", [], ["mpvVideoPlayer"]],
  ["Desktop with current config", [name], ["mpvVideoPlayer"]],
  ["Desktop with read-only native list", [name], Object.freeze(["mpvVideoPlayer"])],
]) {
  test(label, async () => {
    const window = native ? { NativeShell: { getPlugins: () => native } } : {};
    runInNewContext(source, { window });
    const list = config.concat(native ?? []);
    if (native) assert.equal(list.filter((id) => id === "mpvVideoPlayer").length, 1);
    const listeners = [];
    const playbackManager = {};
    const events = {
      on(target, event) {
        assert.equal(target, playbackManager);
        listeners.push(event);
      },
    };
    const instances = await Promise.all(
      list
        .filter((id) => id === name)
        .map(async (id) => {
          const Plugin = await window[id]();
          return new Plugin({ events, playbackManager });
        }),
    );
    assert.equal(new Set(instances).size, 1);
    assert.deepEqual(listeners.sort(), ["playbackstart", "playbackstop"]);
  });
}
