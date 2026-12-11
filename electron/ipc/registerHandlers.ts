import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { BrowserWindow, dialog, ipcMain, shell } from 'electron';
import {
  AppSettings,
  LibraryRoot,
  MediaItem,
  PlaybackPersistedState,
  Playlist,
} from '../shared/types';
import {
  extractEmbeddedSubtitleVtt,
  extractVideoThumbnailFfmpeg,
  probeMedia,
} from '../services/ffmpegService';
import { LibraryScanner } from '../services/libraryScanner';
import { resolveLyricsForTrack } from '../services/lyricsResolver';
import { StoreService } from '../services/storeService';
import { findSidecarSubtitle, loadSubtitleFromFile } from '../services/subtitleService';

export interface WindowControlResult {
  isMaximized: boolean;
  isVideoFullscreen: boolean;
  compact: boolean;
  isAlwaysOnTop: boolean;
}

export interface WindowControlCallbacks {
  setCompactMode: (enabled: boolean, kind?: 'audio' | 'video') => void;
  setVideoFullscreen: (enabled: boolean) => void;
  maximizeToggle: () => void;
  toggleAlwaysOnTop: () => boolean;
  getState: () => WindowControlResult;
}

export function registerIpcHandlers(params: {
  getMainWindow: () => BrowserWindow | null;
  store: StoreService;
  scanner: LibraryScanner;
  tempAllowedPaths: Set<string>;
  consumePendingExternalFiles: () => Promise<MediaItem[]>;
  windowCallbacks: WindowControlCallbacks;
}): void {
  const {
    getMainWindow,
    store,
    scanner,
    tempAllowedPaths,
    consumePendingExternalFiles,
    windowCallbacks,
  } = params;

  const runScanAndBroadcast = async (): Promise<MediaItem[]> => {
    const settings = store.getSettings();
    const existing = store.getLibraryTracks();
    const updated = await scanner.scanRoots(settings.libraryRoots, existing, (progress) => {
      const win = getMainWindow();
      if (win && !win.isDestroyed()) {
        win.webContents.send('library:scanProgress', progress);
      }
    });
    const latestExisting = store.getLibraryTracks();
    const cachedById = new Map<string, { coverHash?: string; durationSec?: number }>();
    for (const t of latestExisting) {
      if (t.coverHash || t.durationSec > 0) {
        cachedById.set(t.id, { coverHash: t.coverHash, durationSec: t.durationSec });
      }
    }
    const merged = updated.map((t) => {
      const prev = cachedById.get(t.id);
      if (!prev) return t;
      return {
        ...t,
        coverHash: t.coverHash || prev.coverHash,
        durationSec: t.durationSec > 0 ? t.durationSec : prev.durationSec ?? 0,
      };
    });
    store.saveLibraryTracks(merged);
    return merged;
  };

  // --- Dialogs & Shell ---
  ipcMain.handle('dialog:openFiles', async () => {
    const win = getMainWindow();
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: '选择音乐或视频文件',
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: '音视频文件',
          extensions: ['mp3', 'flac', 'wav', 'm4a', 'aac', 'ogg', 'opus', 'mp4', 'mkv', 'webm', 'mov', 'm4v'],
        },
        { name: '所有文件', extensions: ['*'] },
      ],
    });
    if (res.canceled) return [];
    const items: MediaItem[] = [];
    for (const fp of res.filePaths) {
      tempAllowedPaths.add(path.resolve(fp));
      const item = await scanner.inspectFile(fp);
      if (item) items.push(item);
    }
    return items;
  });

  ipcMain.handle('dialog:addFolder', async () => {
    const win = getMainWindow();
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: '添加媒体文件夹',
      properties: ['openDirectory'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;

    const folderPath = path.resolve(res.filePaths[0]);
    const settings = store.getSettings();
    const exists = settings.libraryRoots.some(
      (r) => r.path.toLowerCase() === folderPath.toLowerCase(),
    );
    if (!exists) {
      const newRoot: LibraryRoot = {
        id: crypto.createHash('sha1').update(folderPath.toLowerCase()).digest('hex').slice(0, 12),
        path: folderPath,
        label: path.basename(folderPath) || folderPath,
        pinned: false,
        addedAt: Date.now(),
      };
      settings.libraryRoots = [...settings.libraryRoots, newRoot];
      store.saveSettings(settings);
    }
    const tracks = await runScanAndBroadcast();
    return { roots: settings.libraryRoots, tracks };
  });

  ipcMain.handle('dialog:pickLyrics', async () => {
    const win = getMainWindow();
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: '选择本地 LRC 歌词文件',
      properties: ['openFile'],
      filters: [{ name: '歌词文件 (*.lrc, *.txt)', extensions: ['lrc', 'txt'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return path.resolve(res.filePaths[0]);
  });

  ipcMain.handle('dialog:pickSubtitle', async () => {
    const win = getMainWindow();
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: '选择外挂字幕文件',
      properties: ['openFile'],
      filters: [{ name: '字幕文件 (*.vtt, *.srt)', extensions: ['vtt', 'srt'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return loadSubtitleFromFile(path.resolve(res.filePaths[0]));
  });

  ipcMain.handle('dialog:pickBackgroundImage', async () => {
    const win = getMainWindow();
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: '选择自定义背景图片',
      properties: ['openFile'],
      filters: [
        { name: '图片文件', extensions: ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'avif'] },
      ],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const imageHash = store.saveBackgroundImageFromFile(res.filePaths[0]);
    return { imageHash };
  });

  ipcMain.handle('shell:revealInExplorer', async (_evt, targetPath: string) => {
    const resolved = path.resolve(targetPath);
    if (!fs.existsSync(resolved)) return false;
    if (fs.statSync(resolved).isDirectory()) {
      await shell.openPath(resolved);
    } else {
      shell.showItemInFolder(resolved);
    }
    return true;
  });

  // --- Library & Folders ---
  ipcMain.handle('library:getSnapshot', () => {
    const settings = store.getSettings();
    const tracks = store.getLibraryTracks();
    return { roots: settings.libraryRoots, tracks };
  });

  ipcMain.handle('library:removeRoot', async (_evt, rootId: string) => {
    const settings = store.getSettings();
    settings.libraryRoots = settings.libraryRoots.filter((r) => r.id !== rootId);
    store.saveSettings(settings);
    const tracks = await runScanAndBroadcast();
    return { roots: settings.libraryRoots, tracks };
  });

  ipcMain.handle('library:togglePinRoot', (_evt, rootId: string) => {
    const settings = store.getSettings();
    settings.libraryRoots = settings.libraryRoots.map((r) =>
      r.id === rootId ? { ...r, pinned: !r.pinned } : r,
    );
    store.saveSettings(settings);
    return settings.libraryRoots;
  });

  ipcMain.handle('library:scan', async () => {
    const settings = store.getSettings();
    const tracks = await runScanAndBroadcast();
    return { roots: settings.libraryRoots, tracks };
  });

  ipcMain.handle(
    'library:saveVideoCover',
    (_evt, trackId: string, base64Jpeg: string | null, durationSec?: number) => {
      return store.saveVideoCoverFromBase64(trackId, base64Jpeg, durationSec);
    },
  );

  ipcMain.handle('media:consumeExternalFiles', async () => {
    return consumePendingExternalFiles();
  });

  ipcMain.handle('folder:listEntries', async (_evt, dirPath: string, flatten: boolean) => {
    const settings = store.getSettings();
    const tracks = store.getLibraryTracks();
    // Authorize any browsed directory items temporarily if needed
    const res = await scanner.listFolderEntries({
      dirPath,
      flatten,
      roots: settings.libraryRoots,
      cachedTracks: tracks,
    });
    for (const item of res.items) {
      tempAllowedPaths.add(path.resolve(item.path));
    }
    return res;
  });

  ipcMain.handle('media:inspectPaths', async (_evt, rawPaths: string[]) => {
    const items: MediaItem[] = [];
    for (const p of rawPaths) {
      const resolved = path.resolve(p);
      if (!fs.existsSync(resolved)) continue;
      if (fs.statSync(resolved).isFile()) {
        tempAllowedPaths.add(resolved);
        const item = await scanner.inspectFile(resolved);
        if (item) items.push(item);
      }
    }
    return items;
  });

  ipcMain.handle('media:probe', async (_evt, filePath: string) => {
    const resolved = path.resolve(filePath);
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      return {
        durationSec: 0,
        videoCodec: null,
        audioCodec: null,
        hasTextSubtitle: false,
        strategy: 'direct',
      };
    }
    const info = await probeMedia(resolved);
    return {
      durationSec: info.durationSec,
      videoCodec: info.videoCodec,
      audioCodec: info.audioCodec,
      hasTextSubtitle: info.hasTextSubtitle,
      strategy: info.strategy,
    };
  });

  ipcMain.handle('media:extractCover', async (_evt, filePath: string) => {
    const resolved = path.resolve(filePath);
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      return { base64Jpeg: null, durationSec: 0 };
    }
    return extractVideoThumbnailFfmpeg(resolved);
  });

  // --- Lyrics & Subtitles ---
  ipcMain.handle('lyrics:resolve', async (_evt, trackId: string, trackPath: string) => {
    const state = store.getPlaybackState();
    const customBindingPath = state.customLyricBindings[trackId];
    return resolveLyricsForTrack({ trackId, trackPath, customBindingPath });
  });

  ipcMain.handle('lyrics:bindFile', async (_evt, trackId: string, trackPath: string, lrcPath: string) => {
    const resolvedLrc = path.resolve(lrcPath);
    const state = store.getPlaybackState();
    state.customLyricBindings = {
      ...state.customLyricBindings,
      [trackId]: resolvedLrc,
    };
    store.savePlaybackState(state);
    return resolveLyricsForTrack({ trackId, trackPath, customBindingPath: resolvedLrc });
  });

  ipcMain.handle('subtitle:autoFind', async (_evt, videoPath: string) => {
    const resolved = path.resolve(videoPath);
    const sidecar = findSidecarSubtitle(resolved);
    if (sidecar) return sidecar;
    const ext = path.extname(resolved).toLowerCase();
    if (ext === '.mkv' || ext === '.mp4' || ext === '.m4v' || ext === '.mov') {
      return extractEmbeddedSubtitleVtt(resolved);
    }
    return null;
  });

  ipcMain.handle('subtitle:loadFile', (_evt, subPath: string) => {
    return loadSubtitleFromFile(path.resolve(subPath));
  });

  // --- Store & Cache ---
  ipcMain.handle('store:getAll', () => {
    return {
      settings: store.getSettings(),
      playlists: store.getPlaylists(),
      playbackState: store.getPlaybackState(),
    };
  });

  ipcMain.handle('store:saveSettings', (_evt, settings: AppSettings) => {
    return store.saveSettings(settings);
  });

  ipcMain.handle('store:savePlaylists', (_evt, playlists: Playlist[]) => {
    return store.savePlaylists(playlists);
  });

  ipcMain.handle('store:savePlaybackState', (_evt, state: PlaybackPersistedState) => {
    return store.savePlaybackState(state);
  });

  ipcMain.handle('cache:getStats', () => {
    return store.getCacheStats();
  });

  ipcMain.handle('cache:clear', () => {
    return store.clearCoverCache();
  });

  // --- Window Control ---
  ipcMain.handle(
    'window:control',
    (
      _evt,
      action:
        | { type: 'minimize' }
        | { type: 'maximizeToggle' }
        | { type: 'close' }
        | { type: 'setCompactMode'; enabled: boolean; kind?: 'audio' | 'video' }
        | { type: 'setVideoFullscreen'; enabled: boolean }
        | { type: 'toggleAlwaysOnTop' }
        | { type: 'getState' },
    ) => {
      const win = getMainWindow();
      if (!win) {
        return {
          isMaximized: false,
          isVideoFullscreen: false,
          compact: false,
          isAlwaysOnTop: false,
        };
      }

      switch (action.type) {
        case 'minimize':
          win.minimize();
          break;
        case 'maximizeToggle':
          windowCallbacks.maximizeToggle();
          break;
        case 'close':
          win.close();
          break;
        case 'setCompactMode':
          windowCallbacks.setCompactMode(action.enabled, action.kind);
          break;
        case 'setVideoFullscreen':
          windowCallbacks.setVideoFullscreen(action.enabled);
          break;
        case 'toggleAlwaysOnTop':
          windowCallbacks.toggleAlwaysOnTop();
          break;
        case 'getState':
          break;
      }
      return windowCallbacks.getState();
    },
  );
}
