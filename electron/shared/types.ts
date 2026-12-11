export type MediaKind = 'audio' | 'video';

export type ThemeMode = 'dark' | 'light' | 'system';
export type GlassMode = 'liquid' | 'lite';
export type RepeatMode = 'off' | 'all' | 'one';
export type BackgroundMode = 'solid' | 'gemini-mesh' | 'custom-palette';
export type GeminiColorSource = 'gemini' | 'cover';
export type CustomBlendStyle = 'solid' | 'gradient' | 'mesh' | 'image';

export interface CustomPaletteConfig {
  baseHex: string;
  secondaryHex: string;
  accentHex: string;
  blendStyle: CustomBlendStyle;
  intensity: number;
  backgroundImageHash?: string;
  imageBlur: number;
  imageDim: number;
}

export interface LibraryRoot {
  id: string;
  path: string;
  label: string;
  pinned?: boolean;
  addedAt: number;
}

export interface MediaItem {
  id: string;
  path: string;
  kind: MediaKind;
  fileName: string;
  dirPath: string;
  ext: string;
  size: number;
  mtimeMs: number;
  durationSec: number;
  title: string;
  artist: string;
  album: string;
  trackNo?: number;
  coverHash?: string;
  hasEmbeddedLyrics?: boolean;
}

export interface FolderEntry {
  name: string;
  path: string;
  itemCount: number;
}

export interface BreadcrumbSegment {
  label: string;
  path: string;
}

export interface FolderEntriesResult {
  dirPath: string;
  rootPath: string | null;
  breadcrumbs: BreadcrumbSegment[];
  folders: FolderEntry[];
  items: MediaItem[];
}

export type LyricsSource = 'custom' | 'embedded' | 'sidecar' | 'none';

export interface LyricsResult {
  trackId: string;
  source: LyricsSource;
  rawText: string | null;
  filePath?: string;
}

export interface SubtitleResult {
  filePath: string;
  label: string;
  vttContent: string;
}

export type MediaPlaybackStrategy = 'direct' | 'remux-audio' | 'transcode';

export interface MediaProbeResult {
  durationSec: number;
  videoCodec: string | null;
  audioCodec: string | null;
  hasTextSubtitle: boolean;
  strategy: MediaPlaybackStrategy;
}

export interface Playlist {
  id: string;
  name: string;
  itemIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface AppSettings {
  schemaVersion: number;
  theme: ThemeMode;
  glassMode: GlassMode;
  backgroundMode: BackgroundMode;
  solidAccentHex: string;
  geminiColorSource: GeminiColorSource;
  customPalette: CustomPaletteConfig;
  libraryRoots: LibraryRoot[];
  sidebarCollapsed: boolean;
  showMiniLyricsInBar: boolean;
  lastCompactPosition?: { x: number; y: number };
  eqPreset: string;
  eqBands: number[];
}

export interface PlaybackPersistedState {
  schemaVersion: number;
  recentIds: string[];
  favorites: string[];
  resumePositions: Record<string, number>;
  lyricOffsetsMs: Record<string, number>;
  customLyricBindings: Record<string, string>;
  lastVolume: number;
  lastMuted: boolean;
  repeatMode: RepeatMode;
  shuffle: boolean;
  totalPlayCount: number;
  totalListenSec: number;
  lastQueueIds: string[];
  lastTrackId: string | null;
  lastPositionSec: number;
}

export interface LibrarySnapshot {
  roots: LibraryRoot[];
  tracks: MediaItem[];
}

export interface ScanProgress {
  scanning: boolean;
  processed: number;
  total: number;
  currentDir?: string;
}

export interface CacheStats {
  coverCount: number;
  totalBytes: number;
  cacheDir: string;
}

export interface StoreBundle {
  settings: AppSettings;
  playlists: Playlist[];
  playbackState: PlaybackPersistedState;
}
