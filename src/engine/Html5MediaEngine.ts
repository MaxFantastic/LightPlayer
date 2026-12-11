import {
  IPlaybackEngine,
  PlaybackCapabilities,
  PlaybackErrorInfo,
  PlaybackEvent,
  SubtitleTrackSource,
} from './IPlaybackEngine';
import { MediaKind, MediaPlaybackStrategy } from '../types';
import { buildTranscodeStreamUrl } from '../utils/format';

const V1_EXTENSIONS = [
  '.mp3',
  '.flac',
  '.wav',
  '.m4a',
  '.aac',
  '.ogg',
  '.opus',
  '.mp4',
  '.mkv',
  '.webm',
  '.mov',
  '.m4v',
];

const V2_HINT_EXTENSIONS = new Set(['.avi', '.wmv', '.flv', '.ts', '.rmvb']);
const EQ_FREQUENCIES = [60, 230, 910, 3600, 14000];

function parseVttTimeSec(raw: string): number {
  const clean = raw.trim().replace(',', '.');
  const parts = clean.split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return parts[0] ?? 0;
}

function formatVttTimeSec(sec: number): string {
  const clamped = Math.max(0, sec);
  const totalMs = Math.round(clamped * 1000);
  const h = Math.floor(totalMs / 3600000);
  const m = Math.floor((totalMs % 3600000) / 60000);
  const s = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

/**
 * Shifts WebVTT cue timestamps by subtracting offsetSec so embedded or sidecar
 * subtitles remain aligned after seeking an FFmpeg-transcoded stream.
 */
export function shiftWebVtt(vttContent: string, offsetSec: number): string {
  if (!Number.isFinite(offsetSec) || offsetSec <= 0.01) {
    return vttContent;
  }

  const normalized = vttContent.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const blocks = normalized.split(/\n{2,}/);
  const outBlocks: string[] = ['WEBVTT'];
  const timingRe = /^((?:\d{2}:)?\d{2}:\d{2}[.,]\d{3})\s*-->\s*((?:\d{2}:)?\d{2}:\d{2}[.,]\d{3})(.*)$/;

  for (const rawBlock of blocks) {
    const lines = rawBlock.split('\n');
    const timingIdx = lines.findIndex((line) => timingRe.test(line.trim()));
    if (timingIdx === -1) continue;

    const match = timingRe.exec(lines[timingIdx].trim());
    if (!match) continue;

    const start = parseVttTimeSec(match[1]) - offsetSec;
    const end = parseVttTimeSec(match[2]) - offsetSec;
    if (end <= 0) continue;

    const shiftedTiming = `${formatVttTimeSec(Math.max(0, start))} --> ${formatVttTimeSec(end)}${match[3]}`;
    const rebuilt = [...lines.slice(0, timingIdx), shiftedTiming, ...lines.slice(timingIdx + 1)];
    outBlocks.push(rebuilt.join('\n'));
  }

  return `${outBlocks.join('\n\n')}\n`;
}

export class Html5MediaEngine implements IPlaybackEngine {
  readonly name = 'Html5MediaEngine (V1+FFmpeg)';
  private mediaEl: HTMLVideoElement;
  private listeners = new Map<PlaybackEvent, Set<(payload?: unknown) => void>>();
  private activeSubtitleUrl: string | null = null;
  private activeTrackEl: HTMLTrackElement | null = null;
  private rawSubtitleTrack: SubtitleTrackSource | null = null;
  private subtitleEnabled = true;
  private currentFileExt = '';
  private currentKind: MediaKind = 'audio';
  private pendingStartAtSec = 0;
  private sourceFilePath = '';
  private knownDurationSec = 0;
  private isTranscodedStream = false;
  private transcodeMode: 'remux-audio' | 'transcode' = 'transcode';
  private streamOffsetSec = 0;
  private didFallbackTranscode = false;
  private targetPlaybackRate = 1;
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
      if (!this.isTranscodedStream && this.pendingStartAtSec > 0 && Number.isFinite(this.mediaEl.duration)) {
        const clamped = Math.min(this.pendingStartAtSec, Math.max(0, this.mediaEl.duration - 2));
        if (clamped > 0) {
          this.mediaEl.currentTime = clamped;
        }
        this.pendingStartAtSec = 0;
      }
      if (this.mediaEl.playbackRate !== this.targetPlaybackRate) {
        this.mediaEl.playbackRate = this.targetPlaybackRate;
      }
      this.emit('durationchange');
    });

    this.mediaEl.addEventListener('error', () => {
      if (
        !this.isTranscodedStream &&
        !this.didFallbackTranscode &&
        this.currentKind === 'video' &&
        this.sourceFilePath
      ) {
        this.didFallbackTranscode = true;
        this.isTranscodedStream = true;
        this.transcodeMode = 'transcode';
        this.streamOffsetSec = Math.max(0, this.pendingStartAtSec);
        this.pendingStartAtSec = 0;
        this.mediaEl.src = buildTranscodeStreamUrl(
          this.sourceFilePath,
          this.streamOffsetSec,
          this.transcodeMode,
        );
        this.mediaEl.load();
        if (this.rawSubtitleTrack) {
          this.applySubtitleTrackInternal(this.rawSubtitleTrack);
        }
        void this.play().catch(() => {
          // ignore autoplay race on fallback
        });
        return;
      }

      const err = this.mediaEl.error;
      const likelyV2 = V2_HINT_EXTENSIONS.has(this.currentFileExt.toLowerCase());
      const info: PlaybackErrorInfo = {
        code: err?.code,
        isLikelyUnsupportedV2Format: likelyV2,
        message: likelyV2
          ? `当前格式 (${this.currentFileExt}) 暂未在当前引擎中直接支持。`
          : '无法解码该媒体文件，可能是编码不受支持或文件已损坏。',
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
    filePath?: string;
    startAtSec?: number;
    durationHintSec?: number;
    transcodeMode?: MediaPlaybackStrategy;
  }): Promise<void> {
    this.currentKind = source.kind;
    this.currentFileExt = source.fileExt ?? '';
    this.sourceFilePath = source.filePath ?? '';
    this.knownDurationSec =
      Number.isFinite(source.durationHintSec) && (source.durationHintSec ?? 0) > 0
        ? (source.durationHintSec ?? 0)
        : 0;
    this.didFallbackTranscode = false;
    this.rawSubtitleTrack = null;

    this.setSubtitleTrack(null);

    if (
      source.kind === 'video' &&
      source.transcodeMode &&
      source.transcodeMode !== 'direct' &&
      this.sourceFilePath
    ) {
      this.isTranscodedStream = true;
      this.transcodeMode = source.transcodeMode;
      this.streamOffsetSec = Math.max(0, source.startAtSec ?? 0);
      this.pendingStartAtSec = 0;
      this.mediaEl.src = buildTranscodeStreamUrl(
        this.sourceFilePath,
        this.streamOffsetSec,
        this.transcodeMode,
      );
      this.mediaEl.load();
      if (this.knownDurationSec > 0) {
        this.emit('durationchange');
      }
      return;
    }

    this.isTranscodedStream = false;
    this.streamOffsetSec = 0;
    this.pendingStartAtSec = source.startAtSec ?? 0;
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
    const clamped =
      duration > 0 ? Math.max(0, Math.min(timeSec, Math.max(0, duration - 0.5))) : Math.max(0, timeSec);

    if (this.isTranscodedStream && this.sourceFilePath) {
      const rel = clamped - this.streamOffsetSec;
      if (rel >= 0) {
        const buffered = this.mediaEl.buffered;
        for (let i = 0; i < buffered.length; i++) {
          if (rel >= buffered.start(i) && rel <= buffered.end(i)) {
            this.mediaEl.currentTime = rel;
            return;
          }
        }
      }

      const wasPlaying = !this.mediaEl.paused;
      this.streamOffsetSec = clamped;
      this.mediaEl.src = buildTranscodeStreamUrl(
        this.sourceFilePath,
        clamped,
        this.transcodeMode,
      );
      this.mediaEl.load();
      if (this.rawSubtitleTrack) {
        this.applySubtitleTrackInternal(this.rawSubtitleTrack);
      }
      this.emit('timeupdate');
      if (wasPlaying) {
        void this.play().catch(() => {
          // ignore play interruption while reloading transcoded seek
        });
      }
      return;
    }

    this.mediaEl.currentTime = duration > 0 ? Math.max(0, Math.min(timeSec, duration)) : Math.max(0, timeSec);
  }

  setVolume(volume01: number): void {
    this.mediaEl.volume = Math.max(0, Math.min(1, volume01));
  }

  setMuted(muted: boolean): void {
    this.mediaEl.muted = muted;
  }

  setPlaybackRate(rate: number): void {
    this.targetPlaybackRate = rate;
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
    const mediaTime = Number.isFinite(this.mediaEl.currentTime) ? this.mediaEl.currentTime : 0;
    return this.isTranscodedStream ? this.streamOffsetSec + mediaTime : mediaTime;
  }

  getDuration(): number {
    if (this.isTranscodedStream && this.knownDurationSec > 0) {
      return this.knownDurationSec;
    }
    if (Number.isFinite(this.mediaEl.duration) && this.mediaEl.duration > 0) {
      return this.mediaEl.duration;
    }
    return this.knownDurationSec > 0 ? this.knownDurationSec : 0;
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

  private clearActiveSubtitleDom(): void {
    if (this.activeTrackEl && this.activeTrackEl.parentElement === this.mediaEl) {
      this.mediaEl.removeChild(this.activeTrackEl);
      this.activeTrackEl = null;
    }
    if (this.activeSubtitleUrl) {
      URL.revokeObjectURL(this.activeSubtitleUrl);
      this.activeSubtitleUrl = null;
    }
  }

  private applySubtitleTrackInternal(track: SubtitleTrackSource | null): void {
    this.clearActiveSubtitleDom();
    if (!track) return;

    const effectiveVtt =
      this.isTranscodedStream && this.streamOffsetSec > 0.01
        ? shiftWebVtt(track.vttContent, this.streamOffsetSec)
        : track.vttContent;

    const blob = new Blob([effectiveVtt], { type: 'text/vtt;charset=utf-8' });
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

  setSubtitleTrack(track: SubtitleTrackSource | null): void {
    this.rawSubtitleTrack = track;
    this.applySubtitleTrackInternal(track);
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
