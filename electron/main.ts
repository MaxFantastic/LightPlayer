import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, nativeTheme, Rectangle, screen } from 'electron';
import { registerIpcHandlers } from './ipc/registerHandlers';
import { registerMediaScheme, setupMediaProtocol } from './protocol/mediaProtocol';
import { getMediaKind, LibraryScanner } from './services/libraryScanner';
import { killAllFfmpegProcesses } from './services/ffmpegService';
import { StoreService } from './services/storeService';
import { MediaItem } from './shared/types';

// Must be registered before app is ready
registerMediaScheme();

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}

let mainWindow: BrowserWindow | null = null;
let storeService: StoreService | null = null;
let savedNormalBounds: Rectangle = { x: 100, y: 80, width: 1260, height: 820 };
let savedCompactPos: { x: number; y: number } | null = null;
let wasMaximizedBeforeCompact = false;
let wasMaximizedBeforeFullscreen = false;
let isCompact = false;
let isVideoFullscreen = false;
let isTransitioningWindow = false;
let transitionTimer: NodeJS.Timeout | null = null;
let compactSaveTimer: NodeJS.Timeout | null = null;
let leaveFullscreenFallbackTimer: NodeJS.Timeout | null = null;

type PostLeaveFullscreenAction =
  | null
  | { type: 'restoreWindowed' }
  | { type: 'restorePreFullscreen' }
  | { type: 'enterCompact'; kind: 'audio' | 'video' };

let pendingAfterLeaveFullscreen: PostLeaveFullscreenAction = null;

const tempAllowedPaths = new Set<string>();
let pendingExternalArgv: string[] = extractMediaPathsFromArgv(
  process.defaultApp ? process.argv.slice(2) : process.argv.slice(1),
);

function extractMediaPathsFromArgv(args: string[]): string[] {
  const results: string[] = [];
  for (const arg of args) {
    if (!arg || arg.startsWith('-') || arg === '.') continue;
    try {
      const resolved = path.resolve(arg);
      if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
        if (getMediaKind(path.extname(resolved))) {
          results.push(resolved);
        }
      }
    } catch {
      // ignore invalid path args
    }
  }
  return results;
}

function resolveAppIconPath(): string | undefined {
  const candidates = [
    path.join(__dirname, '..', 'assets', 'icon.ico'),
    path.join(process.resourcesPath ?? '', 'assets', 'icon.ico'),
    path.join(app.getAppPath(), 'assets', 'icon.ico'),
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return undefined;
}

function beginTransition(durationMs = 280): void {
  isTransitioningWindow = true;
  if (transitionTimer) clearTimeout(transitionTimer);
  transitionTimer = setTimeout(() => {
    isTransitioningWindow = false;
    transitionTimer = null;
  }, durationMs);
}

function getSafeNormalBounds(): Rectangle {
  const display = screen.getDisplayMatching(savedNormalBounds);
  const wa = display.workArea;
  const width = Math.min(wa.width, Math.max(940, savedNormalBounds.width));
  const height = Math.min(wa.height, Math.max(620, savedNormalBounds.height));
  const x = Math.max(wa.x, Math.min(savedNormalBounds.x, wa.x + wa.width - width));
  const y = Math.max(wa.y, Math.min(savedNormalBounds.y, wa.y + wa.height - height));
  return { x, y, width, height };
}

function computeCompactBounds(kind: 'audio' | 'video'): Rectangle {
  const width = kind === 'video' ? 440 : 380;
  const height = kind === 'video' ? 272 : 144;

  if (savedCompactPos) {
    const display = screen.getDisplayMatching({
      x: savedCompactPos.x,
      y: savedCompactPos.y,
      width,
      height,
    });
    const wa = display.workArea;
    const x = Math.max(wa.x, Math.min(savedCompactPos.x, wa.x + wa.width - width));
    const y = Math.max(wa.y, Math.min(savedCompactPos.y, wa.y + wa.height - height));
    return { x, y, width, height };
  }

  const refBounds = mainWindow ? mainWindow.getBounds() : savedNormalBounds;
  const wa = screen.getDisplayMatching(refBounds).workArea;
  return {
    x: wa.x + wa.width - width - 24,
    y: wa.y + wa.height - height - 24,
    width,
    height,
  };
}

function persistCompactPosition(pos: { x: number; y: number }, immediate = false): void {
  savedCompactPos = pos;
  if (compactSaveTimer) clearTimeout(compactSaveTimer);
  const write = () => {
    if (!storeService) return;
    const cur = storeService.getSettings();
    storeService.saveSettings({ ...cur, lastCompactPosition: pos });
  };
  if (immediate) {
    write();
  } else {
    compactSaveTimer = setTimeout(write, 250);
  }
}

function getWindowStatePayload() {
  return {
    isMaximized: mainWindow ? mainWindow.isMaximized() : false,
    isVideoFullscreen: mainWindow ? isVideoFullscreen || mainWindow.isFullScreen() : false,
    compact: isCompact,
    isAlwaysOnTop: mainWindow ? mainWindow.isAlwaysOnTop() : false,
  };
}

function broadcastWindowState(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const payload = getWindowStatePayload();
  mainWindow.webContents.send('window:stateChange', payload);
  mainWindow.webContents.send('window:compactChange', { compact: payload.compact });
}

function applyCompactWindow(kind: 'audio' | 'video'): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  beginTransition(340);
  isVideoFullscreen = false;
  isCompact = true;

  const needsUnmaximize = mainWindow.isMaximized();
  if (needsUnmaximize) {
    mainWindow.unmaximize();
  }

  const bounds = computeCompactBounds(kind);
  const apply = () => {
    if (!mainWindow || mainWindow.isDestroyed() || !isCompact) return;
    mainWindow.setMaximizable(false);
    mainWindow.setMinimumSize(320, kind === 'video' ? 180 : 128);
    mainWindow.setResizable(kind === 'video');
    mainWindow.setBounds(bounds, false);
    mainWindow.setAlwaysOnTop(true, 'floating');
    persistCompactPosition({ x: bounds.x, y: bounds.y }, true);
    broadcastWindowState();
  };

  apply();
  if (needsUnmaximize) {
    setTimeout(apply, 70);
  }
}

