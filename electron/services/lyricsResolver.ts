import fs from 'node:fs';
import path from 'node:path';
import iconv from 'iconv-lite';
import { parseFile } from 'music-metadata';
import { LyricsResult } from '../shared/types';

/**
 * Automatically decodes UTF-8 (with or without BOM), UTF-16 LE/BE,
 * and falls back cleanly to GB18030 for legacy Chinese .lrc / .srt files.
 */
export function decodeBufferAuto(buf: Buffer): string {
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    return buf.subarray(3).toString('utf8');
  }
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    return iconv.decode(buf.subarray(2), 'utf16-le');
  }
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    return iconv.decode(buf.subarray(2), 'utf16-be');
  }

  try {
    const utf8 = new TextDecoder('utf-8', { fatal: true }).decode(buf);
    return utf8;
  } catch {
    return iconv.decode(buf, 'gb18030');
  }
}

async function extractEmbeddedLyrics(filePath: string): Promise<string | null> {
  try {
    const metadata = await parseFile(filePath, { skipCovers: true });
    if (Array.isArray(metadata.common.lyrics) && metadata.common.lyrics.length > 0) {
      const joined = metadata.common.lyrics
        .map((entry) => (typeof entry === 'string' ? entry : String(entry ?? '')))
        .filter((s) => s.trim().length > 0)
        .join('\n');
      if (joined.trim().length > 0) return joined;
    }

    for (const tags of Object.values(metadata.native)) {
      for (const tag of tags) {
        const id = tag.id.toUpperCase();
        if (id === 'USLT' || id === 'LYRICS' || id === 'UNSYNCEDLYRICS' || id === '©LYR') {
          const val = tag.value as unknown;
          if (typeof val === 'string' && val.trim()) return val;
          if (val && typeof val === 'object' && 'text' in val) {
            const txt = String((val as { text?: unknown }).text ?? '');
            if (txt.trim()) return txt;
          }
        }
      }
    }
  } catch {
    // Ignore unsupported or corrupted metadata tags
  }
  return null;
}

function readLrcFile(filePath: string): string | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const buf = fs.readFileSync(filePath);
    const decoded = decodeBufferAuto(buf).trim();
    return decoded.length > 0 ? decoded : null;
  } catch {
    return null;
  }
}

export async function resolveLyricsForTrack(params: {
  trackId: string;
  trackPath: string;
  customBindingPath?: string;
}): Promise<LyricsResult> {
  const { trackId, trackPath, customBindingPath } = params;

  // Priority 1: Explicit user-bound .lrc file
  if (customBindingPath) {
    const customText = readLrcFile(customBindingPath);
    if (customText) {
      return {
        trackId,
        source: 'custom',
        rawText: customText,
        filePath: customBindingPath,
      };
    }
  }

  // Priority 2: Embedded lyrics inside audio metadata
  const embedded = await extractEmbeddedLyrics(trackPath);
  if (embedded) {
    return {
      trackId,
      source: 'embedded',
      rawText: embedded,
    };
  }

  // Priority 3: Sidecar .lrc in the same directory with the same basename
  const parsed = path.parse(trackPath);
  const candidates = [
    path.join(parsed.dir, `${parsed.name}.lrc`),
    path.join(parsed.dir, `${parsed.name}.LRC`),
  ];

  for (const candidate of candidates) {
    const text = readLrcFile(candidate);
    if (text) {
      return {
        trackId,
        source: 'sidecar',
        rawText: text,
        filePath: candidate,
      };
    }
  }

  return {
    trackId,
    source: 'none',
    rawText: null,
  };
}
