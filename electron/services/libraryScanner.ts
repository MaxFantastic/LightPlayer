import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseFile } from 'music-metadata';
import {
  BreadcrumbSegment,
  FolderEntriesResult,
  FolderEntry,
  LibraryRoot,
  MediaItem,
  MediaKind,
  ScanProgress,
} from '../shared/types';

export const AUDIO_EXTENSIONS = new Set([
  '.mp3',
  '.flac',
  '.wav',
  '.m4a',
  '.aac',
  '.ogg',
  '.opus',
]);

export const VIDEO_EXTENSIONS = new Set([
  '.mp4',
  '.mkv',
  '.webm',
  '.mov',
  '.m4v',
]);

const COVER_FILENAMES = [
  'cover.jpg',
  'cover.jpeg',
  'cover.png',
  'folder.jpg',
  'folder.png',
  'front.jpg',
  'front.png',
  'album.jpg',
];

export function getMediaKind(ext: string): MediaKind | null {
  const lower = ext.toLowerCase();
  if (AUDIO_EXTENSIONS.has(lower)) return 'audio';
  if (VIDEO_EXTENSIONS.has(lower)) return 'video';
  return null;
}

export function createStableId(filePath: string): string {
  const normalized =
    process.platform === 'win32'
      ? path.resolve(filePath).toLowerCase()
      : path.resolve(filePath);
  return crypto.createHash('sha1').update(normalized).digest('hex').slice(0, 16);
}

function getImageExt(mime?: string): string {
  if (!mime) return '.jpg';
  const lower = mime.toLowerCase();
  if (lower.includes('png')) return '.png';
  if (lower.includes('webp')) return '.webp';
  return '.jpg';
}

function cacheCoverBuffer(buf: Buffer, mime: string | undefined, coverCacheDir: string): string {
  fs.mkdirSync(coverCacheDir, { recursive: true });
  const hash = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 20);
  const ext = getImageExt(mime);
  const fileName = `${hash}${ext}`;
  const outPath = path.join(coverCacheDir, fileName);
  if (!fs.existsSync(outPath)) {
    fs.writeFileSync(outPath, buf);
  }
  return fileName;
}

function findFolderCover(dirPath: string, coverCacheDir: string): string | undefined {
  for (const name of COVER_FILENAMES) {
    const candidate = path.join(dirPath, name);
    if (fs.existsSync(candidate)) {
      try {
        const buf = fs.readFileSync(candidate);
        const ext = path.extname(candidate).toLowerCase();
        const mime = ext === '.png' ? 'image/png' : 'image/jpeg';
        return cacheCoverBuffer(buf, mime, coverCacheDir);
      } catch {
        // ignore unreadable cover image
      }
    }
  }
  return undefined;
}

export class LibraryScanner {
  private readonly coverCacheDir: string;
  private scanning = false;

  constructor(coverCacheDir: string) {
    this.coverCacheDir = coverCacheDir;
  }

  isScanning(): boolean {
    return this.scanning;
  }

  async inspectFile(filePath: string, stat?: fs.Stats): Promise<MediaItem | null> {
    const resolved = path.resolve(filePath);
    const ext = path.extname(resolved).toLowerCase();
    const kind = getMediaKind(ext);
    if (!kind) return null;

    const fileStat = stat ?? fs.statSync(resolved);
    if (!fileStat.isFile()) return null;

    const parsedPath = path.parse(resolved);
    const baseItem: MediaItem = {
      id: createStableId(resolved),
      path: resolved,
      kind,
      fileName: parsedPath.base,
      dirPath: parsedPath.dir,
      ext,
      size: fileStat.size,
      mtimeMs: Math.trunc(fileStat.mtimeMs),
      durationSec: 0,
      title: parsedPath.name,
      artist: kind === 'audio' ? '未知艺术家' : '本地视频',
      album: kind === 'audio' ? parsedPath.dir.split(path.sep).pop() || '未知专辑' : '视频库',
    };

    if (kind === 'audio') {
      try {
        const meta = await parseFile(resolved, { duration: true });
        const { common, format } = meta;
        baseItem.durationSec = Number.isFinite(format.duration) ? Math.round((format.duration ?? 0) * 10) / 10 : 0;
        if (common.title?.trim()) baseItem.title = common.title.trim();
        if (common.artist?.trim()) baseItem.artist = common.artist.trim();
        if (common.album?.trim()) baseItem.album = common.album.trim();
        if (common.track?.no) baseItem.trackNo = common.track.no;

        if (Array.isArray(common.picture) && common.picture.length > 0) {
          const pic = common.picture[0];
          baseItem.coverHash = cacheCoverBuffer(Buffer.from(pic.data), pic.format, this.coverCacheDir);
        } else {
          baseItem.coverHash = findFolderCover(parsedPath.dir, this.coverCacheDir);
        }

        const hasCommonLyrics = Array.isArray(common.lyrics) && common.lyrics.length > 0;
        baseItem.hasEmbeddedLyrics = hasCommonLyrics;
      } catch {
        baseItem.coverHash = findFolderCover(parsedPath.dir, this.coverCacheDir);
      }
    }

    return baseItem;
  }

