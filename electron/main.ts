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
    mainWindow?.webContents.send('window:stateChange', { isMaximized: true });
  });

  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:stateChange', { isMaximized: false });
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
        if (!mainWindow) return;
        if (enabled && !isCompact) {
          wasMaximizedBeforeCompact = mainWindow.isMaximized();
          if (wasMaximizedBeforeCompact) mainWindow.unmaximize();
          savedNormalBounds = mainWindow.getBounds();
          mainWindow.setMinimumSize(320, 124);
          const targetW = kind === 'video' ? 430 : 380;
          const targetH = kind === 'video' ? 270 : 144;
          mainWindow.setSize(targetW, targetH, true);
          mainWindow.setAlwaysOnTop(true, 'floating');
          isCompact = true;
        } else if (!enabled && isCompact) {
          mainWindow.setAlwaysOnTop(false);
          mainWindow.setMinimumSize(940, 620);
          if (savedNormalBounds) {
            mainWindow.setBounds(savedNormalBounds, true);
          } else {
            mainWindow.setSize(1260, 820, true);
          }
          if (wasMaximizedBeforeCompact) {
            mainWindow.maximize();
          }
          isCompact = false;
        } else if (enabled && isCompact) {
          const targetW = kind === 'video' ? 430 : 380;
          const targetH = kind === 'video' ? 270 : 144;
          mainWindow.setSize(targetW, targetH, true);
        }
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
