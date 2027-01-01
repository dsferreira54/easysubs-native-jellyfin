import { parse } from "subtitle";
import { createEvent, createStore } from "effector";
import toast from "react-hot-toast";
import { $enabled, esRenderSetings } from "@src/models/settings";
import { $pinnedSubs, $rawSubs, esSubsChanged, resetSubs } from "@src/models/subs";
import { audioTrackChanged } from "@src/models/videos";
import { aiSubsReplaced } from "@src/models/aiSubs";
import { foundRemoved } from "@src/models/foundSubs";
import { inlineTimedWords } from "@src/utils/wordTiming/fileWords";
import { languageFromTrack } from "@src/utils/languages";
import type { Captions, TSubsTrack, TTitleInfo } from "@src/models/types";
import type { Session, Stream } from "@root/port/types";
import { PlayerClock } from "@root/port/player";
import type Service from "./service";

const changed = createEvent<number>();
export const $selectedTrack = createStore(-1).on(changed, (_, index) => index);
const label = (s: Stream) => "jellyfin:" + s.Index;

export default class Jellyfin implements Service {
  name = "jellyfin";
  readonly tracks: Stream[];
  readonly video: HTMLVideoElement;
  private clock: PlayerClock;
  private timer?: number;
  private revision = 0;
  private nativeIndex?: number;
  private hidden = false;
  private explicitlyOff = false;
  private requests = new Map<string, Promise<Captions>>();
  private controller = new AbortController();
  private release: (() => void)[] = [];

  constructor(private session: Session) {
    const { state } = session;
    this.tracks = state.MediaSource.MediaStreams.filter(
      (s) =>
        s.Type === "Subtitle" &&
        (s.IsTextSubtitleStream ?? /^(srt|subrip|ass|ssa|webvtt|vtt|mov_text|text)$/i.test(s.Codec)),
    );
    this.clock = new PlayerClock(session);
    this.video = this.clock as unknown as HTMLVideoElement;
  }

  get reservesAltArrows() {
    // Qt binds StandardKey.Back and Forward before the WebEngine page sees keydown.
    return this.session.player.id === "mpvvideoplayer";
  }

  init() {
    const { player, playbackManager } = this.session;
    let previousAudio = playbackManager.getAudioStreamIndex(player);
    const followPlayer = () => {
      const audio = playbackManager.getAudioStreamIndex(player);
      if (audio !== previousAudio) {
        previousAudio = audio;
        audioTrackChanged();
      }
      const index = playbackManager.getSubtitleStreamIndex(player) ?? -1;
      if (index === this.nativeIndex) return;
      this.nativeIndex = index;
      this.hidden = false;
      void this.select(this.tracks.some((s) => s.Index === index) ? index : -1);
    };
    const { events } = this.session;
    const tick = () => this.clock.tick();
    // Process native position reports immediately. Between reports the HTML video
    // provides a continuous clock. Keep control discovery out of that fast path.
    events.on(player, "timeupdate", tick);
    this.release.push(() => events.off(player, "timeupdate", tick));
    if (this.clock.element) {
      const sampling = window.setInterval(tick, 40);
      this.release.push(() => clearInterval(sampling));
    }
    const update = () => {
      if (!this.clock.element) tick();
      followPlayer();
      const button = this.getSettingsButtonContainer();
      if (button && !button.parentElement?.querySelector(".es-settings")) esRenderSetings();
    };
    this.release.push($enabled.watch(this.syncRenderer), $rawSubs.watch(this.syncRenderer));
    tick();
    update();
    this.timer = window.setInterval(update, 100);
  }

  dispose() {
    this.controller.abort();
    clearInterval(this.timer);
    this.release.forEach((fn) => fn());
    document.body.classList.remove("es-replacing");
    const { player, playbackManager, state } = this.session;
    if (this.hidden && playbackManager.currentItem(player)?.Id === state.NowPlayingItem.Id)
      player.setSubtitleStreamIndex(this.nativeIndex!);
  }

  // Hide only after cues loaded or the user explicitly selected Disabled. Do not change PlaybackManager's stream selection:
  // it could request a transcode. Restore the renderer when EasySubs is switched off.
  private syncRenderer = () => {
    const replace = $enabled.getState() && (this.explicitlyOff || $rawSubs.getState().length > 0);
    document.body.classList.toggle("es-replacing", replace);
    if (
      this.session.player.id !== "mpvvideoplayer" ||
      this.nativeIndex == null ||
      this.nativeIndex < 0 ||
      this.hidden === replace
    )
      return;
    this.session.player.setSubtitleStreamIndex(replace ? -1 : this.nativeIndex);
    this.hidden = replace;
  };

