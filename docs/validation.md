# Validation and feature parity

## Custom 0.3.3.3

With the lab running, use `bash tests/multiline.sh` and `python3 tests/setup.py` to add Dialogue, then run `node tests/web.mjs --custom --multiline` and `node tests/desktop.mjs --custom --multiline`. The shared scenario reads rendered text at three playback positions, checks separate English and Portuguese tracks, switches to Bergamot for translated cues with two and three lines, and checks Direct Play. Unit tests cover styled text, CRLF and explicit breaks, old cache entries, repeated lines and splitting a cue between translation batches.

## Custom 0.3.3.2

In 0.3.3.1 pressing Space on Desktop left keyboard focus on the pause button and exposed the bottom controls with the pointer over the video. The hover-only setting now applies to both OSD regions during playback and pause. The independent EasySubs progress strip keeps its own setting.

Use the isolated lab and a pointer device. Run `node tests/desktop.mjs --custom --controls` from normal and maximized windows. For Chrome, run `node tests/web.mjs --custom --controls --headed` and repeat with `--maximized`. Each run checks Space, click-to-pause and independent hover in the starting window, fullscreen and after restoring the window. The test also disables the setting, reloads the client, checks persistence and restores hover-only mode. Fullscreen is checked through the native window API or the browser's fullscreen element. Chrome reported fullscreen without changing the viewport dimensions in the virtual display.

## Custom 0.3.3.1

Run `node tests/web.mjs --custom` and `node tests/desktop.mjs --custom` with the isolated profiles described below. Both tests use the Lesson fixture. They change subtitle settings in the test profile. The [shared scenario](../tests/custom.mjs) checks the two OSD regions separately, disabling EasySubs, stroke widths, both drag targets, complete removal of the hidden second line, the original blur, the other reveal modes, preferences across a reload and Direct Play. [Settings tests](../client/src/models/settings/custom.test.ts) cover defaults, range limits and independence.

The lab switched its EasySubs repository from the standard catalog to the public Custom catalog and installed 0.3.3.1 over 0.3.3.0. After a server restart Jellyfin reported Active. All 32 installed files matched the published ZIP. Both clients passed the shared scenario again with the catalog installation. The build and all 707 unit tests passed.

## Desktop progress bar

