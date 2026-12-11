import { contextBridge, ipcRenderer, webUtils } from 'electron';
import {
  AppSettings,
  CacheStats,
  FolderEntriesResult,
  LibraryRoot,
  LibrarySnapshot,
  LyricsResult,
  MediaItem,
  MediaProbeResult,
  PlaybackPersistedState,
  Playlist,
  ScanProgress,
  StoreBundle,
  SubtitleResult,
} from './shared/types';

export type WindowAction =
  | { type: 'minimize' }
  | { type: 'maximizeToggle' }
  | { type: 'close' }
  | { type: 'setCompactMode'; enabled: boolean; kind?: 'audio' | 'video' }
  | { type: 'setVideoFullscreen'; enabled: boolean }
  | { type: 'toggleAlwaysOnTop' }
  | { type: 'getState' };

export interface WindowStatePayload {
  isMaximized: boolean;
  isVideoFullscreen: boolean;
  compact: boolean;
  isAlwaysOnTop: boolean;
}

export const lightPlayerApi = {
  getPathForFile: (file: File): string => webUtils.getPathForFile(file),

  openFiles: (): Promise<MediaItem[]> => ipcRenderer.invoke('dialog:openFiles'),
  addFolder: (): Promise<LibrarySnapshot | null> => ipcRenderer.invoke('dialog:addFolder'),
  pickLyricsFile: (): Promise<string | null> => ipcRenderer.invoke('dialog:pickLyrics'),
  pickSubtitleFile: (): Promise<SubtitleResult | null> => ipcRenderer.invoke('dialog:pickSubtitle'),
  pickBackgroundImage: (): Promise<{ imageHash: string } | null> =>
    ipcRenderer.invoke('dialog:pickBackgroundImage'),
  revealInExplorer: (targetPath: string): Promise<boolean> =>
    ipcRenderer.invoke('shell:revealInExplorer', targetPath),

  getLibrarySnapshot: (): Promise<LibrarySnapshot> => ipcRenderer.invoke('library:getSnapshot'),
  removeRoot: (rootId: string): Promise<LibrarySnapshot> =>
    ipcRenderer.invoke('library:removeRoot', rootId),
  togglePinRoot: (rootId: string): Promise<LibraryRoot[]> =>
    ipcRenderer.invoke('library:togglePinRoot', rootId),
  scanLibrary: (): Promise<LibrarySnapshot> => ipcRenderer.invoke('library:scan'),
  saveVideoCover: (
    trackId: string,
    base64Jpeg: string | null,
    durationSec?: number,
  ): Promise<{ coverHash?: string; durationSec?: number }> =>
    ipcRenderer.invoke('library:saveVideoCover', trackId, base64Jpeg, durationSec),
  consumeExternalFiles: (): Promise<MediaItem[]> =>
    ipcRenderer.invoke('media:consumeExternalFiles'),
  onExternalFiles: (cb: (items: MediaItem[]) => void): (() => void) => {
    const handler = (_evt: Electron.IpcRendererEvent, items: MediaItem[]) => cb(items);
    ipcRenderer.on('media:externalFiles', handler);
    return () => ipcRenderer.removeListener('media:externalFiles', handler);
  },
  onScanProgress: (cb: (progress: ScanProgress) => void): (() => void) => {
    const handler = (_evt: Electron.IpcRendererEvent, progress: ScanProgress) => cb(progress);
    ipcRenderer.on('library:scanProgress', handler);
    return () => ipcRenderer.removeListener('library:scanProgress', handler);
  },

  listFolderEntries: (dirPath: string, flatten: boolean): Promise<FolderEntriesResult> =>
    ipcRenderer.invoke('folder:listEntries', dirPath, flatten),
  inspectPaths: (paths: string[]): Promise<MediaItem[]> =>
    ipcRenderer.invoke('media:inspectPaths', paths),
  probeMedia: (filePath: string): Promise<MediaProbeResult> =>
    ipcRenderer.invoke('media:probe', filePath),
  extractVideoCover: (
    filePath: string,
  ): Promise<{ base64Jpeg: string | null; durationSec: number }> =>
    ipcRenderer.invoke('media:extractCover', filePath),

  resolveLyrics: (trackId: string, trackPath: string): Promise<LyricsResult> =>
    ipcRenderer.invoke('lyrics:resolve', trackId, trackPath),
  bindLyricsFile: (trackId: string, trackPath: string, lrcPath: string): Promise<LyricsResult> =>
    ipcRenderer.invoke('lyrics:bindFile', trackId, trackPath, lrcPath),

  autoFindSubtitle: (videoPath: string): Promise<SubtitleResult | null> =>
    ipcRenderer.invoke('subtitle:autoFind', videoPath),
  loadSubtitleFile: (subPath: string): Promise<SubtitleResult | null> =>
    ipcRenderer.invoke('subtitle:loadFile', subPath),

  getStoreBundle: (): Promise<StoreBundle> => ipcRenderer.invoke('store:getAll'),
  saveSettings: (settings: AppSettings): Promise<AppSettings> =>
    ipcRenderer.invoke('store:saveSettings', settings),
  savePlaylists: (playlists: Playlist[]): Promise<Playlist[]> =>
    ipcRenderer.invoke('store:savePlaylists', playlists),
  savePlaybackState: (state: PlaybackPersistedState): Promise<PlaybackPersistedState> =>
    ipcRenderer.invoke('store:savePlaybackState', state),

  getCacheStats: (): Promise<CacheStats> => ipcRenderer.invoke('cache:getStats'),
  clearCache: (): Promise<CacheStats> => ipcRenderer.invoke('cache:clear'),

  windowControl: (action: WindowAction): Promise<WindowStatePayload> =>
    ipcRenderer.invoke('window:control', action),
  onWindowStateChange: (cb: (state: WindowStatePayload) => void): (() => void) => {
    const handler = (_evt: Electron.IpcRendererEvent, state: WindowStatePayload) => cb(state);
    ipcRenderer.on('window:stateChange', handler);
    return () => ipcRenderer.removeListener('window:stateChange', handler);
  },
  onCompactStateChange: (
    cb: (state: { compact: boolean }) => void,
  ): (() => void) => {
    const handler = (_evt: Electron.IpcRendererEvent, state: { compact: boolean }) =>
      cb(state);
    ipcRenderer.on('window:compactChange', handler);
    return () => ipcRenderer.removeListener('window:compactChange', handler);
  },
};

export type LightPlayerAPI = typeof lightPlayerApi;

contextBridge.exposeInMainWorld('lightPlayer', lightPlayerApi);
