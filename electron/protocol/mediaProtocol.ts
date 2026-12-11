import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { protocol } from 'electron';
import { createTranscodeStream } from '../services/ffmpegService';

const MIME_MAP: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.flac': 'audio/flac',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/opus',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mkv': 'video/x-matroska',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
  '.avif': 'image/avif',
};

export function registerMediaScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: 'lp-media',
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        stream: true,
        corsEnabled: true,
      },
    },
  ]);
}

function isPathInside(parentPath: string, childPath: string): boolean {
  const resolvedParent = path.resolve(parentPath);
  const resolvedChild = path.resolve(childPath);
  const normParent = process.platform === 'win32' ? resolvedParent.toLowerCase() : resolvedParent;
  const normChild = process.platform === 'win32' ? resolvedChild.toLowerCase() : resolvedChild;
  if (normChild === normParent) return true;
  const parentWithSep = normParent.endsWith(path.sep) ? normParent : normParent + path.sep;
  return normChild.startsWith(parentWithSep);
}

function isPathAuthorized(
  targetPath: string,
  allowedRoots: string[],
  tempAllowedPaths: Set<string>,
  coverDir: string,
): boolean {
  const resolved = path.resolve(targetPath);
  const normTarget = process.platform === 'win32' ? resolved.toLowerCase() : resolved;

  for (const tempPath of tempAllowedPaths) {
    const normTemp = process.platform === 'win32' ? path.resolve(tempPath).toLowerCase() : path.resolve(tempPath);
    if (normTemp === normTarget) return true;
  }

  if (isPathInside(coverDir, resolved)) return true;

  for (const root of allowedRoots) {
    if (isPathInside(root, resolved)) return true;
  }

  return false;
}

function createSafeNodeWebStream(filePath: string, opts?: { start?: number; end?: number }): ReadableStream<Uint8Array> {
  const nodeStream = fs.createReadStream(filePath, opts);
  // Prevent unhandled stream errors if the media element aborts a range request mid-seek
  nodeStream.on('error', () => {
    nodeStream.destroy();
  });
  return Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
}

export function setupMediaProtocol(params: {
  getAllowedRoots: () => string[];
  getTempAllowedPaths: () => Set<string>;
  getCoverDir: () => string;
  getBackgroundsDir: () => string;
}): void {
  const { getAllowedRoots, getTempAllowedPaths, getCoverDir, getBackgroundsDir } = params;

  protocol.handle('lp-media', async (request) => {
    try {
      const url = new URL(request.url);

      if (url.hostname === 'cover' || url.hostname === 'bg') {
        const baseDir = url.hostname === 'bg' ? getBackgroundsDir() : getCoverDir();
        const fileName = path.basename(decodeURIComponent(url.pathname));
        const assetPath = path.join(baseDir, fileName);
        if (!isPathInside(baseDir, assetPath) || !fs.existsSync(assetPath)) {
          return new Response('Asset not found', { status: 404 });
        }
        const stat = fs.statSync(assetPath);
        const ext = path.extname(assetPath).toLowerCase();
        return new Response(createSafeNodeWebStream(assetPath), {
          status: 200,
          headers: {
            'Content-Type': MIME_MAP[ext] ?? 'image/jpeg',
            'Content-Length': String(stat.size),
            'Access-Control-Allow-Origin': '*',
            'Cache-Control': 'public, max-age=31536000, immutable',
          },
        });
      }

      if (url.hostname === 'transcode') {
        const rawPath = url.searchParams.get('path');
        if (!rawPath) {
          return new Response('Missing path', { status: 400 });
        }

        const resolvedPath = path.resolve(rawPath);
        if (!isPathAuthorized(resolvedPath, getAllowedRoots(), getTempAllowedPaths(), getCoverDir())) {
          return new Response('Forbidden media path', { status: 403 });
        }
        if (!fs.existsSync(resolvedPath) || !fs.statSync(resolvedPath).isFile()) {
          return new Response('Media file not found', { status: 404 });
        }

        const startSec = Math.max(0, Number(url.searchParams.get('start') ?? '0') || 0);
        const mode = url.searchParams.get('mode') === 'remux-audio' ? 'remux-audio' : 'transcode';
        const stream = createTranscodeStream({
          filePath: resolvedPath,
          startSec,
          mode,
          signal: request.signal,
        });

        return new Response(stream, {
          status: 200,
          headers: {
            'Content-Type': 'video/mp4',
            'Cache-Control': 'no-store',
            'Access-Control-Allow-Origin': '*',
          },
        });
      }

      if (url.hostname !== 'stream') {
        return new Response('Bad media host', { status: 400 });
      }

      const rawPath = url.searchParams.get('path');
      if (!rawPath) {
        return new Response('Missing path', { status: 400 });
      }

      const resolvedPath = path.resolve(rawPath);
      if (!isPathAuthorized(resolvedPath, getAllowedRoots(), getTempAllowedPaths(), getCoverDir())) {
        return new Response('Forbidden media path', { status: 403 });
      }

      if (!fs.existsSync(resolvedPath)) {
        return new Response('Media file not found', { status: 404 });
      }

      const stat = fs.statSync(resolvedPath);
      if (!stat.isFile()) {
        return new Response('Not a file', { status: 400 });
      }

      const totalSize = stat.size;
      const ext = path.extname(resolvedPath).toLowerCase();
      const contentType = MIME_MAP[ext] ?? 'application/octet-stream';
      const rangeHeader = request.headers.get('range');

      if (rangeHeader) {
        const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
        if (!match) {
          return new Response('Invalid Range', {
            status: 416,
            headers: { 'Content-Range': `bytes */${totalSize}` },
          });
        }

        const start = match[1] ? Number(match[1]) : Math.max(0, totalSize - Number(match[2]));
        const end = match[2] && match[1] ? Math.min(Number(match[2]), totalSize - 1) : totalSize - 1;

        if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= totalSize) {
          return new Response('Range Not Satisfiable', {
            status: 416,
            headers: { 'Content-Range': `bytes */${totalSize}` },
          });
        }

        const chunkSize = end - start + 1;
        return new Response(createSafeNodeWebStream(resolvedPath, { start, end }), {
          status: 206,
          headers: {
            'Content-Type': contentType,
            'Content-Length': String(chunkSize),
            'Content-Range': `bytes ${start}-${end}/${totalSize}`,
            'Accept-Ranges': 'bytes',
            'Access-Control-Allow-Origin': '*',
          },
        });
      }

      return new Response(createSafeNodeWebStream(resolvedPath), {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Content-Length': String(totalSize),
          'Accept-Ranges': 'bytes',
          'Access-Control-Allow-Origin': '*',
        },
      });
    } catch {
      return new Response('Internal media error', { status: 500 });
    }
  });
}