The [Desktop player](https://github.com/jellyfin/jellyfin-desktop/blob/0870bdcbbb54a0cf9dc6fb1daf52cdbb6c8667ae/src/player/PlayerComponent.cpp#L564-L569) waits for at least 100 ms of media time between position reports. The progress bar now estimates motion between reports at the playback rate and gradually corrects small timing differences. Only the bar and its click coordinates use that estimate. Subtitle events and Web playback keep their original clocks.

With the [isolated Desktop profile](#repeat-the-desktop-test), enable the progress bar and run `node tests/desktop.mjs --progress`. In the lab, the first Lesson segment moved on 30 of 240 animation frames over four seconds with 0.3.2 and on 240 of 241 after the change, with no backward steps. These are DOM position changes, not decoded video frames. Playback stayed in Direct Play. The test also checks pause, a seek to two seconds and a click three seconds ahead. [Clock tests](../client/port/progress.test.ts) simulate irregular reports, stalls and speed changes.

## Version 0.3.2

The [Web regression test](../tests/web.mjs) opens the lab through `127.0.0.1:18096` and changes the Jellyfin API URLs for subtitles and EasySubs services to `localhost:18096`. Both addresses reach the same server. Chromium treats them as different origins. Run it with `node tests/web.mjs --split-origin`.

Version 0.3.1 displayed “Different Jellyfin server” on hover. Version 0.3.2 loaded the text track, looked up the word and translated the sentence using Bergamot. The browser received the provider content type across origins. A separate online lookup of the French word “toi” returned “você” in Portuguese. Playback remained DirectPlay. The same-origin Web test also passed on both MP4 and MKV. A [unit test](../client/port/runtime.test.ts) covers a distinct HTTPS host, port and API path prefix and checks that the Jellyfin token stays out of the provider payload.

Jellyfin and any reverse proxy must still allow requests from the Web client origin. Tests used the local Web lab. The Desktop measurements below are from the earlier release.

## Version 0.3.1 implementation and tests

Of 321 files under src in [EasySubs 4.0.0](https://github.com/Nitrino/easysubs/tree/41f90199d2ffa76488fc05dc45f2b45c3dec71d9), 285 remain byte-identical in client/src. This counts file reuse, including tests and other streaming sites excluded from the package. The following tests cover behavior.

* The [server plugin](../server/Plugin.cs) registers the [bootstrap](../client/public/bootstrap.js) in the server-hosted client. The main module loads only when local video starts. License notices ship in the ZIP.
* The [Jellyfin adapter](../client/src/streamings/jellyfin.ts) replaces URL discovery and extension TextTrack access. Its [clock](../client/port/player.ts) follows player events and preserves the session offset. It also samples HTML video every 40 ms or polls Jellyfin every 100 ms as a fallback without HTML video. The track selector reads text without renegotiating playback.
* The [runtime](../client/port/runtime.ts) adapts internal extension calls. The [build](../client/vite.config.ts) limits the changes to EasySubs and related dependencies. React components, Effector state, SCSS and services come from upstream. Extra bottom spacing keeps words clickable above Jellyfin controls.

## Web evidence

Jellyfin Server and Web 12.4.0 ran in the official Podman image on Linux x86-64 with Chrome 158.0.8127.88, a clean pt-BR profile and a 1440 × 900 viewport. The [generator](../tests/media.sh) creates two 120-second H.264 videos with silent AAC audio and six-second cues. The [Playwright test](../tests/web.mjs) checks PlayState.PlayMethod in Sessions for the current device. The baseline used a restarted server with the plugin removed. The second run used the extracted ZIP.

| Fixture | Without plugin | With plugin |
| --- | --- | --- |
| Lesson.mp4 with external English and Portuguese SRT | DirectPlay | DirectPlay at startup, with EasySubs disabled, after track changes, cue navigation and SRT/VTT import |
| Embedded.mkv with internal English SRT | DirectPlay | DirectPlay with the internal track and locally translated second line |

The MP4 test also checks stream.mp4 URLs and two Stream.vtt tracks. Text extraction can run FFmpeg separately. Results depend on client and codec. Jellyfin retains control of playback negotiation.

| Feature | Observed result |
| --- | --- |
| Installation and removal | Without the DLL the global plugin name was absent. Reinstallation added one ES button. |
| Settings | All four tabs opened. Disabling removed the overlay and native hiding class. Re-enabling restored the text. A size of 105% survived reload. |
| Words and sentences | Hovering over Hello paused playback and opened Wiktionary. Clicking translated the sentence and moving away resumed playback. |
| Local translation | After model download, offline Bergamot translated “We walk to school.” into “Caminhamos para a escola.” |
| Remote translation | Google returned “Olá, meu amigo.” in one run and HTTP 429 on retries. Rate-limit handling has a regression test. The main run uses Bergamot. |
| Timing, pause and shortcuts | Auto pause occurred between 5.7 and 6 seconds. Alt + → and ← changed cues. H and G shifted delay to +0.25 s and back to zero. |
| Tracks and second line | Disabled hid the words. English and Portuguese showed Hello and Olá. The Portuguese track appeared below and at the top. V toggled visibility. Bergamot supplied the missing Portuguese line on MKV. |
| Transcript and progress | Shift + T opened search. “sky” matched five lines. Clicking jumped to 12 seconds and the progress bar moved to the next cue. |
| Files and vocabulary | Dropping SRT then VTT changed the text. VTT returned only for its item. A saved word survived item changes and reload and exported to CSV. |
| Services | Missing authentication returned 401 and an unlisted host returned 400. Dictionary queries and model downloads used real services. |

Builds in separate directories, including one from the source archive, produced identical ZIPs using .NET SDK 10.0.405, Node 24.24.0, pnpm 11.25.0 and Info-ZIP 3.0. See [checksums and output](results.txt) and [reproduction commands](../README.md#development). Vitest passed 700 tests across 62 files, including isolated tests with mocks. Four [registration tests](../tests/bootstrap.mjs) passed in Node. Browser tests used the real server.

### Web timing and playback controls

The [playback suite](../tests/playback.mjs) reads the HTML video clock on the first animation frame showing the expected word in the DOM and compares it with the SRT cue start. This measures Web UI latency independently of physical display timing and libmpv.

| Normal speed | Result |
| --- | --- |
| Ten transitions from 6 to 60 seconds before the clock fix | Maximum delay 279 ms, three over 250 ms |
| Version 0.3.0 | 16–47 ms across ten transitions, 29 ms after seeking forward near 96 s and 41 ms after seeking back near 24 s |
| Version 0.3.1 | 13–45 ms across ten transitions, 10 ms after the forward seek and 18 ms after the backward seek |

Jellyfin’s CC menu switched between Portuguese, English and off. Disabling EasySubs with Portuguese selected restored the player’s original cue. The second line remained visible in fullscreen. The external ASS libass canvas container changed opacity from zero to one on disable. DirectPlay persisted throughout.

Bare started without tracks. Dropping ASS and Shift-dropping SSA populated both lines. Returning to Lesson preserved the second-line setting and selected its Portuguese track. Reopening Bare restored both imports. Transcript search cleared on item change. Tests checked removal of overlays, portals and body classes.

### Dictionary during playback

![Hello dictionary and ES control](dictionary.png)

### Transcript search

![Web transcript filtered by sky](transcript.png)

### Jellyfin audio, Whisper and Anki cards

The [media suite](../tests/media.mjs) uses a [42-second fixture](../tests/spoken.sh) with English eSpeak NG speech. Web retained DirectPlay before extraction, after card assembly and after transcription.

* The endpoint returned a decodable 640 × 360 JPEG and 16,000 audible mono samples for one second. Missing authentication returned 401, missing download permission 403, negative time or duration over 30 seconds 400 and an unknown track 404.
* Playwright intercepted AnkiConnect in the browser. It checked the word, highlighted context, translation, title, picture, 6.25-second mono WAV at 22,050 Hz and link to the item. No real deck was changed.
* Whisper ran locally in a Web Worker after downloading weights. The first 20 seconds produced 12 lines. The first four matched the synthetic speech apart from punctuation. Bergamot translated the school sentence in the transcript. With both translators set to Bergamot, monitoring detected no Google Translate requests through the plugin. Removing Whisper restored the Jellyfin track. Isolated tests cover transcript reset after audio changes.

![Whisper transcription of synthetic speech in Jellyfin Web](whisper.png)

## Limits and outstanding coverage

* PGS and VobSub need OCR. Burned-in text cannot be hidden. ASS/SSA conversion to WebVTT loses some styling. Local SRT, VTT, ASS and SSA imports were tested. ASS and SSA supply text and timing.
* The host lacks extension tab capture, popup and offscreen document permissions. A worker runs speech models. Browser capture depends on HTML video access, unavailable through the tested libmpv bridge. The server reader supplied frames and audio for Spoken. Limits are two concurrent processes, 15 seconds execution time and 30 seconds audio per request.
* AnkiConnect and Ollama need local services and origin permission. Third-party cookies may block login. OpenSubtitles requires VITE_OPENSUBTITLES_API_KEY at build time, absent from this package. Paid services, external accounts, online search and writes to external apps lack end-to-end validation.
* The server must host the Web interface. Integration depends on the tested pluginManager, playbackManager and player controls. Other clients, versions, proxies and BaseUrl deployments remain unverified.

## Official Jellyfin Desktop on Linux

Testing used the lab server’s Web interface and isolated profiles. Flathub’s stable x86-64 org.jellyfin.JellyfinDesktop Flatpak at revision `f52bd5ac35b19d6329cde1c994bf385a628b53a4aa7dab5d2363d4324a9f4103` listed 2.0.0 in its metadata. The executable and user agent reported **2.1.0-pre2** with Chromium 140. Both readings describe one installation. Qt used X11 over XWayland on an isolated 1600 × 1000 Mutter display with an initial 1280 × 720 window.

The process loaded `/app/lib/libmpv.so.2.6.0`. Player logs showed `VO: [libmpv] 640x360 nv12`. No HTML video elements were present. The [test](../tests/desktop.mjs) queries the device session and reads `window.api.player.getPosition`. Only the test uses remote debugging. The installed plugin uses Jellyfin playback events.

| Media | Without plugin | With 0.3.1 |
| --- | --- | --- |
| Lesson.mp4 | DirectPlay, external SRT | DirectPlay during timing, English/Portuguese/off CC changes and SRT import |
| Embedded.mkv | DirectPlay, no track selected | DirectPlay with internal track selected in EasySubs, local translation, fullscreen and VTT import |
| Spoken.mp4 | No baseline | DirectPlay before and after card creation and transcription |

WebEngine sent PlaybackInfo and Sessions/Playing at Lesson startup. Monitoring found no repeat requests when switching tracks, second line or subtitle file. EasySubs read the MKV track while the session index stayed at -1. These results apply to the generated H.264/AAC fixtures. Codecs, containers, network and device profiles can change Jellyfin’s decision.

### Clock and interaction

* At normal speed the test read the bridge position on the first animation frame containing the expected DOM word. All ten transitions from 6 to 60 s measured 67 ms late. After pausing and seeking to just before 96 s and 24 s, both measured 67 ms. All twelve met the ±250 ms target. One frame at 15 fps lasts about 67 ms. This excludes physical display latency.
* Hovering over Hello paused playback and showed Portuguese Wiktionary entries. Moving away resumed playback. Clicking the sentence returned “Olá meu amigo.” Bergamot returned “buenas” for the isolated word on Web and Desktop. Translation quality varies by model.
* Linux compositor input verified arrow navigation, H/G delay adjustment and reset by 0.25 s, V toggling and Shift + T transcript control. Qt intercepted Alt + →. With the [keyboard adaptation](research.md#desktop-keyboard), Shift + → jumped from 0.2 s to 6 s and Shift + ← returned to zero. Fullscreen search for “sky” matched five lines.
* The automated WebEngine file chooser opened SRT and VTT. Removing each restored the previous track. Dragging from a Linux file manager remains untested.
* Whole-window inspection showed one primary subtitle. Disabling restored native rendering. Re-enabling hid it. Logs showed the original track index followed by -1. Exiting removed classes and overlays and disabled Shift + T.
* Server extraction returned JPEG and a 6.25-second 22,050 Hz WAV for an intercepted AnkiConnect card. Whisper in WebEngine produced 12 lines in the first 20 seconds of synthetic speech. The transcript included translations. Removing AI subtitles restored the previous track. No real deck was changed.
* DLL removal and reload removed the plugin. After reinstallation, WebEngine retained an old config.json. Native list registration fixed this. The ES button appeared once with either a stale or current list and also loaded in a fresh profile. Version and keyboard observations apply to this build.

### Desktop screenshots

Whole-window captures include libmpv output from the initial 0.3.0 run. Version 0.3.1 added forced-jump shortcuts and native registration while keeping this interface.

![Bilingual transcript on Desktop](desktop.png)

[Second-line settings](desktop-settings.png) · [Fullscreen translation](desktop-fullscreen.png) · [Restored native subtitle](desktop-native.png)

### Repeat the Desktop test

Use the synthetic library and server in the [README](../README.md#development). Start in the project root with a disposable Linux session, X11 or XWayland, the Flatpak installed and a free local port. Leave room for the window to expand. Keep the debugging port private.
```bash
mkdir -p .lab
profile=$(mktemp -d "$PWD/.lab/desktop-profile.XXXXXX")
mkdir -p "$profile"/{app,config,data,cache,state}
flatpak run --nosocket=wayland --socket=x11 --filesystem="$profile" \
  --env=QT_QPA_PLATFORM=xcb --env=XDG_SESSION_TYPE=x11 \
  --command=sh org.jellyfin.JellyfinDesktop -c '
    export HOME="$1" XDG_CONFIG_HOME="$1/config" XDG_CACHE_HOME="$1/cache"
    export XDG_DATA_HOME="$1/data" XDG_STATE_HOME="$1/state"
    exec jellyfin-desktop --config-dir "$1/app" --remote-debugging-port=19282
  ' -- "$profile"
```

1. In another terminal run `./tests/lab.sh --baseline`. Connect the test profile to `http://127.0.0.1:18096` with the lab account. Wait for the library and run `node tests/desktop.mjs --baseline`.
2. Run `./tests/lab.sh` with the compiled ZIP. Reopen the client and run `node tests/desktop.mjs` to measure timing, switch tracks, navigate, pause, import files and test fullscreen. Use `--menus-only` to skip timing.
3. Generate media with `./tests/spoken.sh`, index it with `python3 tests/setup.py` and run `node tests/desktop.mjs --media --whisper`. The test changes study settings in this profile and creates and removes a temporary local account.
4. Inspect video output in the local log and compare the whole window with **General → Enabled** on and off. Send Qt shortcuts through Linux because Playwright sends events directly to Chromium. Close the test window to disable debugging. Keep profiles and raw logs private because they may contain credentials.

## Catalog installation

With the manual copy removed from the 12.4.0 lab server, the test added the [public manifest](https://raw.githubusercontent.com/dsferreira54/easysubs-native-jellyfin/main/manifest.json) to the existing repository list through Jellyfin’s administrative API. The package query returned EasySubs 0.3.1.0 under Subtitles. Catalog installation created `EasySubs_0.3.1.0`. After the container restarted, Jellyfin reported Active. A second public download of the [release archive](https://github.com/dsferreira54/easysubs-native-jellyfin/releases/download/v0.3.1/EasySubs_0.3.1.0.zip) returned HTTP 200. All 32 files matched the installation byte for byte.

The catalog uses the four-part DLL version and MD5 checksum required by the installer. The release ZIP contains the DLL at its root. The manual build archive includes an enclosing EasySubs folder. The lab retained the catalog installation. Running the lab script again replaces it with the local build. Testing covered first installation and the [extension comparison](parity.md). An upgrade between versions remains for the next release.