function enterCompactMode(kind: 'audio' | 'video'): void {
  if (!mainWindow) return;

  if (!isCompact) {
    wasMaximizedBeforeCompact =
      isVideoFullscreen || mainWindow.isFullScreen() ? wasMaximizedBeforeFullscreen : mainWindow.isMaximized();

    if (mainWindow.isFullScreen()) {
      beginTransition(500);
      isVideoFullscreen = false;
      pendingAfterLeaveFullscreen = { type: 'enterCompact', kind };
      mainWindow.setFullScreen(false);
      if (leaveFullscreenFallbackTimer) clearTimeout(leaveFullscreenFallbackTimer);
      leaveFullscreenFallbackTimer = setTimeout(() => {
        if (pendingAfterLeaveFullscreen?.type === 'enterCompact') {
          const action = pendingAfterLeaveFullscreen;
          pendingAfterLeaveFullscreen = null;
          applyCompactWindow(action.kind);
        }
      }, 360);
      return;
    }

    applyCompactWindow(kind);
  } else {
    beginTransition(180);
    mainWindow.setMinimumSize(320, kind === 'video' ? 180 : 128);
    mainWindow.setResizable(kind === 'video');
    const cur = mainWindow.getBounds();
    const width = kind === 'video' ? 440 : 380;
    const height = kind === 'video' ? 272 : 144;
    const wa = screen.getDisplayMatching(cur).workArea;
    const x = Math.max(wa.x, Math.min(cur.x, wa.x + wa.width - width));
    const y = Math.max(wa.y, Math.min(cur.y, wa.y + wa.height - height));
    mainWindow.setBounds({ x, y, width, height }, false);
    persistCompactPosition({ x, y }, true);
    broadcastWindowState();
  }
}

function exitCompactMode(notifyRenderer: boolean): void {
  if (!mainWindow || !isCompact) return;
  beginTransition(320);
  const cur = mainWindow.getBounds();
  persistCompactPosition({ x: cur.x, y: cur.y }, true);
  isCompact = false;

  mainWindow.setAlwaysOnTop(false);
  mainWindow.setMinimumSize(940, 620);
  mainWindow.setResizable(true);
  mainWindow.setMaximizable(true);
  mainWindow.setBounds(getSafeNormalBounds(), false);

  if (wasMaximizedBeforeCompact) {
    wasMaximizedBeforeCompact = false;
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed() && !isCompact) {
        mainWindow.maximize();
        if (notifyRenderer) broadcastWindowState();
      }
    }, 55);
  }

  if (notifyRenderer) {
    broadcastWindowState();
  }
}

