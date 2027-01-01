import { CLIP_PAD_MS, CLIP_SAMPLE_RATE } from "@src/audio/bufferedAudio";
import { encodeWav, toBase64 } from "@src/audio/wav";
import type { TFileAudio } from "@src/audio/fileAudio";
import type { TMediaFile } from "@src/learning-service/learningService";
import type { Session } from "./types";

// A bounded read from the actual version playing. Never request a new playback URL.
export class LibraryMedia {
  constructor(private session: Session) {}

  private async read(kind: "frame" | "clip" | "speech", startMs: number, lengthMs = 0, signal?: AbortSignal) {
    const { api, state, playbackManager, player } = this.session;
    const audioIndex =
      kind === "frame"
        ? undefined
        : (playbackManager.getAudioStreamIndex(player) ??
          state.PlayState.AudioStreamIndex ??
          state.MediaSource.MediaStreams.find((s) => s.Type === "Audio")?.Index);
    const url = api.getUrl("EasySubs/Media/" + encodeURIComponent(state.MediaSource.Id) + "/" + kind);
    const response = await fetch(url, {
      method: "POST",
      signal,
      headers: { Authorization: `MediaBrowser Token="${api.accessToken()}"`, "Content-Type": "application/json" },
      body: JSON.stringify({ startMs: Math.round(startMs), lengthMs: Math.round(lengthMs), audioIndex }),
    });
    if (!response.ok) throw new Error("Jellyfin media HTTP " + response.status);
    return response.arrayBuffer();
  }

  async frame(at: number): Promise<TMediaFile> {
    const bytes = await this.read("frame", at);
    return { extension: "jpg", data: toBase64(new Uint8Array(bytes)) };
  }

  async clip(start: number, end: number): Promise<TMediaFile | null> {
    const from = Math.max(start - CLIP_PAD_MS, 0);
    const length = end + CLIP_PAD_MS - from;
    if (length <= 0 || length > 30000) return null;
    const samples = new Float32Array(await this.read("clip", from, length));
    return { extension: "wav", data: toBase64(encodeWav(samples, CLIP_SAMPLE_RATE)) };
  }

  // Whisper uses 20 s windows with 1 s of context on both sides. Read the current
  // window, then the next two. A seek changes the priority on the next refill.
  speech(
    onChunk: (start: number, samples: Float32Array) => void,
    status: (text: string) => void,
    fallback?: () => () => void,
  ): TFileAudio {
    const controller = new AbortController();
    const { signal } = controller;
    const duration = this.session.state.MediaSource.RunTimeTicks / 10000;
    const loaded = new Set<number>();
    let pending = false;
    let stopFallback: (() => void) | undefined;
    return {
      refill: (now) => {
        if (pending || signal.aborted || stopFallback) return;
        const at = Math.floor(now / 20000) * 20000;
        for (const key of loaded) if (Math.abs(key - at) > 240000) loaded.delete(key);
        const key = [at, at + 20000, at + 40000].find((t) => !loaded.has(t) && t >= 0 && t < duration - 300);
        if (key == null) return;
        const from = Math.max(0, key - 1000);
        const length = Math.min(duration, key + 21000) - from;
        pending = true;
        this.read("speech", from, length, signal)
          .then((bytes) => {
            if (signal.aborted) return;
            loaded.add(key);
            status("listening");
            onChunk(from, new Float32Array(bytes));
          })
          .catch((error: Error) => {
            if (signal.aborted) return;
            if (fallback) {
              stopFallback = fallback();
              return;
            }
            controller.abort();
            status(error.message + ". Check the audio track and download permission.");
          })
          .finally(() => (pending = false));
      },
      stop: () => {
        controller.abort();
        stopFallback?.();
      },
    };
  }
}
