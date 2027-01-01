import { NativeProgressClock } from "./progress";
import { LibraryMedia } from "./media";
import type { Session } from "./types";

// All controls go through Jellyfin. The Web player's currentTime() caches the last
// timeupdate and can lag behind the actual video by more than a quarter second.
export class PlayerClock extends EventTarget {
  readonly media: LibraryMedia;
  readonly progressClock?: NativeProgressClock;
  readonly element: HTMLVideoElement | null;
  private wasPaused: boolean;
  private previous = -1;

  constructor(private session: Session) {
    super();
    this.media = new LibraryMedia(session);
    const native = session.player.id === "mpvvideoplayer";
    if (native) this.progressClock = new NativeProgressClock();
    this.element = native ? null : document.querySelector<HTMLVideoElement>("video.htmlvideoplayer");
    this.wasPaused = this.paused;
  }

  get currentTime() {
    const { playbackManager, player } = this.session;
    const managed = playbackManager.currentTime(player) || 0;
    if (!this.element) return managed / 1000;
    // Preserve the manager's stream offset, including for a transcode after seeking.
    const offset = Math.round(managed - (player.currentTime() || 0));
    return this.element.currentTime + offset / 1000;
  }
  set currentTime(seconds: number) {
    const { playbackManager, player } = this.session;
    playbackManager.seek(Math.round(Math.max(0, seconds) * 1e7), player);
  }
  get duration() {
    return this.session.state.MediaSource.RunTimeTicks / 1e7;
  }
  get playbackRate() {
    return this.session.player.getPlaybackRate();
  }
  get clientWidth() {
    return this.element?.clientWidth || document.documentElement.clientWidth;
  }
  get paused() {
    return this.session.player.paused();
  }
  get seeking() {
    return this.element?.seeking ?? false;
  }
  pause() {
    this.session.player.pause();
  }
  async play() {
    this.session.player.unpause();
  }

  tick() {
    if (this.wasPaused !== this.paused) {
      this.wasPaused = this.paused;
      this.dispatchEvent(new Event(this.paused ? "pause" : "play"));
    }
    const time = this.currentTime;
    if (this.previous !== time) {
      if (this.previous >= 0 && Math.abs(time - this.previous) > 1) this.dispatchEvent(new Event("seeked"));
      this.previous = time;
      this.dispatchEvent(new Event("timeupdate"));
    }
  }
}