  async select(index: number, fromMenu = false) {
    const revision = ++this.revision;
    this.explicitlyOff = fromMenu && index === -1;
    changed(index);
    if (fromMenu && $pinnedSubs.getState()) {
      aiSubsReplaced();
      foundRemoved("main");
    }
    resetSubs("");
    this.syncRenderer();
    const track = this.tracks.find((s) => s.Index === index);
    if (!track) {
      esSubsChanged("");
      return;
    }
    try {
      const cues = await this.getSubs(label(track));
      if (this.controller.signal.aborted || this.revision !== revision) return;
      if (!cues.length) throw new Error("Empty subtitles");
      esSubsChanged(label(track));
    } catch {
      if (this.controller.signal.aborted || this.revision !== revision) return;
      changed(-1);
      esSubsChanged("");
      toast.error("EasySubs could not load this subtitle track.");
    }
  }

  async getSubs(title: string): Promise<Captions> {
    const track = this.tracks.find((s) => label(s) === title);
    if (!track) return [];
    if (!this.requests.has(title)) {
      this.requests.set(
        title,
        this.load(track).catch((err) => {
          this.requests.delete(title);
          throw err;
        }),
      );
    }
    return this.requests.get(title)!;
  }

  private async load(track: Stream): Promise<Captions> {
    const { state, api } = this.session;
    const path = ["Videos", state.NowPlayingItem.Id, state.MediaSource.Id, "Subtitles", track.Index, "Stream.vtt"];
    // This is a Jellyfin request even when the API is on another HTTPS host.
    const response = await window.fetch(api.getUrl(path.map(encodeURIComponent).join("/")), {
      headers: { Authorization: `MediaBrowser Token="${api.accessToken()}"` },
      signal: this.controller.signal,
    });
    if (!response.ok) throw new Error("Subtitle HTTP " + response.status);
    return parse(await response.text())
      .map((c) => ({
        ...c,
        words: inlineTimedWords(c.text, Number(c.start), Number(c.end)) ?? undefined,
        text: c.text
          .replace(/<br\s*\/?>/gi, "\n")
          .replace(/<\d{2}:\d{2}:\d{2}\.\d{3}>/g, "")
          .replace(/<\/?[^>]+>/g, "")
          .trim(),
      }))
      .filter((c) => c.text);
  }

  getSubsLanguage(title: string) {
    const track = this.tracks.find((s) => label(s) === title);
    return track ? languageFromTrack(track.Language, track.DisplayTitle) ?? undefined : undefined;
  }

  async getSubsTracks(): Promise<TSubsTrack[]> {
    return this.tracks.map((s) => ({
      label: label(s),
      language: languageFromTrack(s.Language, s.DisplayTitle) ?? "und",
      kind: s.IsForced ? "forced" : "subtitles",
      name: s.DisplayTitle,
    }));
  }

  getItemUrl() {
    const { api, state } = this.session;
    const url = new URL("./", document.baseURI);
    url.hash = "/details?" + new URLSearchParams({ id: state.NowPlayingItem.Id, serverId: api.serverId() });
    return url.href;
  }

  getVideoKey() {
    const { api, state } = this.session;
    return api.serverId() + "/jellyfin/" + state.NowPlayingItem.Id + "/" + state.MediaSource.Id;
  }

  async getTitle(): Promise<TTitleInfo> {
    const { state, api } = this.session;
    const item = await api.getItem(api.getCurrentUserId(), state.NowPlayingItem.Id);
    if (item.Type !== "Episode")
      return { title: item.Name, type: "movie", year: item.ProductionYear, imdbId: item.ProviderIds?.Imdb };
    const series = item.SeriesId ? await api.getItem(api.getCurrentUserId(), item.SeriesId) : null;
    return {
      title: item.SeriesName ?? series?.Name ?? item.Name,
      type: "episode",
      year: series?.ProductionYear,
      season: item.ParentIndexNumber,
      episode: item.IndexNumber,
      imdbId: series?.ProviderIds?.Imdb,
    };
  }

  getSettingsButtonContainer() {
    return [...document.querySelectorAll<HTMLElement>(".btnVideoOsdSettings, .btnFullscreen")].find(
      (el) => el.offsetParent !== null && el.getClientRects().length > 0,
    )!;
  }
  getSubsContainer() {
    return document.body;
  }
  getSettingsContentContainer() {
    return document.body;
  }
  isOnFlight() {
    return false;
  }
}
