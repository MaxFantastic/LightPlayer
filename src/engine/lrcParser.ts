export interface LyricLine {
  timeMs: number;
  text: string;
  translation?: string;
}

export interface ParsedLyrics {
  synced: boolean;
  lines: LyricLine[];
}

const TIMESTAMP_REGEX = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const METADATA_TAG_REGEX = /^\[(ti|ar|al|by|offset|re|ve):.*\]$/i;

export function parseLrc(rawText: string | null | undefined): ParsedLyrics {
  if (!rawText || !rawText.trim()) {
    return { synced: false, lines: [] };
  }

  const normalized = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawLines = normalized.split('\n');

  const timedEntries: { timeMs: number; text: string }[] = [];
  const plainEntries: string[] = [];

  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (METADATA_TAG_REGEX.test(trimmed)) continue;

    TIMESTAMP_REGEX.lastIndex = 0;
    const matches = [...trimmed.matchAll(TIMESTAMP_REGEX)];
    if (matches.length === 0) {
      plainEntries.push(trimmed);
      continue;
    }

    const lyricBody = trimmed.replace(TIMESTAMP_REGEX, '').trim();
    if (!lyricBody) continue;

    for (const match of matches) {
      const mins = Number(match[1]);
      const secs = Number(match[2]);
      const fracRaw = match[3] ?? '0';
      const fracMs =
        fracRaw.length === 1
          ? Number(fracRaw) * 100
          : fracRaw.length === 2
            ? Number(fracRaw) * 10
            : Number(fracRaw.slice(0, 3));
      const timeMs = mins * 60_000 + secs * 1000 + fracMs;
      timedEntries.push({ timeMs, text: lyricBody });
    }
  }

  if (timedEntries.length === 0) {
    return {
      synced: false,
      lines: plainEntries.map((text, idx) => ({ timeMs: idx * 1000, text })),
    };
  }

  // Sort stably by timestamp and merge identical timestamps as bilingual line + translation
  timedEntries.sort((a, b) => a.timeMs - b.timeMs);

  const merged: LyricLine[] = [];
  for (const entry of timedEntries) {
    const prev = merged[merged.length - 1];
    if (prev && Math.abs(prev.timeMs - entry.timeMs) <= 20 && entry.text !== prev.text) {
      if (!prev.translation) {
        prev.translation = entry.text;
      } else {
        prev.translation = `${prev.translation} / ${entry.text}`;
      }
    } else if (!prev || Math.abs(prev.timeMs - entry.timeMs) > 20 || entry.text !== prev.text) {
      merged.push({ timeMs: entry.timeMs, text: entry.text });
    }
  }

  return { synced: true, lines: merged };
}

export function findActiveLyricIndex(lines: LyricLine[], currentTimeMs: number): number {
  if (lines.length === 0) return -1;
  let lo = 0;
  let hi = lines.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].timeMs <= currentTimeMs) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans;
}
