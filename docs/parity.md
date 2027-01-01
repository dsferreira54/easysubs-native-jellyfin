# Comparison with the EasySubs 4.0.0 extension

The [test](../tests/parity.mjs) ran the original extension built from revision 41f9019 and port 0.3.1 in separate clean Chromium profiles at 1440 × 900 with locale pt-BR. Jellyfin Web 12.4 played the same MP4 paused at 1 second. In the extension profile the test removed the port registration from HTTP responses and added the lab address to the test extension’s allowed sites. All original components remained unchanged. Only this comparison requires the extension.

For each DOM element in order, the test compared tag, class, width, height, font, colors, padding, margins, corner radius, transition and animation name. Counts apply only to those properties in the captured state. They cannot measure overall product parity.

| Screen | Original | Jellyfin | Elements with matching dimensions and styles |
|---|---|---|---|
| Subtitle | ![](parity/originalsubs.png) | ![](parity/portsubs.png) | 9 of 9 |
| General | ![](parity/originalGeneral.png) | ![](parity/portGeneral.png) | 157 of 157 |
| Subtitles | ![](parity/originalSubtitles.png) | ![](parity/portSubtitles.png) | 105 of 105 |
| Second line | ![](parity/originalSecond%20line.png) | ![](parity/portSecond%20line.png) | 116 of 116 |
| Words | ![](parity/originalWords.png) | ![](parity/portWords.png) | 39 of 39 |
| Transcript | ![](parity/originaltranscript.png) | ![](parity/porttranscript.png) | 104 of 109 |

All four tabs measured 368 × 336 in both profiles. Each run toggled and restored Auto pause, Pause on hover, Progress bar and Move by subs. It selected Bergamot in both translation menus, opened the bilingual transcript with Shift + T, found five matches for “sky” and jumped from “Hello” to “We” with Alt + →. The test waited for translations before capturing the transcript. An initial remote translation run still showed pending lines in one profile.

## Observed differences

* Subtitle dimensions match. The port positions subtitles 32 px higher to prevent the Jellyfin seek bar from intercepting clicks. Their position stays fixed as controls appear.
* The transcript remains 340 px wide. Reserving space for both Jellyfin toolbars reduces height from 816 to 732 px. This changes the list height and the row under the stationary pointer. Two rows had different hover backgrounds and one internal dimension differed by less than 0.001 px.
* The extension displayed manualTrack. The port displays the title supplied by the media API because libmpv does not expose HTML tracks. The original text contained a Unicode direction mark before the English word.
* The browser popup granting site access and tab capture has no equivalent in the native client. The [integration report](validation.md) covers audio extraction, error handling and Qt shortcuts. The comparison covers the playback interface and states described here. Third-party account combinations and frame-by-frame animation timing remain untested.

To reproduce, build the upstream revision in another directory with `pnpm install --frozen-lockfile && pnpm build`. With the lab running and Playwright Chromium installed, run `node tests/parity.mjs /path/to/easysubs/dist` from this project. Screenshots and measurements go into the temporary directory printed by the test. Keep it private because it contains authenticated profiles.

## Study workflow after catalog installation

The second comparison returned to the first cue with ←, applied and reversed a 0.25-second delay with H and G, looked up the word, clicked its definition and translated the sentence. Words recorded one word in learning in each profile. The second line displayed the same Portuguese sentence. V hid and revealed the translation.

| State | Extension | Plugin |
|---|---|---|
| Lookup title | ![](parity/originalword.png) | ![](parity/portword.png) |
| Sentence | ![](parity/originalphrase.png) | ![](parity/portphrase.png) |
| Saved word | ![](parity/originalsaved.png) | ![](parity/portsaved.png) |
| Two lines | ![](parity/originalbilingual.png) | ![](parity/portbilingual.png) |

For the isolated word “Hello”, Bergamot returned “Olá” in the extension and “buenas” in the port. The lookup title was wider in the port. Extension input included an invisible direction mark before Hello, absent from API text. The test did not isolate its effect on the model. Both profiles translated the sentence as “Olá meu amigo.” The port preserves API text for Wiktionary and flashcards. Isolated word translations can be inaccurate.
