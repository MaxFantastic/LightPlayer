import type { LightPlayerAPI } from '../electron/preload';

export type {
  AppSettings,
  BreadcrumbSegment,
  CacheStats,
  FolderEntriesResult,
  FolderEntry,
  GlassMode,
  LibraryRoot,
  LibrarySnapshot,
  LyricsResult,
  LyricsSource,
  MediaItem,
  MediaKind,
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
