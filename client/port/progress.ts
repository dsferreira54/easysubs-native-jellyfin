import { getCurrentVideoTime } from "@src/utils/getCurrentVideoTime";

// Desktop throttles positionUpdate to at least 100 ms of media time. Advance
// only the scrolling strip between reports. Subtitle events keep the mpv clock.
export class NativeProgressClock {
  private sample = -1;
  private sampledAt = 0;
  private rate = 0;
  private offset = 0;

  read(position: number, rate: number, now: number) {
    const elapsed = now - this.sampledAt;
    // Allow for low playback speeds, but stop predicting during buffering.
    const horizon = this.rate > 0 ? Math.max(250, 150 / this.rate) : 0;
    const advance = Math.min(elapsed, horizon);
    const predicted = this.sample + advance * this.rate + this.offset * Math.exp(-advance / 300);
    if (position !== this.sample || rate !== this.rate) {
      const error = predicted - position;
      // Ease out ordinary delivery jitter. Snap on pause, seek or discontinuity.
      this.offset =
        this.sample >= 0 &&
        rate > 0 &&
        this.rate > 0 &&
        position >= this.sample &&
        elapsed <= horizon &&
        Math.abs(error) < 150
          ? error
          : 0;
      this.sample = position;
      this.sampledAt = now;
      this.rate = rate;
      return position + this.offset;
    }
    return predicted;
  }
}

export function progressTime(video: HTMLVideoElement & { progressClock?: NativeProgressClock }) {
  const time = getCurrentVideoTime(video);
  if (!video.progressClock) return time;
  const rate = video.paused ? 0 : Number(video.playbackRate) || 1;
  const predicted = video.progressClock.read(time, rate, performance.now());
  return video.duration > 0 ? Math.min(video.duration * 1000, predicted) : predicted;
}
