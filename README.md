# EasySubs for Jellyfin — Custom

Learn languages while watching your Jellyfin library. Hover over a word to look it up, click a subtitle to translate the whole line, or follow the bilingual transcript. This independent port of [EasySubs 4.0](https://github.com/Nitrino/easysubs/tree/41f90199d2ffa76488fc05dc45f2b45c3dec71d9) runs in the interface served by **Jellyfin Server 12.4.0**. It requires no browser extension, MPV Shim, distribution edits or Jellyfin rebuild.

**Custom 0.3.3.3** builds on [the standard port](https://github.com/dsferreira54/easysubs-native-jellyfin/tree/main) with the same native playback and [smooth progress bar](docs/validation.md#desktop-progress-bar). The Custom edition has its own [catalog](custom-manifest.json) and release tags.

## Custom controls

- **Multiline subtitles** — Explicit breaks in a cue appear automatically. A second subtitle track keeps its own breaks. Automatic translation processes each source line separately and puts the translated lines back in order. This can change wording when a sentence spans lines. Long lines can still wrap to fit the player.
- **Player controls** — **ES → General → Show controls on hover only** is on by default. Move the pointer over the header or bottom controls to reveal just that area, even when paused. Keyboard focus alone keeps them hidden. Turn the setting off to restore Jellyfin’s native controls during playback and pause. Touch-only clients keep the native behavior. Remove any earlier CSS override for this feature.
- **Center snapping** — Drag the primary subtitles or the separate **Top of the player** line within 12 pixels of center. Continue horizontally beyond 22 pixels to move freely. Vertical movement stays free throughout.
- **Text stroke** — Go to **ES → Subtitles** or **ES → Second line**. The black outline defaults to 1.5 px and 1 px respectively. Adjust either independently in 0.5 px steps, from **Off** to 5 px.
- **Pause-only translation** — Select **ES → Second line → Show → When paused**. With **Blur while playing** off (the default), the second line disappears during playback and returns on pause. Turn it on to restore the original blurred preview. **Always** and **On hover** keep their original behavior.

![Bilingual transcript over native Jellyfin Desktop playback](docs/desktop.png)

## Install from the catalog

Both editions use the same plugin ID. Enable only one EasySubs repository at a time so Jellyfin does not mix their updates. Keep Jellyfin's official repository enabled.

1. Open **Dashboard → Plugins → Repositories**. If you use the standard EasySubs catalog, click the trash icon beside its repository and confirm **Delete**. Leave the plugin installed.
2. Click **New Repository**. Enter **EasySubs Custom** under **Repository Name** and paste this into **Repository URL**.

   `https://raw.githubusercontent.com/dsferreira54/easysubs-native-jellyfin/custom/main/custom-manifest.json`

3. Click **Add** and open **Plugins → EasySubs → Revision History**. Select **0.3.3.3 → Install** to update Custom or switch from standard 0.3.3.0. For a fresh install, find **EasySubs** under **Plugins → Catalog**.
4. Restart Jellyfin Server and reopen the client. Check the installed version and look for **Text stroke** in **ES → Subtitles**. The switch retains the existing EasySubs preferences for the same client and account.

This is an independent catalog. If you previously installed the plugin manually, stop the server and remove the manual copy before switching to the catalog. For manual installation from the [release ZIP](https://github.com/dsferreira54/easysubs-native-jellyfin/releases/tag/custom-v0.3.3.3), extract the archive into an **EasySubs** folder inside the plugins directory. The release archive has the DLL at its root.

## Install from source

1. Run `./build.sh`. The resulting `artifacts/EasySubs.zip` includes an enclosing `EasySubs/` directory with the DLL and the `ui/` assets.
2. Stop Jellyfin and extract this archive directly into the [plugins directory](https://jellyfin.org/docs/general/server/plugins/index.html). On the official image, check for `/config/plugins/EasySubs/Jellyfin.Plugin.EasySubs.dll` and `/config/plugins/EasySubs/ui/bootstrap.js`. Replace the entire previous folder when upgrading.
3. Start Jellyfin, reload the client and confirm that EasySubs is active in the dashboard. To uninstall, stop the server, remove the folder and restart. The original Jellyfin Web files stay intact.

On Desktop, connect to your server and reload the interface if it was open during installation. Version 0.3.1 also registers EasySubs in the native plugin list to handle cached copies of `config.json`.

The server must serve both the Web index and `config.json`. Deployments using `--nowebclient`, standalone Web clients and proxies serving these files independently cannot register the plugin. Invalidate both cached responses on your proxy after upgrading.

## Using EasySubs

Open **General** to select a target language, translator, dictionary and pause behavior. **Subtitles** controls the track, appearance and file import. **Second line** accepts another track, a local file or a translation. **Words** includes proficiency level, review and CSV export.

| Action | Result |
| --- | --- |
| Hover over a word | Look it up and optionally pause playback |
| Click a subtitle | Translate the entire line |
| Shift + click words | Select a phrase |
| Click a definition | Save the word and send it to the configured learning service |
| ← / →, ↓ | Navigate nearby lines or replay the current one |
| Shift + ← / → on Desktop, Alt + ← / → on Web | Jump to the previous or next line even across gaps longer than 5 seconds. Desktop reserves Alt + arrows for history |
| G / H, with Shift for larger steps | Move subtitles earlier or later by 0.25 or 1 second |
| Shift + T | Open the searchable transcript and jump to a line |
| V / hold R | Toggle the second line or reveal blurred text |
| Drop a subtitle file, with Shift for the second line | Import SRT, VTT, ASS or SSA locally |

If playback starts without subtitles, use **Subtitles → Subtitle track** or open a file. The selection affects only EasySubs. Turning off **General → Enabled** restores Jellyfin’s original selection. The plugin preserves the playback method chosen by Jellyfin. Content that already needs transcoding may still be transcoded.

### Generate subtitles and create flashcards

* Choose **Subtitles → Subtitles from → AI subtitles** and select the spoken language. Whisper downloads its model on first use and transcribes locally in 20-second windows. The panel shows progress. **Remove** restores the previous track.
* Choose **General → Learning service → Anki** and configure context, translation, picture and audio. Click a definition to save a card. AnkiConnect must be reachable at `http://localhost:8765` and allow the client origin. The source link opens the item in Jellyfin.

The [media reader](server/MediaController.cs) runs Jellyfin’s FFmpeg separately to extract internal audio and retrieve frames when the browser cannot supply them. This requires playback and download permissions. Extraction consumes server CPU on demand and leaves the video URL and playback profile intact. It supports local library files. Remote files, external audio and live streams are outside its scope. When unavailable, Web tries to capture audio from the video element and Anki can save a word with missing media.

## Privacy and external services

Preferences, API keys and words are stored locally per server and user. Imported files and cached translations use IndexedDB. Models use the browser cache. Settings do not sync across devices. Reload after changing accounts on the same page. Other scripts on the same origin can read these data.

The authenticated `POST /EasySubs/Services` endpoint forwards requests to [allowed HTTPS services](server/ServicesController.cs). Your server and the selected provider may receive text, search titles and provider credentials. Use HTTPS and trusted servers. The Jellyfin token authenticates the local request. Cookies and Jellyfin authorization headers are excluded from provider requests.

Wiktionary, Bergamot and Whisper download data on first use. Transcription uses the selected language. Subtitle tracks use Jellyfin’s language metadata when available. Some services use the network by default, including language detection for unknown text. Upstream EasySubs may fall back to Google if local translation fails. For local click and transcript translation, select **Bergamot** in both **General → Translation service** and **Second line → Translator**. The transcript uses the second setting even when that line is hidden. A local translator does not make every feature offline. AnkiConnect and Ollama run on the client and must allow the Jellyfin origin.

## Development

Use Linux, .NET SDK 10, Node 24, pnpm 11.25.0 and zip. The lab also uses Podman, FFmpeg with libx264, Python 3, curl, unzip and Google Chrome. The build script checks for a local SDK in `.lab/dotnet`.

```bash
./build.sh
(cd client && pnpm test)
node --test tests/bootstrap.mjs
./tests/lab.sh --baseline
node tests/web.mjs --baseline
./tests/lab.sh
node tests/web.mjs --bergamot
node tests/web.mjs --split-origin
./tests/extra.sh
python3 tests/setup.py
node tests/web.mjs --playback
```

The playback suite measures ten consecutive transitions at normal speed, pauses and seeks twice. It then checks Jellyfin’s CC menu, fullscreen, ASS, imports and teardown. Run the parts separately with `--playback --timing-only` and `--playback --menus-only`.

The optional media test needs espeak-ng and downloads Whisper weights. It creates and deletes a temporary lab account to check permissions. Playwright intercepts AnkiConnect requests without writing to a real deck.

```bash
./tests/spoken.sh
python3 tests/setup.py
node tests/web.mjs --media --whisper
```

The baseline removes the plugin from the lab until the next `./tests/lab.sh` run. Tests use real services with sample text. The Bergamot run includes an offline sentence lookup. Without that flag, Google Translate may rate-limit requests. The `easysubs-lab` container listens only on [127.0.0.1:18096](http://127.0.0.1:18096/web/). Data and credentials stay under the ignored `.lab/` directory. Sign in as `lab` using the random password in `.lab/password`.

### Test native playback

The [Desktop test](tests/desktop.mjs) connects Playwright to Qt WebEngine. Use a window that is not maximized and a disposable profile with local debugging on port 19282. Debugging grants access to the session. Close the app afterwards. See the [Desktop procedure](docs/validation.md#repeat-the-desktop-test) for isolation and commands.

[Architecture research](docs/research.md) · [Validation and limitations](docs/validation.md) · [Credits](NOTICE.md) · [Side-by-side comparison](docs/parity.md)
