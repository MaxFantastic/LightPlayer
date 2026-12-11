import type { LightPlayerAPI } from '../electron/preload';

export type {
  AppSettings,
  BackgroundMode,
  BreadcrumbSegment,
  CacheStats,
  CustomBlendStyle,
  CustomPaletteConfig,
  FolderEntriesResult,
  FolderEntry,
  GeminiColorSource,
  GlassMode,
  LibraryRoot,
  LibrarySnapshot,
  LyricsResult,
  LyricsSource,
  MediaItem,
  MediaKind,
  MediaPlaybackStrategy,
  MediaProbeResult,
  PlaybackPersistedState,
  Playlist,
  RepeatMode,
  ScanProgress,
  StoreBundle,
  SubtitleResult,
  ThemeMode,
} from '../electron/shared/types';

export type NavView =
  | 'home'
  | 'recent'
  | 'search'
  | 'music'
  | 'videos'
  | 'folders'
  | 'playlists'
  | 'now-playing'
  | 'settings';

declare global {
  interface Window {
    lightPlayer: LightPlayerAPI;
  }
}
