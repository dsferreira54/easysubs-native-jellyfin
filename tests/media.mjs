import { expect } from "../client/node_modules/@playwright/test/index.mjs";
import assert from "node:assert/strict";

export async function checkMedia({ page, get, open, exit, session, cueStart, panel, choose, close, move, row }) {
  const media = [];
  const remoteDetection = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/EasySubs/Services") && r.method() === "POST") {
      const host = new URL(r.postDataJSON().url).hostname;
      if (host === "translate.google.com") remoteDetection.push(host);
    }
  });
  page.on("response", (r) => {
    const url = new URL(r.url());
    if (url.pathname.includes("/EasySubs/Media/")) {
      const kind = url.pathname.split("/").pop();
      media.push([kind, r.status()]);
      console.log("media", kind, r.status());
    }
    if (url.hostname.includes("huggingface") || url.pathname.includes("/ort/")) {
      console.log("Speech model", url.hostname, url.pathname.split("/").pop(), r.status());
    }
  });

  await open("Spoken");
  await cueStart();
  const first = get(".es-sub-item").first();
  await expect(first).toHaveText("Hello");
  await session("Spoken before media capture");

  const result = await page.evaluate(async () => {
    const api = window.ApiClient;
    const session = (await api.getJSON(api.getUrl("Sessions"))).find((s) => s.DeviceId === api.deviceId());
    const item = await api.getItem(api.getCurrentUserId(), session.NowPlayingItem.Id);
    const audioIndex = item.MediaStreams.find((s) => s.Type === "Audio").Index;
    const id = session.PlayState.MediaSourceId || session.NowPlayingItem.Id;
    const request = (kind, params, auth = true) =>
      fetch(api.getUrl("EasySubs/Media/" + id + "/" + kind), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(auth ? { Authorization: 'MediaBrowser Token="' + api.accessToken() + '"' } : {}),
        },
        body: JSON.stringify({ startMs: 1000, audioIndex, lengthMs: 1000, ...params }),
      });
    const statuses = [
      (await request("frame", {}, false)).status,
      (await request("speech", { lengthMs: 30001 })).status,
      (await request("speech", { audioIndex: 9999 })).status,
      (await request("frame", { startMs: -1 })).status,
    ];
    const frame = await request("frame");
    if (!frame.ok) throw new Error("Frame HTTP " + frame.status);
    const bitmap = await createImageBitmap(await frame.blob());
    const pcm = new Float32Array(await (await request("speech")).arrayBuffer());
    return {
      statuses,
      width: bitmap.width,
      height: bitmap.height,
      samples: pcm.length,
      audible: pcm.some((s) => s > 0.02),
    };
  });
  console.log("Jellyfin media check", result);
  assert.deepEqual(result, { statuses: [401, 400, 404, 400], width: 640, height: 360, samples: 16000, audible: true });

  // The account exists only for the permission test in the throwaway loopback lab.
  const denied = await page.evaluate(async () => {
    if (location.origin !== "http://127.0.0.1:18096") throw new Error("Only for the isolated lab");
    const api = window.ApiClient;
    const session = (await api.getJSON(api.getUrl("Sessions"))).find((s) => s.DeviceId === api.deviceId());
    const id = session.PlayState.MediaSourceId || session.NowPlayingItem.Id;
    const name = "media-check-" + crypto.randomUUID();
    const password = crypto.randomUUID();
    const call = async (path, body, token = api.accessToken(), method = "POST") => {
      const response = await fetch(api.getUrl(path), {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization:
            'MediaBrowser Client="EasySubs lab",Device="Web",DeviceId="' +
            name +
            '",Version="1"' +
            (token ? ',Token="' + token + '"' : ""),
        },
        body: body && JSON.stringify(body),
      });
      if (!response.ok) throw new Error("Test account " + path + " HTTP " + response.status);
      return response.status === 204 ? null : response.json();
    };
    const user = await call("Users/New", { Name: name, Password: password });
    try {
      await call("Users/" + user.Id + "/Policy", {
        ...user.Policy,
        IsAdministrator: false,
        EnableAllFolders: true,
        EnableMediaPlayback: true,
        EnableContentDownloading: false,
      });
      const login = await call("Users/AuthenticateByName", { Username: name, Pw: password }, "");
      const response = await fetch(api.getUrl("EasySubs/Media/" + id + "/frame"), {
        method: "POST",
        headers: {
          Authorization: 'MediaBrowser Token="' + login.AccessToken + '"',
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ startMs: 1000 }),
      });
      return response.status;
    } finally {
      await call("Users/" + user.Id, undefined, api.accessToken(), "DELETE");
    }
  });
  assert.equal(denied, 403);
  console.log("Media without download permission", denied);

  // Consume requests in the test process, never connect to a user's local Anki deck.
  const files = new Map();
  let fields;
  await page.route("http://localhost:8765/**", async (route) => {
    const { action, params } = route.request().postDataJSON();
    let result = null;
    if (action === "modelNames" || action === "findNotes") result = [];
    if (action === "storeMediaFile") {
      result = params.filename;
      files.set(result.split(".").pop(), Buffer.from(params.data, "base64"));
    }
    if (action === "addNote") {
      fields = params.note.fields;
      result = 1;
    }
    await route.fulfill({ json: { result, error: null }, headers: { "Access-Control-Allow-Origin": "*" } });
  });
  await panel("General");
  await choose("Translation service", /Bergamot/);
  await expect(get(".es-settings-content")).toContainText("translates on this device", { timeout: 60000 });
  await choose("Learning service", /^Anki$/);
  await expect(row("Video frame")).toBeVisible();
  await close();
  await first.hover();
  await get(".es-title.es-addable").click({ timeout: 30000 });
  await expect.poll(() => fields?.Word, { timeout: 30000 }).toBe("hello");
  assert.match(fields.Context, /<b>Hello<\/b> my friend/);
  assert.match(fields["Context Translation"], /amigo/i);
  assert.match(fields.Picture, /\.jpg/);
  assert.match(fields.Audio, /\.wav/);
  assert.match(fields.Source, /Spoken/);
  assert.match(fields.Source, /#\/details\?id=[0-9a-f-]+&amp;serverId=/i);
  assert.doesNotMatch(fields.Source, /api_key|token=/i);
  assert.equal(files.get("jpg").readUInt16BE(), 0xffd8);
  const wav = files.get("wav");
  assert.equal(wav.toString("ascii", 0, 4), "RIFF");
  assert.equal(wav.readUInt32LE(24), 22050);
  assert.ok(Math.abs((wav.length - 44) / 44100 - 6.25) < 0.01 && wav.subarray(44).some((v) => v !== 0));
  console.log("AnkiConnect intercepted. Context, translation, title, JPEG and 6.25 s WAV OK");
  await move();
  await panel("General");
  await choose("Learning service", /^Disabled$/);
  await close();
  await session("Spoken after Anki media");
  if (process.argv.includes("--whisper")) {
    // The transcript uses the second-line service, independently of the translator for clicks.
    await panel("Second line");
    await choose("Translator", /Bergamot/);
    await close();
    await panel("Subtitles");
    await choose("Subtitles from", /AI subtitles/);
    await expect(get(".es-ai-subs__until")).toBeVisible({ timeout: 160000 });
    await expect(get(".es-ai-subs__status")).toContainText(/line/, { timeout: 30000 });
    console.log("Whisper", await get(".es-ai-subs").innerText());
    assert.ok(media.filter(([kind, status]) => kind === "speech" && status === 200).length >= 2);
    await close();
    await page.keyboard.press("Shift+t");
    await expect(get(".es-transcript__list")).toContainText(/friend|school|sky|beautiful/i);
    await expect(get(".es-transcript__list")).toContainText(/escola/i, { timeout: 20000 });
    const lines = await get(".es-transcript__text").allTextContents();
    console.log("Whisper transcript", lines.slice(0, 4));
    await expect(get(".es-transcript").first()).toBeVisible();
    await get(".es-transcript").evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    if (await get("video").count()) await page.screenshot({ path: ".lab/speech.png", animations: "disabled" });
    await get(".es-transcript__close").click();
    await panel("Subtitles");
    await get(".es-ai-subs .es-found__link").click();
    await expect(first).toHaveText("Hello");
    await close();
    await session("Spoken after Whisper");
  }
  assert.deepEqual(remoteDetection, []);
  await exit();
  assert.equal(await page.evaluate(() => Boolean(window.easysubsAudioSession)), false);
}
