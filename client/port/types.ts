export interface Api {
  getUrl(path: string): string;
  serverId(): string;
  accessToken(): string;
  getCurrentUserId(): string;
  getItem(user: string, id: string): Promise<Item>;
}
interface Item {
  Id: string;
  Name: string;
  Type: string;
  SeriesId?: string;
  SeriesName?: string;
  ProductionYear?: number;
  ParentIndexNumber?: number;
  IndexNumber?: number;
  ProviderIds?: { Imdb?: string };
}
export interface Stream {
  Index: number;
  Type: string;
  Codec: string;
  DisplayTitle: string;
  Language?: string;
  IsTextSubtitleStream?: boolean;
  IsForced?: boolean;
  DeliveryMethod?: string;
}
interface Player {
  id: string;
  currentTime(): number;
  pause(): void;
  unpause(): void;
  paused(): boolean;
  setSubtitleStreamIndex(index: number): void;
  getPlaybackRate(): number;
}
export interface Session {
  events: {
    on(player: Player, name: string, listener: () => void): void;
    off(player: Player, name: string, listener: () => void): void;
  };
  api: Api;
  player: Player;
  state: {
    NowPlayingItem: Item;
    MediaSource: { Id: string; MediaStreams: Stream[]; RunTimeTicks: number };
    PlayState: { PlayMethod: string; AudioStreamIndex?: number };
  };
  playbackManager: {
    currentTime(player: Player): number;
    getAudioStreamIndex(player: Player): number | null;
    getSubtitleStreamIndex(player: Player): number;
    currentItem(player: Player): Item;
    seek(ticks: number, player: Player): void;
  };
}
