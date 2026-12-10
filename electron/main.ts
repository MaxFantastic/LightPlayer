import path from 'node:path';
import { app, BrowserWindow, Rectangle, screen } from 'electron';
import { registerIpcHandlers } from './ipc/registerHandlers';
import { registerMediaScheme, setupMediaProtocol } from './protocol/mediaProtocol';
import { LibraryScanner } from './services/libraryScanner';
import { StoreService } from './services/storeService';

// Must be registered before app is ready
registerMediaScheme();

let mainWindow: BrowserWindow | null = null;
let savedNormalBounds: Rectangle = { x: 100, y: 80, width: 1260, height: 820 };
let wasMaximizedBeforeCompact = false;
let wasMaximizedBeforeFullscreen = false;
let isCompact = false;
let isVideoFullscreen = false;
let isTransitioningWindow = false;
let transitionTimer: NodeJS.Timeout | null = null;

const tempAllowedPaths = new Set<string>();

function beginTransition(durationMs = 240): void {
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

function getWindowStatePayload() {
  return {
    isMaximized: mainWindow ? mainWindow.isMaximized() : false,
    isVideoFullscreen,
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

function enterCompactMode(kind: 'audio' | 'video'): void {
  if (!mainWindow) return;
  const targetW = kind === 'video' ? 440 : 380;
  const targetH = kind === 'video' ? 272 : 144;
  const curBounds = mainWindow.getBounds();
  const wa = screen.getDisplayMatching(curBounds).workArea;

  if (!isCompact) {
    beginTransition(340);
    wasMaximizedBeforeCompact = mainWindow.isMaximized() || isVideoFullscreen;
    if (mainWindow.isFullScreen()) {
      mainWindow.setFullScreen(false);
    }
    isVideoFullscreen = false;
    isCompact = true;

    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    }

    const x = wa.x + wa.width - targetW - 24;
    const y = wa.y + wa.height - targetH - 24;

    const applyCompact = () => {
      if (!mainWindow || mainWindow.isDestroyed() || !isCompact) return;
      mainWindow.setMaximizable(false);
      mainWindow.setMinimumSize(320, kind === 'video' ? 180 : 128);
      mainWindow.setResizable(kind === 'video');
      mainWindow.setBounds({ x, y, width: targetW, height: targetH }, false);
      mainWindow.setAlwaysOnTop(true, 'floating');
      broadcastWindowState();
    };

    applyCompact();
    if (wasMaximizedBeforeCompact) {
      setTimeout(applyCompact, 70);
    }
  } else {
    beginTransition(180);
    mainWindow.setMinimumSize(320, kind === 'video' ? 180 : 128);
    mainWindow.setResizable(kind === 'video');
    const x = Math.max(wa.x, Math.min(curBounds.x, wa.x + wa.width - targetW));
    const y = Math.max(wa.y, Math.min(curBounds.y, wa.y + wa.height - targetH));
    mainWindow.setBounds({ x, y, width: targetW, height: targetH }, false);
    broadcastWindowState();
  }
}

function exitCompactMode(notifyRenderer: boolean): void {
  if (!mainWindow || !isCompact) return;
  beginTransition(300);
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
    }, 50);
  }

  if (notifyRenderer) {
    broadcastWindowState();
  }
}

function setVideoFullscreen(enabled: boolean): void {
  if (!mainWindow) return;

  if (enabled) {
    if (isCompact) {
      exitCompactMode(false);
    }
    if (mainWindow.isFullScreen()) {
      mainWindow.setFullScreen(false);
    }
    beginTransition(240);
    wasMaximizedBeforeFullscreen = mainWindow.isMaximized();
    mainWindow.setMinimumSize(940, 620);
    mainWindow.setResizable(true);
    mainWindow.setMaximizable(true);
    isVideoFullscreen = true;

    if (!mainWindow.isMaximized()) {
      mainWindow.maximize();
    }
    broadcastWindowState();
  } else {
    beginTransition(240);
    if (mainWindow.isFullScreen()) {
      mainWindow.setFullScreen(false);
    }
    isVideoFullscreen = false;

    if (!wasMaximizedBeforeFullscreen && mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed() && !isCompact && !isVideoFullscreen) {
          mainWindow.setBounds(getSafeNormalBounds(), false);
          broadcastWindowState();
        }
      }, 50);
    } else {
      broadcastWindowState();
    }
    wasMaximizedBeforeFullscreen = false;
  }
}

function toggleMaximizeWindow(): void {
  if (!mainWindow) return;
  beginTransition(240);

  if (isCompact) {
    exitCompactMode(true);
    return;
  }

  if (mainWindow.isFullScreen()) {
    mainWindow.setFullScreen(false);
  }

  if (isVideoFullscreen) {
    isVideoFullscreen = false;
    wasMaximizedBeforeFullscreen = false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed() && !isCompact && !isVideoFullscreen) {
          mainWindow.setBounds(getSafeNormalBounds(), false);
          broadcastWindowState();
        }
      }, 50);
    } else {
      broadcastWindowState();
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
    }, 50);
  } else {
    mainWindow.maximize();
    broadcastWindowState();
  }
}

function createMainWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1260,
    height: 820,
    minWidth: 940,
    minHeight: 620,
    frame: false,
    title: 'LightPlayer',
    backgroundColor: '#090b10',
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

  mainWindow.on('maximize', () => {
    if (!isTransitioningWindow && isCompact) {
      exitCompactMode(true);
      return;
    }
    broadcastWindowState();
  });

  mainWindow.on('unmaximize', () => {
    if (!isTransitioningWindow && isVideoFullscreen) {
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

  mainWindow.on('move', recordNormalBounds);

  mainWindow.on('closed', () => {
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
  const store = new StoreService(app.getPath('userData'));
  const scanner = new LibraryScanner(store.getCoverCacheDir());

  setupMediaProtocol({
    getAllowedRoots: () => store.getSettings().libraryRoots.map((r) => r.path),
    getTempAllowedPaths: () => tempAllowedPaths,
    getCoverDir: () => store.getCoverCacheDir(),
  });

  registerIpcHandlers({
    getMainWindow: () => mainWindow,
    store,
    scanner,
    tempAllowedPaths,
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

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
