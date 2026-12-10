import path from 'node:path';
import { app, BrowserWindow, Rectangle } from 'electron';
import { registerIpcHandlers } from './ipc/registerHandlers';
import { registerMediaScheme, setupMediaProtocol } from './protocol/mediaProtocol';
import { LibraryScanner } from './services/libraryScanner';
import { StoreService } from './services/storeService';

// Must be registered before app is ready
registerMediaScheme();

let mainWindow: BrowserWindow | null = null;
let savedNormalBounds: Rectangle | null = null;
let wasMaximizedBeforeCompact = false;
let isCompact = false;

const tempAllowedPaths = new Set<string>();

function enterCompactMode(kind: 'audio' | 'video'): void {
  if (!mainWindow) return;
  const targetW = kind === 'video' ? 440 : 380;
  const targetH = kind === 'video' ? 272 : 140;

  if (!isCompact) {
    wasMaximizedBeforeCompact = mainWindow.isMaximized();
    if (wasMaximizedBeforeCompact) mainWindow.unmaximize();
    savedNormalBounds = mainWindow.getBounds();
    isCompact = true;
    mainWindow.setMaximizable(false);
    mainWindow.setResizable(kind === 'video');
    mainWindow.setMinimumSize(320, 128);
    mainWindow.setMaximumSize(kind === 'video' ? 680 : 440, kind === 'video' ? 440 : 170);
    mainWindow.setSize(targetW, targetH, false);
    mainWindow.setAlwaysOnTop(true, 'floating');
    mainWindow.webContents.send('window:compactChange', { compact: true });
  } else {
    mainWindow.setResizable(kind === 'video');
    mainWindow.setMaximumSize(kind === 'video' ? 680 : 440, kind === 'video' ? 440 : 170);
    mainWindow.setSize(targetW, targetH, false);
  }
}

function exitCompactMode(notifyRenderer: boolean): void {
  if (!mainWindow || !isCompact) return;
  isCompact = false;
  mainWindow.setAlwaysOnTop(false);
  mainWindow.setMaximumSize(0, 0);
  mainWindow.setMinimumSize(940, 620);
  mainWindow.setResizable(true);
  mainWindow.setMaximizable(true);

  if (savedNormalBounds && savedNormalBounds.width >= 940 && savedNormalBounds.height >= 620) {
    mainWindow.setBounds(savedNormalBounds, false);
  } else {
    mainWindow.setSize(1260, 820, false);
  }
  if (wasMaximizedBeforeCompact) {
    mainWindow.maximize();
  }
  if (notifyRenderer && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('window:compactChange', { compact: false });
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

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('maximize', () => {
    if (isCompact) {
      exitCompactMode(true);
    }
    mainWindow?.webContents.send('window:stateChange', { isMaximized: true });
  });

  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:stateChange', { isMaximized: false });
  });

  mainWindow.on('resize', () => {
    if (isCompact && mainWindow && !mainWindow.isMinimized()) {
      const bounds = mainWindow.getBounds();
      if (bounds.width > 720) {
        exitCompactMode(true);
      }
    }
  });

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
      toggleAlwaysOnTop: () => {
        if (!mainWindow) return false;
        const next = !mainWindow.isAlwaysOnTop();
        mainWindow.setAlwaysOnTop(next, next ? 'floating' : 'normal');
        return next;
      },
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
