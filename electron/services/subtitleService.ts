import fs from 'node:fs';
import path from 'node:path';
import { decodeBufferAuto } from './lyricsResolver';
import { SubtitleResult } from '../shared/types';

/**
 * Converts SubRip (.srt) text into WebVTT (.vtt) text for HTML5 <track>.
 */
export function srtToVtt(srtText: string): string {
  const normalized = srtText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const converted = normalized
    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2')
    .replace(/(\d{2}:\d{2}),(\d{3})/g, '00:$1.$2');
  return `WEBVTT\n\n${converted.trim()}\n`;
}

export function loadSubtitleFromFile(filePath: string): SubtitleResult | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const ext = path.extname(filePath).toLowerCase();
    const raw = decodeBufferAuto(fs.readFileSync(filePath));
    const vttContent = ext === '.srt' ? srtToVtt(raw) : raw.replace(/^\uFEFF/, '');
    return {
      filePath,
      label: path.basename(filePath),
      vttContent,
    };
  } catch {
    return null;
  }
}

export function findSidecarSubtitle(videoPath: string): SubtitleResult | null {
  const parsed = path.parse(videoPath);
  const candidates = [
    path.join(parsed.dir, `${parsed.name}.vtt`),
    path.join(parsed.dir, `${parsed.name}.srt`),
    path.join(parsed.dir, `${parsed.name}.VTT`),
    path.join(parsed.dir, `${parsed.name}.SRT`),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      const loaded = loadSubtitleFromFile(candidate);
      if (loaded) return loaded;
    }
  }
  return null;
}
