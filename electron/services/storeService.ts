import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  AppSettings,
  CacheStats,
  MediaItem,
  PlaybackPersistedState,
  Playlist,
} from '../shared/types';

interface LibraryIndexFile {
  schemaVersion: number;
  tracks: MediaItem[];
}

interface PlaylistsFile {
  schemaVersion: number;
  playlists: Playlist[];
}

const SCHEMA_VERSION = 1;
const LIBRARY_SCHEMA_VERSION = 2;

export const DEFAULT_SETTINGS: AppSettings = {
  schemaVersion: SCHEMA_VERSION,
  theme: 'dark',
  glassMode: 'liquid',
  backgroundMode: 'gemini-mesh',
  solidAccentHex: '#ec4141',
  geminiColorSource: 'gemini',
  customPalette: {
    baseHex: '#121829',
    secondaryHex: '#5b3cc4',
    accentHex: '#3b82f6',
    blendStyle: 'mesh',
    intensity: 68,
    imageBlur: 12,
    imageDim: 42,
  },
  libraryRoots: [],
  sidebarCollapsed: false,
  showMiniLyricsInBar: true,
  eqPreset: 'flat',
  eqBands: [0, 0, 0, 0, 0],
};

export const DEFAULT_PLAYBACK_STATE: PlaybackPersistedState = {
  schemaVersion: SCHEMA_VERSION,
  recentIds: [],
  favorites: [],
  resumePositions: {},
  lyricOffsetsMs: {},
  customLyricBindings: {},
  lastVolume: 0.85,
  lastMuted: false,
  repeatMode: 'off',
  shuffle: false,
  totalPlayCount: 0,
  totalListenSec: 0,
  lastQueueIds: [],
  lastTrackId: null,
  lastPositionSec: 0,
};

export class StoreService {
  private readonly dataDir: string;
  private readonly coverCacheDir: string;
  private readonly backgroundsDir: string;
  private readonly settingsPath: string;
  private readonly libraryIndexPath: string;
  private readonly playlistsPath: string;
  private readonly playbackStatePath: string;

  constructor(userDataDir: string) {
    this.dataDir = path.join(userDataDir, 'data');
    // Keep away from Chromium's own userData/Cache directory on case-insensitive Windows FS
    this.coverCacheDir = path.join(userDataDir, 'lp-assets', 'covers');
    this.backgroundsDir = path.join(userDataDir, 'lp-assets', 'backgrounds');
    this.settingsPath = path.join(this.dataDir, 'settings.json');
    this.libraryIndexPath = path.join(this.dataDir, 'library-index.json');
    this.playlistsPath = path.join(this.dataDir, 'playlists.json');
    this.playbackStatePath = path.join(this.dataDir, 'playback-state.json');

    fs.mkdirSync(this.dataDir, { recursive: true });
    fs.mkdirSync(this.coverCacheDir, { recursive: true });
    fs.mkdirSync(this.backgroundsDir, { recursive: true });
  }

  getCoverCacheDir(): string {
    return this.coverCacheDir;
  }

  getBackgroundsDir(): string {
    return this.backgroundsDir;
  }

  private readJsonSafe<T>(filePath: string, fallback: T): T {
    try {
      if (!fs.existsSync(filePath)) return fallback;
      const raw = fs.readFileSync(filePath, 'utf8');
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }

  private writeJsonAtomic(filePath: string, data: unknown): void {
    const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmpPath, filePath);
  }