function finalizeLeaveFullscreen(action: PostLeaveFullscreenAction): void {
  if (leaveFullscreenFallbackTimer) {
    clearTimeout(leaveFullscreenFallbackTimer);
    leaveFullscreenFallbackTimer = null;
  }
  if (!mainWindow || mainWindow.isDestroyed()) return;

  isVideoFullscreen = false;

  if (action?.type === 'enterCompact') {
    applyCompactWindow(action.kind);
    return;
  }

  mainWindow.setMinimumSize(940, 620);
  mainWindow.setResizable(true);
  mainWindow.setMaximizable(true);

  const shouldRestoreWindowed =
    action?.type === 'restoreWindowed' ||
    (action?.type === 'restorePreFullscreen' && !wasMaximizedBeforeFullscreen);

  if (shouldRestoreWindowed) {
    wasMaximizedBeforeFullscreen = false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    }
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed() && !isCompact && !isVideoFullscreen) {
        mainWindow.setBounds(getSafeNormalBounds(), false);
        broadcastWindowState();
      }
    }, 50);
  } else {
    wasMaximizedBeforeFullscreen = false;
    broadcastWindowState();
  }
}

function setVideoFullscreen(enabled: boolean): void {
  if (!mainWindow) return;

  if (enabled) {
    if (isCompact) {
      exitCompactMode(false);
    }
    beginTransition(450);
    wasMaximizedBeforeFullscreen = mainWindow.isMaximized();
    mainWindow.setMinimumSize(940, 620);
    mainWindow.setResizable(true);
    mainWindow.setMaximizable(true);
    isVideoFullscreen = true;
    mainWindow.setFullScreen(true);
    broadcastWindowState();
  } else {
    if (mainWindow.isFullScreen()) {
      beginTransition(450);
      pendingAfterLeaveFullscreen = { type: 'restorePreFullscreen' };
      mainWindow.setFullScreen(false);
      if (leaveFullscreenFallbackTimer) clearTimeout(leaveFullscreenFallbackTimer);
      leaveFullscreenFallbackTimer = setTimeout(() => {
        if (pendingAfterLeaveFullscreen?.type === 'restorePreFullscreen') {
          const action = pendingAfterLeaveFullscreen;
          pendingAfterLeaveFullscreen = null;
          finalizeLeaveFullscreen(action);
        }
      }, 360);
    } else {
      isVideoFullscreen = false;
      wasMaximizedBeforeFullscreen = false;
      broadcastWindowState();
    }
  }
}

function toggleMaximizeWindow(): void {
  if (!mainWindow) return;
  beginTransition(320);

  if (isCompact) {
    exitCompactMode(true);
    return;
  }

  if (mainWindow.isFullScreen() || isVideoFullscreen) {
    isVideoFullscreen = false;
    wasMaximizedBeforeFullscreen = false;
    if (mainWindow.isFullScreen()) {
      pendingAfterLeaveFullscreen = { type: 'restoreWindowed' };
      mainWindow.setFullScreen(false);
      if (leaveFullscreenFallbackTimer) clearTimeout(leaveFullscreenFallbackTimer);
      leaveFullscreenFallbackTimer = setTimeout(() => {
        if (pendingAfterLeaveFullscreen?.type === 'restoreWindowed') {
          const action = pendingAfterLeaveFullscreen;
          pendingAfterLeaveFullscreen = null;
          finalizeLeaveFullscreen(action);
        }
      }, 360);
    } else {
      finalizeLeaveFullscreen({ type: 'restoreWindowed' });
    }
    return;
  }

  mainWindow.setMinimumSize(940, 620);
  mainWindow.setResizable(true);
  mainWindow.setMaximizable(true);

  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed() && !isCompact && !mainWindow.isMaximized()) {
        mainWindow.setBounds(getSafeNormalBounds(), false);
        broadcastWindowState();
      }
    }, 55);
  } else {
    mainWindow.maximize();
    broadcastWindowState();
  }
}

