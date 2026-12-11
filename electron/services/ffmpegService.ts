import { ChildProcess, spawn } from 'node:child_process';
import fs from 'node:fs';
import ffmpegStaticPath from 'ffmpeg-static';
import { MediaPlaybackStrategy, SubtitleResult } from '../shared/types';

export interface MediaProbeInfo {
  durationSec: number;
  videoCodec: string | null;
  audioCodec: string | null;
  is10BitVideo: boolean;
  hasTextSubtitle: boolean;
  firstTextSubtitleIndex: number | null;
  strategy: MediaPlaybackStrategy;
}

const DIRECT_VIDEO_CODECS = new Set(['h264', 'vp8', 'vp9', 'av1']);
const DIRECT_AUDIO_CODECS = new Set([
  'aac',
  'opus',
  'vorbis',
  'flac',
  'mp3',
  'pcm_s16le',
  'pcm_s24le',
  'pcm_f32le',
]);

const PROBE_CACHE_MAX = 256;
const probeCache = new Map<string, MediaProbeInfo>();
const activeFfmpegProcs = new Set<ChildProcess>();
let activePlaybackProc: ChildProcess | null = null;

/**
 * Resolves the bundled ffmpeg executable path, preferring app.asar.unpacked in packaged builds.
 */
export function getFfmpegPath(): string | null {
  if (typeof ffmpegStaticPath !== 'string' || !ffmpegStaticPath) {
    return null;
  }
  const unpacked = ffmpegStaticPath.replace(/app\.asar([\\/])/i, 'app.asar.unpacked$1');
  if (unpacked !== ffmpegStaticPath && fs.existsSync(unpacked)) {
    return unpacked;
  }
  if (fs.existsSync(ffmpegStaticPath)) {
    return ffmpegStaticPath;
  }
  return null;
}

function safeKillProc(proc: ChildProcess | null): void {
  if (!proc || proc.killed || proc.exitCode !== null) return;
  try {
    proc.kill('SIGKILL');
  } catch {
    try {
      proc.kill();
    } catch {
      // ignore already exited
    }
  }
}

export function killAllFfmpegProcesses(): void {
  if (activePlaybackProc) {
    safeKillProc(activePlaybackProc);
    activePlaybackProc = null;
  }
  for (const proc of activeFfmpegProcs) {
    safeKillProc(proc);
  }
  activeFfmpegProcs.clear();
}

function parseDurationToSeconds(stderr: string): number {
  const m = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/i.exec(stderr);
  if (!m) return 0;
  const h = Number(m[1]);
  const min = Number(m[2]);
  const sec = Number(m[3]);
  const total = h * 3600 + min * 60 + sec;
  return Number.isFinite(total) && total > 0 ? Math.round(total * 10) / 10 : 0;
}

function resolveStrategy(
  videoCodec: string | null,
  audioCodec: string | null,
  is10BitVideo: boolean,
): MediaPlaybackStrategy {
  const isDirectVideo =
    videoCodec !== null &&
    DIRECT_VIDEO_CODECS.has(videoCodec) &&
    !(videoCodec === 'h264' && is10BitVideo);
  const isDirectAudio = audioCodec === null || DIRECT_AUDIO_CODECS.has(audioCodec);

  if (isDirectVideo && isDirectAudio) {
    return 'direct';
  }
  if (videoCodec === 'h264' && !is10BitVideo) {
    return 'remux-audio';
  }
  return 'transcode';
}

