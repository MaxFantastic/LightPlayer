import { MediaKind, MediaPlaybackStrategy } from '../types';

export interface PlaybackCapabilities {
  supportsSubtitles: boolean;
  supportsMultipleAudioTracks: boolean;
  supportedExtensions: string[];
}

export interface SubtitleTrackSource {
  label: string;
  vttContent: string;
}

export type PlaybackEvent =
  | 'timeupdate'
  | 'durationchange'
  | 'ended'
  | 'playing'
  | 'pause'
  | 'waiting'
  | 'canplay'
  | 'error';

export interface PlaybackErrorInfo {
  code?: number;
  message: string;
  isLikelyUnsupportedV2Format?: boolean;
}

export interface IPlaybackEngine {
  readonly name: string;
  getCapabilities(): PlaybackCapabilities;

  load(source: {
    url: string;
    kind: MediaKind;
    fileExt?: string;
    filePath?: string;
    startAtSec?: number;
    durationHintSec?: number;
    transcodeMode?: MediaPlaybackStrategy;
  }): Promise<void>;
  play(): Promise<void>;
  pause(): Promise<void>;
  seek(timeSec: number): void;
  setVolume(volume01: number): void;
  setMuted(muted: boolean): void;
  setPlaybackRate(rate: number): void;
  setEqBands(gainsDb: number[]): void;

  getCurrentTime(): number;
  getDuration(): number;
  isPaused(): boolean;

  /**
   * Re-hosts the active video rendering surface without reloading or interrupting stream.
   */
  attachVideoHost(container: HTMLElement | null): void;
  setSubtitleTrack(track: SubtitleTrackSource | null): void;
  setSubtitleEnabled(enabled: boolean): void;

  on(event: PlaybackEvent, cb: (payload?: unknown) => void): () => void;
  destroy(): void;
}