function hexBrightness(hex: string): number {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return 0;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function resolveStartupBackgroundColor(): string {
  const settings = storeService?.getSettings();
  if (!settings) {
    return nativeTheme.shouldUseDarkColors ? '#090b10' : '#eef1f7';
  }
  if (settings.backgroundMode === 'custom-palette') {
    const cp = settings.customPalette;
    if (cp.blendStyle === 'image' && cp.backgroundImageHash) {
      const dim = cp.imageDim ?? 42;
      return hexBrightness(cp.baseHex) > 0.56 && dim < 45 ? '#eef1f7' : '#090b10';
    }
    const baseL = hexBrightness(cp.baseHex);
    const weight =
      cp.blendStyle === 'mesh' || cp.blendStyle === 'gradient'
        ? Math.max(0, Math.min(0.45, (Math.max(0, Math.min(100, cp.intensity)) / 100) * 0.35))
        : 0;
    const lum = baseL * (1 - weight) + hexBrightness(cp.secondaryHex) * weight;
    return lum > 0.54 ? '#eef1f7' : '#090b10';
  }
  const isLight =
    settings.theme === 'system' ? !nativeTheme.shouldUseDarkColors : settings.theme === 'light';
  return isLight ? '#eef1f7' : '#090b10';
}

function createMainWindow(): void {
  const iconPath = resolveAppIconPath();
  mainWindow = new BrowserWindow({
    width: 1260,
    height: 820,
    minWidth: 940,
    minHeight: 620,
    frame: false,
    title: 'LightPlayer',
    icon: iconPath,
    backgroundColor: resolveStartupBackgroundColor(),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: true,
    },
  });

  savedNormalBounds = mainWindow.getBounds();

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('enter-full-screen', () => {
    isVideoFullscreen = true;
    broadcastWindowState();
  });

  mainWindow.on('leave-full-screen', () => {
    const action = pendingAfterLeaveFullscreen;
    pendingAfterLeaveFullscreen = null;
    finalizeLeaveFullscreen(action);
  });

  mainWindow.on('maximize', () => {
    if (!isTransitioningWindow && isCompact) {
      exitCompactMode(true);
      return;
    }
    broadcastWindowState();
  });

  mainWindow.on('unmaximize', () => {
    if (!isTransitioningWindow && isVideoFullscreen && !mainWindow?.isFullScreen()) {
      isVideoFullscreen = false;
      wasMaximizedBeforeFullscreen = false;
    }
    broadcastWindowState();
  });

  const recordNormalBounds = () => {
    if (
      !mainWindow ||
      isTransitioningWindow ||
      isCompact ||
      isVideoFullscreen ||
      mainWindow.isMaximized() ||
      mainWindow.isMinimized() ||
      mainWindow.isFullScreen()
    ) {
      return;
    }
    const b = mainWindow.getBounds();
    if (b.width >= 940 && b.height >= 620) {
      savedNormalBounds = b;
    }
  };

  mainWindow.on('resize', () => {
    if (!mainWindow || mainWindow.isMinimized()) return;
    if (!isTransitioningWindow && isCompact) {
      const bounds = mainWindow.getBounds();
      if (bounds.width > 740) {
        exitCompactMode(true);
        return;
      }
    }
    recordNormalBounds();
  });

  mainWindow.on('move', () => {
    if (!mainWindow || mainWindow.isMinimized()) return;
    if (!isTransitioningWindow && isCompact) {
      const b = mainWindow.getBounds();
      persistCompactPosition({ x: b.x, y: b.y }, false);
      return;
    }
    recordNormalBounds();
  });

  mainWindow.on('closed', () => {
    killAllFfmpegProcesses();
    mainWindow = null;
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

app.whenReady().then(() => {
  if (!gotSingleInstanceLock) return;
  storeService = new StoreService(app.getPath('userData'));
  savedCompactPos = storeService.getSettings().lastCompactPosition ?? null;
  const scanner = new LibraryScanner(storeService.getCoverCacheDir());

  const inspectExternalPaths = async (pathsList: string[]): Promise<MediaItem[]> => {
    const items: MediaItem[] = [];
    for (const fp of pathsList) {
      tempAllowedPaths.add(path.resolve(fp));
      const item = await scanner.inspectFile(fp);
      if (item) items.push(item);
    }
    return items;
  };

  app.on('second-instance', (_evt, argv) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
    const extPaths = extractMediaPathsFromArgv(argv.slice(1));
    if (extPaths.length > 0) {
      void inspectExternalPaths(extPaths).then((items) => {
        if (items.length > 0 && mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('media:externalFiles', items);
        }
      });
    }
  });

  setupMediaProtocol({
    getAllowedRoots: () => storeService!.getSettings().libraryRoots.map((r) => r.path),
    getTempAllowedPaths: () => tempAllowedPaths,
    getCoverDir: () => storeService!.getCoverCacheDir(),
    getBackgroundsDir: () => storeService!.getBackgroundsDir(),
  });

  registerIpcHandlers({
    getMainWindow: () => mainWindow,
    store: storeService,
    scanner,
    tempAllowedPaths,
    consumePendingExternalFiles: async () => {
      const list = pendingExternalArgv;
      pendingExternalArgv = [];
      if (list.length === 0) return [];
      return inspectExternalPaths(list);
    },
    windowCallbacks: {
      setCompactMode: (enabled, kind = 'audio') => {
        if (enabled) enterCompactMode(kind);
        else exitCompactMode(true);
      },
      setVideoFullscreen: (enabled) => {
        setVideoFullscreen(enabled);
      },
      maximizeToggle: () => {
        toggleMaximizeWindow();
      },
      toggleAlwaysOnTop: () => {
        if (!mainWindow) return false;
        const next = !mainWindow.isAlwaysOnTop();
        mainWindow.setAlwaysOnTop(next, next ? 'floating' : 'normal');
        return next;
      },
      getState: () => getWindowStatePayload(),
    },
  });

  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('before-quit', () => {
  killAllFfmpegProcesses();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
