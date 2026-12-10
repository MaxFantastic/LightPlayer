export interface FramePatternStats {
  valid: boolean;
  score: number;
  lumaStd: number;
  colorStd: number;
  edgeEnergy: number;
}

/**
 * Evaluates an RGBA pixel buffer to distinguish real patterned/textured frames
 * from pure black, pure white, or solid single-color intro frames.
 */
export function isValidPatternFrame(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): FramePatternStats {
  const count = width * height;
  if (count <= 0 || rgba.length < count * 4) {
    return { valid: false, score: 0, lumaStd: 0, colorStd: 0, edgeEnergy: 0 };
  }

  let sumLuma = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;

  for (let i = 0; i < count; i++) {
    const off = i * 4;
    const r = rgba[off];
    const g = rgba[off + 1];
    const b = rgba[off + 2];
    sumR += r;
    sumG += g;
    sumB += b;
    sumLuma += 0.299 * r + 0.587 * g + 0.114 * b;
  }

  const meanLuma = sumLuma / count;
  const meanR = sumR / count;
  const meanG = sumG / count;
  const meanB = sumB / count;

  let varLuma = 0;
  let varColor = 0;
  let edgeSum = 0;
  let edgeCount = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const off = idx * 4;
      const r = rgba[off];
      const g = rgba[off + 1];
      const b = rgba[off + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;

      const dl = luma - meanLuma;
      varLuma += dl * dl;
      varColor +=
        ((r - meanR) * (r - meanR) + (g - meanG) * (g - meanG) + (b - meanB) * (b - meanB)) / 3;

      if (x + 1 < width) {
        const roff = (idx + 1) * 4;
        const rl = 0.299 * rgba[roff] + 0.587 * rgba[roff + 1] + 0.114 * rgba[roff + 2];
        edgeSum += Math.abs(luma - rl);
        edgeCount += 1;
      }
      if (y + 1 < height) {
        const boff = (idx + width) * 4;
        const bl = 0.299 * rgba[boff] + 0.587 * rgba[boff + 1] + 0.114 * rgba[boff + 2];
        edgeSum += Math.abs(luma - bl);
        edgeCount += 1;
      }
    }
  }

  const lumaStd = Math.sqrt(varLuma / count);
  const colorStd = Math.sqrt(varColor / count);
  const edgeEnergy = edgeCount > 0 ? edgeSum / edgeCount : 0;
  const score = lumaStd + colorStd * 0.6 + edgeEnergy * 2.0;

  // Reject uniform black/white/solid frames; accept first frame with genuine contrast or edges
  const valid = lumaStd >= 14 || colorStd >= 16 || edgeEnergy >= 5.0;
  return { valid, score, lumaStd, colorStd, edgeEnergy };
}

function waitForEvent(target: EventTarget, eventName: string, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      target.removeEventListener(eventName, onOk);
      target.removeEventListener('error', onErr);
      reject(new Error(`Timeout waiting for ${eventName}`));
    }, timeoutMs);

    const onOk = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      target.removeEventListener(eventName, onOk);
      target.removeEventListener('error', onErr);
      resolve();
    };

    const onErr = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      target.removeEventListener(eventName, onOk);
      target.removeEventListener('error', onErr);
      reject(new Error(`Media error before ${eventName}`));
    };

    target.addEventListener(eventName, onOk, { once: true });
    target.addEventListener('error', onErr, { once: true });
  });
}

function captureVideoJpegBase64(video: HTMLVideoElement): string | null {
  const vw = video.videoWidth || 480;
  const vh = video.videoHeight || 270;
  if (vw <= 0 || vh <= 0) return null;

  const targetW = Math.min(480, vw);
  const targetH = Math.max(1, Math.round((vh / vw) * targetW));
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(video, 0, 0, targetW, targetH);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
  const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
  return base64.length > 100 ? base64 : null;
}

function nextPaintFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

export interface ExtractedVideoInfo {
  base64Jpeg: string | null;
  durationSec: number;
}

/**
 * Quickly probes video duration only (waits for loadedmetadata) for videos
 * that already have cached covers but are missing durationSec.
 */
export async function probeVideoDurationOnly(videoUrl: string): Promise<number> {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'metadata';
  video.crossOrigin = 'anonymous';
  try {
    video.src = videoUrl;
    video.load();
    await waitForEvent(video, 'loadedmetadata', 6000);
    return Number.isFinite(video.duration) && video.duration > 0
      ? Math.round(video.duration * 10) / 10
      : 0;
  } catch {
    return 0;
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
  }
}

/**
 * Scans ascending timestamps on an offscreen <video> element and returns a base64 JPEG
 * of the first valid non-solid-color / patterned frame (falling back to highest-scoring frame),
 * along with the video's true duration in seconds.
 */
export async function extractFirstValidVideoFrame(videoUrl: string): Promise<ExtractedVideoInfo> {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';

  let durationSec = 0;

  try {
    video.src = videoUrl;
    video.load();
    await waitForEvent(video, 'loadeddata', 10000);

    const rawDuration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    durationSec = rawDuration > 0 ? Math.round(rawDuration * 10) / 10 : 0;
    const duration = rawDuration > 0 ? rawDuration : 10;
    const minT = Math.min(0.05, duration * 0.02);
    const maxT = Math.max(minT, duration - 0.1);

    const rawProbes = [
      0.1,
      0.5,
      1.0,
      1.8,
      2.8,
      4.2,
      6.0,
      9.0,
      13.0,
      Math.min(duration * 0.15, 20),
      duration * 0.25,
    ];
    const probes = Array.from(
      new Set(
        rawProbes.map((t) => Number(Math.max(minT, Math.min(maxT, t)).toFixed(2))),
      ),
    ).sort((a, b) => a - b);

    const sampleW = 64;
    const sampleH = 36;
    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = sampleW;
    sampleCanvas.height = sampleH;
    const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    if (!sampleCtx) return { base64Jpeg: null, durationSec };

    let bestScore = -1;
    let bestTime = probes[0] ?? 0.1;

    for (const t of probes) {
      if (Math.abs(video.currentTime - t) > 0.02) {
        video.currentTime = t;
        await waitForEvent(video, 'seeked', 3200);
      }
      await nextPaintFrame();
      sampleCtx.drawImage(video, 0, 0, sampleW, sampleH);
      const imgData = sampleCtx.getImageData(0, 0, sampleW, sampleH);
      const stats = isValidPatternFrame(imgData.data, sampleW, sampleH);

      if (stats.score > bestScore) {
        bestScore = stats.score;
        bestTime = t;
      }

      if (stats.valid) {
        return { base64Jpeg: captureVideoJpegBase64(video), durationSec };
      }
    }

    // Fallback to highest-scoring probe frame if all were ultra-minimalist
    if (Math.abs(video.currentTime - bestTime) > 0.05) {
      video.currentTime = bestTime;
      await waitForEvent(video, 'seeked', 3200);
      await nextPaintFrame();
    }
    return { base64Jpeg: captureVideoJpegBase64(video), durationSec };
  } catch {
    return { base64Jpeg: null, durationSec };
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
  }
}