function runFfmpegCapture(
  args: string[],
  timeoutMs: number,
): Promise<{ stdout: Buffer; stderr: string; exitCode: number | null }> {
  const ffmpegPath = getFfmpegPath();
  if (!ffmpegPath) {
    return Promise.resolve({ stdout: Buffer.alloc(0), stderr: '', exitCode: null });
  }

  return new Promise((resolve) => {
    const proc = spawn(ffmpegPath, args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    activeFfmpegProcs.add(proc);

    const outChunks: Buffer[] = [];
    const errChunks: Buffer[] = [];
    let settled = false;

    const timer = setTimeout(() => {
      safeKillProc(proc);
    }, timeoutMs);

    const finish = (code: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      activeFfmpegProcs.delete(proc);
      resolve({
        stdout: Buffer.concat(outChunks),
        stderr: Buffer.concat(errChunks).toString('utf8'),
        exitCode: code,
      });
    };

    proc.stdout?.on('data', (chunk: Buffer) => outChunks.push(chunk));
    proc.stderr?.on('data', (chunk: Buffer) => errChunks.push(chunk));
    proc.on('error', () => finish(null));
    proc.on('close', (code) => finish(code));
  });
}

/**
 * Probes container duration, video/audio codecs, text subtitle presence, and selects
 * direct playback vs zero-reencode audio remux vs real-time fMP4 transcoding.
 */
export async function probeMedia(filePath: string): Promise<MediaProbeInfo> {
  const fallback: MediaProbeInfo = {
    durationSec: 0,
    videoCodec: null,
    audioCodec: null,
    is10BitVideo: false,
    hasTextSubtitle: false,
    firstTextSubtitleIndex: null,
    strategy: 'direct',
  };

  const ffmpegPath = getFfmpegPath();
  if (!ffmpegPath || !fs.existsSync(filePath)) {
    return fallback;
  }

  let mtimeMs = 0;
  try {
    mtimeMs = Math.trunc(fs.statSync(filePath).mtimeMs);
  } catch {
    return fallback;
  }

  const cacheKey = `${process.platform === 'win32' ? filePath.toLowerCase() : filePath}:${mtimeMs}`;
  const cached = probeCache.get(cacheKey);
  if (cached) return cached;

  const { stderr } = await runFfmpegCapture(['-hide_banner', '-i', filePath], 6000);
  if (!stderr) return fallback;

  const durationSec = parseDurationToSeconds(stderr);
  let videoCodec: string | null = null;
  let audioCodec: string | null = null;
  let is10BitVideo = false;
  let hasTextSubtitle = false;
  let firstTextSubtitleIndex: number | null = null;
  let subOrdinal = 0;

  for (const line of stderr.split(/\r?\n/)) {
    if (videoCodec === null) {
      const vm = /Stream\s+#\d+:\d+[^:]*:\s*Video:\s*([a-z0-9_]+)/i.exec(line);
      if (vm) {
        videoCodec = vm[1].toLowerCase();
        is10BitVideo = /(?:10le|10be|p10|main\s*10|high\s*10)/i.test(line);
        continue;
      }
    }

    if (audioCodec === null) {
      const am = /Stream\s+#\d+:\d+[^:]*:\s*Audio:\s*([a-z0-9_]+)/i.exec(line);
      if (am) {
        audioCodec = am[1].toLowerCase();
        continue;
      }
    }

    const sm = /Stream\s+#\d+:\d+[^:]*:\s*Subtitle:\s*([a-z0-9_]+)/i.exec(line);
    if (sm) {
      const subCodec = sm[1].toLowerCase();
      if (
        !hasTextSubtitle &&
        /^(?:subrip|ass|ssa|webvtt|mov_text|srt|text)$/.test(subCodec)
      ) {
        hasTextSubtitle = true;
        firstTextSubtitleIndex = subOrdinal;
      }
      subOrdinal += 1;
    }
  }

  const info: MediaProbeInfo = {
    durationSec,
    videoCodec,
    audioCodec,
    is10BitVideo,
    hasTextSubtitle,
    firstTextSubtitleIndex,
    strategy: resolveStrategy(videoCodec, audioCodec, is10BitVideo),
  };

  if (probeCache.size >= PROBE_CACHE_MAX) {
    const oldestKey = probeCache.keys().next().value;
    if (oldestKey) probeCache.delete(oldestKey);
  }
  probeCache.set(cacheKey, info);
  return info;
}

/**
 * Spawns a single active FFmpeg pipeline outputting fragmented MP4 (fMP4) chunks
 * from startSec for smooth HTML5 <video> streaming and timeline seeking.
 */
export function createTranscodeStream(params: {
  filePath: string;
  startSec?: number;
  mode: 'remux-audio' | 'transcode';
  signal?: AbortSignal;
}): ReadableStream<Uint8Array> {
  const ffmpegPath = getFfmpegPath();
  if (!ffmpegPath) {
    return new ReadableStream<Uint8Array>({
      start(controller) {
        controller.error(new Error('Bundled ffmpeg binary not found'));
      },
    });
  }

  // Cancel any previous playback transcode process before starting the new seek/stream
  if (activePlaybackProc) {
    safeKillProc(activePlaybackProc);
    activePlaybackProc = null;
  }

  const args: string[] = ['-hide_banner', '-loglevel', 'error'];
  const startSec = Math.max(0, params.startSec ?? 0);
  if (startSec > 0.05) {
    args.push('-ss', startSec.toFixed(3));
  }
  args.push('-i', params.filePath, '-map', '0:v:0', '-map', '0:a:0?');

  if (params.mode === 'remux-audio') {
    args.push('-c:v', 'copy', '-c:a', 'aac', '-ac', '2', '-b:a', '192k');
  } else {
    args.push(
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '22',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-ac',
      '2',
      '-b:a',
      '192k',
    );
  }

  args.push(
    '-f',
    'mp4',
    '-movflags',
    'frag_keyframe+empty_moov+default_base_moof',
    '-reset_timestamps',
    '1',
    'pipe:1',
  );

  const proc = spawn(ffmpegPath, args, {
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  activePlaybackProc = proc;
  activeFfmpegProcs.add(proc);

  const cleanupProc = () => {
    activeFfmpegProcs.delete(proc);
    if (activePlaybackProc === proc) {
      activePlaybackProc = null;
    }
  };

  const onAbort = () => {
    safeKillProc(proc);
    cleanupProc();
  };

  params.signal?.addEventListener('abort', onAbort, { once: true });

  return new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const closeOnce = () => {
        if (closed) return;
        closed = true;
        params.signal?.removeEventListener('abort', onAbort);
        cleanupProc();
        try {
          controller.close();
        } catch {
          // already closed or canceled
        }
      };

      proc.stderr?.on('data', () => {
        // Drain stderr so child process pipe buffer never stalls
      });
      proc.stdout?.on('data', (chunk: Buffer) => {
        if (closed) return;
        try {
          controller.enqueue(new Uint8Array(chunk));
        } catch {
          safeKillProc(proc);
          closeOnce();
        }
      });
      proc.stdout?.on('error', () => {
        closeOnce();
      });
      proc.on('error', () => {
        closeOnce();
      });
      proc.on('close', () => {
        closeOnce();
      });
    },
    cancel() {
      params.signal?.removeEventListener('abort', onAbort);
      safeKillProc(proc);
      cleanupProc();
    },
  });
}

