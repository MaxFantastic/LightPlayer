import {
  IPlaybackEngine,
  PlaybackCapabilities,
  PlaybackErrorInfo,
  PlaybackEvent,
  SubtitleTrackSource,
} from './IPlaybackEngine';
import { MediaKind } from '../types';

const V1_EXTENSIONS = [
  '.mp3',
  '.flac',
  '.wav',
  '.m4a',
  '.aac',
  '.ogg',
  '.opus',
  '.mp4',
  '.webm',
  '.mov',
  '.m4v',
];

const V2_HINT_EXTENSIONS = new Set(['.mkv', '.avi', '.wmv', '.flv', '.ts', '.rmvb']);
const EQ_FREQUENCIES = [60, 230, 910, 3600, 14000];

export class Html5MediaEngine implements IPlaybackEngine {
  readonly name = 'Html5MediaEngine (V1)';
  private mediaEl: HTMLVideoElement;
  private listeners = new Map<PlaybackEvent, Set<(payload?: unknown) => void>>();
  private activeSubtitleUrl: string | null = null;
  private activeTrackEl: HTMLTrackElement | null = null;
  private subtitleEnabled = true;
  private currentFileExt = '';
  private currentKind: MediaKind = 'audio';
  private pendingStartAtSec = 0;
  private audioCtx: AudioContext | null = null;
  private eqFilters: BiquadFilterNode[] = [];

  constructor() {
    this.mediaEl = document.createElement('video');
    this.mediaEl.crossOrigin = 'anonymous';
    this.mediaEl.preload = 'metadata';
    this.mediaEl.playsInline = true;
    this.mediaEl.style.width = '100%';
    this.mediaEl.style.height = '100%';
    this.mediaEl.style.objectFit = 'contain';
    this.mediaEl.style.display = 'block';

    const forwardEvents: PlaybackEvent[] = [
      'timeupdate',
      'durationchange',
      'ended',
      'playing',
      'pause',
      'waiting',
      'canplay',
    ];
    for (const evtName of forwardEvents) {
      this.mediaEl.addEventListener(evtName, () => this.emit(evtName));
    }

    this.mediaEl.addEventListener('loadedmetadata', () => {
      if (this.pendingStartAtSec > 0 && Number.isFinite(this.mediaEl.duration)) {
        const clamped = Math.min(this.pendingStartAtSec, Math.max(0, this.mediaEl.duration - 2));
        if (clamped > 0) {
          this.mediaEl.currentTime = clamped;
        }
        this.pendingStartAtSec = 0;
      }
      this.emit('durationchange');
    });

    this.mediaEl.addEventListener('error', () => {
      const err = this.mediaEl.error;
      const likelyV2 = V2_HINT_EXTENSIONS.has(this.currentFileExt.toLowerCase());
      const info: PlaybackErrorInfo = {
        code: err?.code,
        isLikelyUnsupportedV2Format: likelyV2,
        message: likelyV2
          ? `当前格式 (${this.currentFileExt}) 暂未在 V1 原生引擎中支持，将在 V2 扩展播放引擎（libmpv）中接入。`
          : '无法解码该媒体文件，可能是编码不受支持或文件已损坏（如 H.265/MKV 将在 V2 引擎中支持）。',
      };
      this.emit('error', info);
    });
  }

  getCapabilities(): PlaybackCapabilities {
    return {
      supportsSubtitles: true,
      supportsMultipleAudioTracks: false,
      supportedExtensions: V1_EXTENSIONS,
    };
  }