  private collectFilesInDir(rootDir: string): { path: string; stat: fs.Stats }[] {
    const results: { path: string; stat: fs.Stats }[] = [];
    const stack: string[] = [path.resolve(rootDir)];

    while (stack.length > 0) {
      const current = stack.pop()!;
      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(current, { withFileTypes: true });
      } catch {
        continue;
      }

      for (const entry of entries) {
        if (entry.name.startsWith('.') || entry.name === 'System Volume Information' || entry.name === '$RECYCLE.BIN') {
          continue;
        }
        const fullPath = path.join(current, entry.name);
        if (entry.isDirectory()) {
          stack.push(fullPath);
        } else if (entry.isFile()) {
          const ext = path.extname(entry.name).toLowerCase();
          if (getMediaKind(ext)) {
            try {
              const stat = fs.statSync(fullPath);
              results.push({ path: fullPath, stat });
            } catch {
              // skip inaccessible file
            }
          }
        }
      }
    }
    return results;
  }

  async scanRoots(
    roots: LibraryRoot[],
    existingTracks: MediaItem[],
    onProgress?: (progress: ScanProgress) => void,
  ): Promise<MediaItem[]> {
    if (this.scanning) return existingTracks;
    this.scanning = true;

    try {
      const existingByPath = new Map<string, MediaItem>();
      for (const item of existingTracks) {
        const key = process.platform === 'win32' ? item.path.toLowerCase() : item.path;
        existingByPath.set(key, item);
      }

      const discovered: { path: string; stat: fs.Stats }[] = [];
      const seenPaths = new Set<string>();

      for (const root of roots) {
        if (!fs.existsSync(root.path)) continue;
        const files = this.collectFilesInDir(root.path);
        for (const f of files) {
          const key = process.platform === 'win32' ? f.path.toLowerCase() : f.path;
          if (!seenPaths.has(key)) {
            seenPaths.add(key);
            discovered.push(f);
          }
        }
      }

      const total = discovered.length;
      const nextTracks: MediaItem[] = [];
      onProgress?.({ scanning: true, processed: 0, total });

      for (let i = 0; i < discovered.length; i++) {
        const { path: filePath, stat } = discovered[i];
        const key = process.platform === 'win32' ? filePath.toLowerCase() : filePath;
        const prev = existingByPath.get(key);
        const mtime = Math.trunc(stat.mtimeMs);

        if (prev && prev.mtimeMs === mtime && prev.size === stat.size) {
          // Verify cached cover still exists on disk if referenced
          if (!prev.coverHash || fs.existsSync(path.join(this.coverCacheDir, prev.coverHash))) {
            nextTracks.push(prev);
          } else {
            const refreshed = await this.inspectFile(filePath, stat);
            if (refreshed) nextTracks.push(refreshed);
          }
        } else {
          const inspected = await this.inspectFile(filePath, stat);
          if (inspected) nextTracks.push(inspected);
        }

        if (i % 15 === 0 || i === discovered.length - 1) {
          onProgress?.({
            scanning: true,
            processed: i + 1,
            total,
            currentDir: path.dirname(filePath),
          });
        }
      }

      onProgress?.({ scanning: false, processed: total, total });
      return nextTracks;
    } finally {
      this.scanning = false;
    }
  }

  async listFolderEntries(params: {
    dirPath: string;
    flatten: boolean;
    roots: LibraryRoot[];
    cachedTracks: MediaItem[];
  }): Promise<FolderEntriesResult> {
    const resolvedDir = path.resolve(params.dirPath);
    const normTarget = process.platform === 'win32' ? resolvedDir.toLowerCase() : resolvedDir;

    // Match owning root for crisp breadcrumbs
    let matchedRoot: LibraryRoot | null = null;
    for (const r of params.roots) {
      const rNorm = process.platform === 'win32' ? path.resolve(r.path).toLowerCase() : path.resolve(r.path);
      if (normTarget === rNorm || normTarget.startsWith(rNorm.endsWith(path.sep) ? rNorm : rNorm + path.sep)) {
        if (!matchedRoot || r.path.length > matchedRoot.path.length) {
          matchedRoot = r;
        }
      }
    }

    const breadcrumbs: BreadcrumbSegment[] = [];
    if (matchedRoot) {
      const rootResolved = path.resolve(matchedRoot.path);
      breadcrumbs.push({ label: matchedRoot.label, path: rootResolved });
      const rel = path.relative(rootResolved, resolvedDir);
      if (rel && !rel.startsWith('..')) {
        let acc = rootResolved;
        for (const seg of rel.split(path.sep).filter(Boolean)) {
          acc = path.join(acc, seg);
          breadcrumbs.push({ label: seg, path: acc });
        }
      }
    } else {
      const parsed = path.parse(resolvedDir);
      breadcrumbs.push({ label: parsed.root || '/', path: parsed.root || '/' });
      const rel = path.relative(parsed.root, resolvedDir);
      let acc = parsed.root;
      for (const seg of rel.split(path.sep).filter(Boolean)) {
        acc = path.join(acc, seg);
        breadcrumbs.push({ label: seg, path: acc });
      }
    }

    const trackByPath = new Map<string, MediaItem>();
    for (const t of params.cachedTracks) {
      const key = process.platform === 'win32' ? t.path.toLowerCase() : t.path;
      trackByPath.set(key, t);
    }

    const folders: FolderEntry[] = [];
    const items: MediaItem[] = [];

    if (!fs.existsSync(resolvedDir)) {
      return {
        dirPath: resolvedDir,
        rootPath: matchedRoot?.path ?? null,
        breadcrumbs,
        folders,
        items,
      };
    }

    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(resolvedDir, { withFileTypes: true });
    } catch {
      entries = [];
    }

    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const fullPath = path.join(resolvedDir, entry.name);
      if (entry.isDirectory()) {
        // Count immediate media or subfolders quickly from cache + quick dirent
        const normSub = process.platform === 'win32' ? fullPath.toLowerCase() : fullPath;
        const prefix = normSub.endsWith(path.sep) ? normSub : normSub + path.sep;
        let cachedCount = 0;
        for (const t of params.cachedTracks) {
          const tp = process.platform === 'win32' ? t.path.toLowerCase() : t.path;
          if (tp.startsWith(prefix)) cachedCount += 1;
        }
        folders.push({
          name: entry.name,
          path: fullPath,
          itemCount: cachedCount,
        });
      } else if (entry.isFile() && !params.flatten) {
        const ext = path.extname(entry.name).toLowerCase();
        if (getMediaKind(ext)) {
          const key = process.platform === 'win32' ? fullPath.toLowerCase() : fullPath;
          const cached = trackByPath.get(key);
          if (cached) {
            items.push(cached);
          } else {
            const inspected = await this.inspectFile(fullPath);
            if (inspected) items.push(inspected);
          }
        }
      }
    }

    if (params.flatten) {
      const normPrefix = normTarget.endsWith(path.sep) ? normTarget : normTarget + path.sep;
      for (const t of params.cachedTracks) {
        const tp = process.platform === 'win32' ? t.path.toLowerCase() : t.path;
        if (tp.startsWith(normPrefix)) {
          items.push(t);
        }
      }
    }

    folders.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
    return {
      dirPath: resolvedDir,
      rootPath: matchedRoot?.path ?? null,
      breadcrumbs,
      folders,
      items,
    };
  }
}