/**
 * Extracts a scaled JPEG cover thumbnail and duration using bundled FFmpeg.
 */
export async function extractVideoThumbnailFfmpeg(
  filePath: string,
): Promise<{ base64Jpeg: string | null; durationSec: number }> {
  const probe = await probeMedia(filePath);
  const durationSec = probe.durationSec;
  const seekSec =
    durationSec > 10 ? Math.min(durationSec * 0.12, 30) : Math.max(0, durationSec * 0.25);

  const args: string[] = ['-hide_banner', '-loglevel', 'error'];
  if (seekSec > 0.2) {
    args.push('-ss', seekSec.toFixed(2));
  }
  args.push(
    '-i',
    filePath,
    '-frames:v',
    '1',
    '-vf',
    "scale='min(640,iw)':-2",
    '-q:v',
    '4',
    '-f',
    'image2pipe',
    '-vcodec',
    'mjpeg',
    'pipe:1',
  );

  const { stdout } = await runFfmpegCapture(args, 10000);
  if (stdout.length > 100 && stdout[0] === 0xff && stdout[1] === 0xd8) {
    return {
      base64Jpeg: `data:image/jpeg;base64,${stdout.toString('base64')}`,
      durationSec,
    };
  }
  return { base64Jpeg: null, durationSec };
}

/**
 * Extracts the first text subtitle track (SRT/ASS/SSA/VTT) to WebVTT via FFmpeg.
 */
export async function extractEmbeddedSubtitleVtt(
  filePath: string,
): Promise<SubtitleResult | null> {
  const probe = await probeMedia(filePath);
  if (!probe.hasTextSubtitle || probe.firstTextSubtitleIndex === null) {
    return null;
  }

  const { stdout } = await runFfmpegCapture(
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      filePath,
      '-map',
      `0:s:${probe.firstTextSubtitleIndex}`,
      '-f',
      'webvtt',
      'pipe:1',
    ],
    12000,
  );

  const text = stdout.toString('utf8').replace(/^\uFEFF/, '');
  if (!text.includes('WEBVTT')) {
    return null;
  }

  return {
    filePath,
    label: '内嵌字幕',
    vttContent: text,
  };
}