  private emit(event: PlaybackEvent, payload?: unknown): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const cb of set) {
      cb(payload);
    }
  }

  async load(source: {
    url: string;
    kind: MediaKind;
    fileExt?: string;
    startAtSec?: number;
  }): Promise<void> {
    this.currentKind = source.kind;
    this.currentFileExt = source.fileExt ?? '';
    this.pendingStartAtSec = source.startAtSec ?? 0;

    this.setSubtitleTrack(null);
    this.mediaEl.src = source.url;
    this.mediaEl.load();
  }

  async play(): Promise<void> {
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume();
    }
    await this.mediaEl.play();
  }

  async pause(): Promise<void> {
    this.mediaEl.pause();
  }

  seek(timeSec: number): void {
    if (!Number.isFinite(timeSec)) return;
    const duration = this.getDuration();
    const clamped = duration > 0 ? Math.max(0, Math.min(timeSec, duration)) : Math.max(0, timeSec);
    this.mediaEl.currentTime = clamped;
  }

  setVolume(volume01: number): void {
    this.mediaEl.volume = Math.max(0, Math.min(1, volume01));
  }

  setMuted(muted: boolean): void {
    this.mediaEl.muted = muted;
  }

  setPlaybackRate(rate: number): void {
    this.mediaEl.playbackRate = rate;
  }

  private ensureEqGraph(): void {
    if (this.audioCtx) return;
    const ctx = new AudioContext();
    const source = ctx.createMediaElementSource(this.mediaEl);
    const filters: BiquadFilterNode[] = EQ_FREQUENCIES.map((freq, idx) => {
      const f = ctx.createBiquadFilter();
      f.type = idx === 0 ? 'lowshelf' : idx === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
      f.frequency.value = freq;
      f.Q.value = 1.0;
      f.gain.value = 0;
      return f;
    });
    let prev: AudioNode = source;
    for (const f of filters) {
      prev.connect(f);
      prev = f;
    }
    prev.connect(ctx.destination);
    this.audioCtx = ctx;
    this.eqFilters = filters;
  }

  setEqBands(gainsDb: number[]): void {
    const hasActiveBand = gainsDb.some((g) => Math.abs(g) > 0.05);
    if (!this.audioCtx && !hasActiveBand) return;
    this.ensureEqGraph();
    this.eqFilters.forEach((f, idx) => {
      const g = Number(gainsDb[idx] ?? 0);
      f.gain.value = Math.max(-12, Math.min(12, g));
    });
  }

  getCurrentTime(): number {
    return Number.isFinite(this.mediaEl.currentTime) ? this.mediaEl.currentTime : 0;
  }

  getDuration(): number {
    return Number.isFinite(this.mediaEl.duration) ? this.mediaEl.duration : 0;
  }

  isPaused(): boolean {
    return this.mediaEl.paused;
  }

  attachVideoHost(container: HTMLElement | null): void {
    if (!container || this.currentKind !== 'video') {
      if (this.mediaEl.parentElement) {
        this.mediaEl.parentElement.removeChild(this.mediaEl);
      }
      return;
    }
    if (this.mediaEl.parentElement !== container) {
      container.innerHTML = '';
      container.appendChild(this.mediaEl);
    }
  }

  setSubtitleTrack(track: SubtitleTrackSource | null): void {
    if (this.activeTrackEl && this.activeTrackEl.parentElement === this.mediaEl) {
      this.mediaEl.removeChild(this.activeTrackEl);
      this.activeTrackEl = null;
    }
    if (this.activeSubtitleUrl) {
      URL.revokeObjectURL(this.activeSubtitleUrl);
      this.activeSubtitleUrl = null;
    }

    if (!track) return;

    const blob = new Blob([track.vttContent], { type: 'text/vtt;charset=utf-8' });
    this.activeSubtitleUrl = URL.createObjectURL(blob);

    const trackEl = document.createElement('track');
    trackEl.kind = 'subtitles';
    trackEl.label = track.label;
    trackEl.src = this.activeSubtitleUrl;
    trackEl.default = true;
    this.mediaEl.appendChild(trackEl);
    this.activeTrackEl = trackEl;

    // Sync track mode on next microtask after attachment
    queueMicrotask(() => {
      for (let i = 0; i < this.mediaEl.textTracks.length; i++) {
        this.mediaEl.textTracks[i].mode = this.subtitleEnabled ? 'showing' : 'hidden';
      }
    });
  }

  setSubtitleEnabled(enabled: boolean): void {
    this.subtitleEnabled = enabled;
    for (let i = 0; i < this.mediaEl.textTracks.length; i++) {
      this.mediaEl.textTracks[i].mode = enabled ? 'showing' : 'hidden';
    }
  }

  on(event: PlaybackEvent, cb: (payload?: unknown) => void): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(cb);
    return () => {
      set?.delete(cb);
    };
  }

  destroy(): void {
    this.setSubtitleTrack(null);
    this.mediaEl.pause();
    this.mediaEl.removeAttribute('src');
    this.mediaEl.load();
    this.listeners.clear();
    if (this.audioCtx) {
      void this.audioCtx.close();
      this.audioCtx = null;
      this.eqFilters = [];
    }
  }
}
