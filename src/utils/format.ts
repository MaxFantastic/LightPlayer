export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val.toFixed(val >= 10 || idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function buildMediaStreamUrl(filePath: string): string {
  return `lp-media://stream?path=${encodeURIComponent(filePath)}`;
}

export function buildTranscodeStreamUrl(
  filePath: string,
  startSec: number,
  mode: 'remux-audio' | 'transcode',
): string {
  return `lp-media://transcode?path=${encodeURIComponent(filePath)}&start=${Math.max(0, startSec).toFixed(2)}&mode=${mode}&t=${Date.now()}`;
}

export function buildCoverUrl(coverHash?: string): string | null {
  if (!coverHash) return null;
  return `lp-media://cover/${encodeURIComponent(coverHash)}`;
}

export function buildBackgroundUrl(imageHash?: string): string | null {
  if (!imageHash) return null;
  return `lp-media://bg/${encodeURIComponent(imageHash)}`;
}