  getSettings(): AppSettings {
    const parsed = this.readJsonSafe<Partial<AppSettings>>(this.settingsPath, {});
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      schemaVersion: SCHEMA_VERSION,
      customPalette: {
        ...DEFAULT_SETTINGS.customPalette,
        ...(parsed.customPalette ?? {}),
      },
      eqBands:
        Array.isArray(parsed.eqBands) && parsed.eqBands.length === 5
          ? parsed.eqBands
          : DEFAULT_SETTINGS.eqBands,
      libraryRoots: Array.isArray(parsed.libraryRoots) ? parsed.libraryRoots : [],
    };
  }

  saveSettings(settings: AppSettings): AppSettings {
    const next: AppSettings = {
      ...DEFAULT_SETTINGS,
      ...settings,
      schemaVersion: SCHEMA_VERSION,
      customPalette: {
        ...DEFAULT_SETTINGS.customPalette,
        ...(settings.customPalette ?? {}),
      },
    };
    this.writeJsonAtomic(this.settingsPath, next);
    return next;
  }

  getLibraryTracks(): MediaItem[] {
    const parsed = this.readJsonSafe<Partial<LibraryIndexFile>>(this.libraryIndexPath, {});
    if (parsed.schemaVersion !== LIBRARY_SCHEMA_VERSION) {
      return [];
    }
    return Array.isArray(parsed.tracks) ? parsed.tracks : [];
  }

  saveLibraryTracks(tracks: MediaItem[]): void {
    const payload: LibraryIndexFile = {
      schemaVersion: LIBRARY_SCHEMA_VERSION,
      tracks,
    };
    this.writeJsonAtomic(this.libraryIndexPath, payload);
  }

  getPlaylists(): Playlist[] {
    const parsed = this.readJsonSafe<Partial<PlaylistsFile>>(this.playlistsPath, {});
    return Array.isArray(parsed.playlists) ? parsed.playlists : [];
  }

  savePlaylists(playlists: Playlist[]): Playlist[] {
    const payload: PlaylistsFile = {
      schemaVersion: SCHEMA_VERSION,
      playlists,
    };
    this.writeJsonAtomic(this.playlistsPath, payload);
    return playlists;
  }

  getPlaybackState(): PlaybackPersistedState {
    const parsed = this.readJsonSafe<Partial<PlaybackPersistedState>>(this.playbackStatePath, {});
    return {
      ...DEFAULT_PLAYBACK_STATE,
      ...parsed,
      schemaVersion: SCHEMA_VERSION,
      recentIds: Array.isArray(parsed.recentIds) ? parsed.recentIds : [],
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
      resumePositions: parsed.resumePositions ?? {},
      lyricOffsetsMs: parsed.lyricOffsetsMs ?? {},
      customLyricBindings: parsed.customLyricBindings ?? {},
    };
  }

  savePlaybackState(state: PlaybackPersistedState): PlaybackPersistedState {
    const next: PlaybackPersistedState = {
      ...DEFAULT_PLAYBACK_STATE,
      ...state,
      schemaVersion: SCHEMA_VERSION,
    };
    this.writeJsonAtomic(this.playbackStatePath, next);
    return next;
  }

  getCacheStats(): CacheStats {
    let coverCount = 0;
    let totalBytes = 0;
    try {
      const entries = fs.readdirSync(this.coverCacheDir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isFile()) continue;
        coverCount += 1;
        try {
          const stat = fs.statSync(path.join(this.coverCacheDir, entry.name));
          totalBytes += stat.size;
        } catch {
          // ignore unreadable cache entry
        }
      }
    } catch {
      // ignore missing cache dir
    }
    return { coverCount, totalBytes, cacheDir: this.coverCacheDir };
  }

  clearCoverCache(): CacheStats {
    try {
      const entries = fs.readdirSync(this.coverCacheDir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isFile()) {
          fs.unlinkSync(path.join(this.coverCacheDir, entry.name));
        }
      }
    } catch {
      // ignore cleanup error
    }
    return this.getCacheStats();
  }

  saveVideoCoverFromBase64(
    trackId: string,
    base64Jpeg: string | null,
    durationSec?: number,
  ): { coverHash?: string; durationSec?: number } {
    let fileName: string | undefined;
    if (base64Jpeg) {
      const clean = base64Jpeg.replace(/^data:image\/\w+;base64,/, '');
      const buf = Buffer.from(clean, 'base64');
      const hash = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 20);
      fileName = `${hash}.jpg`;
      fs.mkdirSync(this.coverCacheDir, { recursive: true });
      const outPath = path.join(this.coverCacheDir, fileName);
      if (!fs.existsSync(outPath)) {
        fs.writeFileSync(outPath, buf);
      }
    }

    const validDuration =
      typeof durationSec === 'number' && Number.isFinite(durationSec) && durationSec > 0
        ? Math.round(durationSec * 10) / 10
        : undefined;

    const tracks = this.getLibraryTracks();
    let changed = false;
    const nextTracks = tracks.map((t) => {
      if (t.id !== trackId) return t;
      const patch: Partial<MediaItem> = {};
      if (fileName && t.coverHash !== fileName) {
        patch.coverHash = fileName;
        changed = true;
      }
      if (validDuration && (!t.durationSec || t.durationSec <= 0)) {
        patch.durationSec = validDuration;
        changed = true;
      }
      return Object.keys(patch).length > 0 ? { ...t, ...patch } : t;
    });
    if (changed) {
      this.saveLibraryTracks(nextTracks);
    }
    return { coverHash: fileName, durationSec: validDuration };
  }

  saveBackgroundImageFromFile(sourcePath: string): string {
    const resolved = path.resolve(sourcePath);
    const buf = fs.readFileSync(resolved);
    const hash = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 20);
    const rawExt = path.extname(resolved).toLowerCase();
    const ext = ['.jpg', '.jpeg', '.png', '.webp', '.bmp', '.avif'].includes(rawExt) ? rawExt : '.jpg';
    const fileName = `${hash}${ext}`;
    fs.mkdirSync(this.backgroundsDir, { recursive: true });
    const outPath = path.join(this.backgroundsDir, fileName);
    if (!fs.existsSync(outPath)) {
      fs.writeFileSync(outPath, buf);
    }
    return fileName;
  }
}
