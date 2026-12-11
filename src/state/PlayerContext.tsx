import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Html5MediaEngine } from '../engine/Html5MediaEngine';
import { IPlaybackEngine, PlaybackErrorInfo } from '../engine/IPlaybackEngine';
import {
  DEFAULT_AMBIENT_PALETTE,
  extractPaletteFromImage,
} from '../engine/colorExtractor';
import { findActiveLyricIndex, LyricLine, parseLrc } from '../engine/lrcParser';
import { extractFirstValidVideoFrame, probeVideoDurationOnly } from '../engine/videoThumbnailer';
import {
  deriveAccessibleAccent,
  estimateCanvasLuminance,
  getRelativeLuminance,
  hexToRgbTuple,
  parseRgbTuple,
} from '../utils/colorMath';
import {
  AppSettings,
  CacheStats,
  LibraryRoot,
  LyricsResult,
  MediaItem,
  MediaPlaybackStrategy,
  NavView,
  PlaybackPersistedState,
  Playlist,
  RepeatMode,
  ScanProgress,
  SubtitleResult,
} from '../types';
import { buildCoverUrl, buildMediaStreamUrl } from '../utils/format';

interface PlayerContextValue {
  // Navigation & Search
  resolvedTheme: 'dark' | 'light';
  activeView: NavView;
  navigate: (view: NavView) => void;
  goBack: () => void;
  canGoBack: boolean;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  activeFolderPath: string | null;
  setActiveFolderPath: (p: string | null) => void;

  // Library & Store
  tracks: MediaItem[];
  roots: LibraryRoot[];
  playlists: Playlist[];
  settings: AppSettings;
  playbackState: PlaybackPersistedState;
  scanProgress: ScanProgress;
  cacheStats: CacheStats | null;

  // Active Playback
  queue: MediaItem[];
  currentIndex: number;
  currentTrack: MediaItem | null;
  isPlaying: boolean;
  currentTime: number;
  getPreciseTimeSec: () => number;
  duration: number;
  playbackRate: number;
  playbackError: string | null;
  clearPlaybackError: () => void;

  // Lyrics & Subtitles
  lyricsResult: LyricsResult | null;
  parsedLyrics: { synced: boolean; lines: LyricLine[] };
  activeLyricIndex: number;
  currentLyricOffsetMs: number;
  activeSubtitle: SubtitleResult | null;
  subtitleEnabled: boolean;

  // UI Overlays & Window Modes
  isQueueOpen: boolean;
  setIsQueueOpen: (open: boolean) => void;
  compactMode: boolean;
  toggleCompactMode: () => Promise<void>;
  isMaximized: boolean;
  isFullscreen: boolean;
  toggleFullscreen: () => void;
  showLyricsInStage: boolean;
  setShowLyricsInStage: (show: boolean) => void;
  attachVideoHost: (el: HTMLElement | null) => void;

  // Actions
  playTracks: (items: MediaItem[], startIndex?: number, goToStageIfVideo?: boolean) => Promise<void>;
  togglePlayPause: () => Promise<void>;
  playNext: () => Promise<void>;
  playPrev: () => Promise<void>;
  seek: (sec: number) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  cycleRepeatMode: () => void;
  toggleShuffle: () => void;
  setRate: (rate: number) => void;
  enqueueTracks: (items: MediaItem[]) => void;
  playNextInQueue: (item: MediaItem) => void;
  removeFromQueue: (index: number) => void;
  moveQueueItem: (from: number, to: number) => void;
  clearQueue: () => void;
  toggleFavorite: (trackId: string) => void;

  // Context Menu & EQ
  contextMenu: { x: number; y: number; item: MediaItem } | null;
  openContextMenu: (e: React.MouseEvent, item: MediaItem) => void;
  closeContextMenu: () => void;
  setEqPreset: (presetId: string, bands: number[]) => void;

  // Library / Settings / Lyrics / Playlists Actions
  openLocalFiles: () => Promise<void>;
  addLibraryFolder: () => Promise<void>;
  removeLibraryRoot: (rootId: string) => Promise<void>;
  togglePinRoot: (rootId: string) => Promise<void>;
  rescanLibrary: () => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  bindCustomLyrics: (lrcPath?: string) => Promise<void>;
  bindLyricsForTrack: (item: MediaItem) => Promise<void>;
  adjustLyricOffset: (deltaMs: number, reset?: boolean) => void;
  pickSubtitle: () => Promise<void>;
  toggleSubtitleEnabled: () => void;
  createPlaylist: (name: string) => string | null;
  renamePlaylist: (id: string, name: string) => void;
  deletePlaylist: (id: string) => void;
  addToPlaylist: (playlistId: string, itemIds: string[]) => void;
  removeFromPlaylist: (playlistId: string, itemId: string) => void;
  refreshCacheStats: () => Promise<void>;
  clearCache: () => Promise<void>;
  handleDroppedFiles: (files: FileList) => Promise<void>;
}

const DEFAULT_SETTINGS_INIT: AppSettings = {
  schemaVersion: 1,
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

const DEFAULT_STATE_INIT: PlaybackPersistedState = {
  schemaVersion: 1,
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

const PlayerContext = createContext<PlayerContextValue | null>(null);

async function loadItemIntoEngine(
  engine: IPlaybackEngine,
  item: MediaItem,
  startAtSec: number,
  onProbeDuration?: (durationSec: number) => void,
): Promise<void> {
  let transcodeMode: MediaPlaybackStrategy = 'direct';
  let durationHintSec = item.durationSec ?? 0;
  if (item.kind === 'video' && item.ext.toLowerCase() === '.mkv') {
    try {
      const probe = await window.lightPlayer.probeMedia(item.path);
      transcodeMode = probe.strategy;
      if (probe.durationSec > 0) {
        durationHintSec = probe.durationSec;
        onProbeDuration?.(probe.durationSec);
      }
    } catch {
      transcodeMode = 'direct';
    }
  }

  await engine.load({
    url: buildMediaStreamUrl(item.path),
    kind: item.kind,
    fileExt: item.ext,
    filePath: item.path,
    startAtSec,
    durationHintSec,
    transcodeMode,
  });
}

export const PlayerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const engineRef = useRef<IPlaybackEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new Html5MediaEngine();
  }
  const engine = engineRef.current;

  const [navHistory, setNavHistory] = useState<NavView[]>(['home']);
  const [resolvedTheme, setResolvedTheme] = useState<'dark' | 'light'>('dark');
  const resolvedThemeRef = useRef<'dark' | 'light'>('dark');
  const activeView = navHistory[navHistory.length - 1];
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFolderPath, setActiveFolderPath] = useState<string | null>(null);

  const [tracks, setTracks] = useState<MediaItem[]>([]);
  const [roots, setRoots] = useState<LibraryRoot[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS_INIT);
  const [playbackState, setPlaybackState] = useState<PlaybackPersistedState>(DEFAULT_STATE_INIT);
  const [scanProgress, setScanProgress] = useState<ScanProgress>({
    scanning: false,
    processed: 0,
    total: 0,
  });
  const [cacheStats, setCacheStats] = useState<CacheStats | null>(null);

  const [queue, setQueue] = useState<MediaItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  const [lyricsResult, setLyricsResult] = useState<LyricsResult | null>(null);
  const [activeSubtitle, setActiveSubtitle] = useState<SubtitleResult | null>(null);
  const [subtitleEnabled, setSubtitleEnabled] = useState(true);

  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [compactMode, setCompactMode] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showLyricsInStage, setShowLyricsInStage] = useState(true);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; item: MediaItem } | null>(
    null,
  );

  const currentTrack = currentIndex >= 0 && currentIndex < queue.length ? queue[currentIndex] : null;
  const playbackStateRef = useRef(playbackState);
  playbackStateRef.current = playbackState;
  const coverPaletteRef = useRef(DEFAULT_AMBIENT_PALETTE);

  const persistPlaybackState = useCallback((updater: (prev: PlaybackPersistedState) => PlaybackPersistedState) => {
    setPlaybackState((prev) => {
      const next = updater(prev);
      void window.lightPlayer.savePlaybackState(next);
      return next;
    });
  }, []);

  // Navigation helpers
  const navigate = useCallback((view: NavView) => {
    setNavHistory((prev) => {
      if (prev[prev.length - 1] === view) return prev;
      return [...prev.slice(-15), view];
    });
  }, []);

  const goBack = useCallback(() => {
    setNavHistory((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
  }, []);

  const applyAccentCssVars = useCallback(
    (rootEl: HTMLElement, rgbTuple: string, theme: 'dark' | 'light') => {
      const rgb = parseRgbTuple(rgbTuple);
      const normalizedTuple = `${rgb.r}, ${rgb.g}, ${rgb.b}`;
      const accessible = deriveAccessibleAccent(rgb, theme);
      rootEl.style.setProperty('--accent-rgb', normalizedTuple);
      rootEl.style.setProperty('--accent-fill-rgb', accessible.fillRgbTuple);
      rootEl.style.setProperty('--accent-on-fill', accessible.onFill);
      rootEl.style.setProperty('--accent-text', accessible.textHex);
    },
    [],
  );

  // Apply theme, glass, and 3-mode background attributes + accent colors to <html>
  useEffect(() => {
    const applyTheme = () => {
      let resolved: 'dark' | 'light' = 'dark';
      if (settings.backgroundMode === 'custom-palette') {
        const cp = settings.customPalette;
        if (cp.blendStyle === 'image' && cp.backgroundImageHash) {
          const dim = cp.imageDim ?? 42;
          resolved = getRelativeLuminance(cp.baseHex) > 0.56 && dim < 45 ? 'light' : 'dark';
        } else {
          const canvasLum = estimateCanvasLuminance(
            cp.baseHex,
            cp.secondaryHex,
            cp.blendStyle,
            cp.intensity,
          );
          resolved = canvasLum > 0.54 ? 'light' : 'dark';
        }
      } else {
        resolved =
          settings.theme === 'system'
            ? window.matchMedia('(prefers-color-scheme: light)').matches
              ? 'light'
              : 'dark'
            : settings.theme;
      }

      resolvedThemeRef.current = resolved;
      setResolvedTheme(resolved);

      const rootEl = document.documentElement;
      rootEl.setAttribute('data-theme', resolved);
      rootEl.setAttribute('data-glass', settings.glassMode);
      rootEl.setAttribute('data-bg-mode', settings.backgroundMode);

      if (settings.backgroundMode === 'solid') {
        applyAccentCssVars(rootEl, hexToRgbTuple(settings.solidAccentHex), resolved);
      } else if (settings.backgroundMode === 'custom-palette') {
        applyAccentCssVars(rootEl, hexToRgbTuple(settings.customPalette.accentHex), resolved);
      } else if (settings.geminiColorSource === 'cover') {
        applyAccentCssVars(rootEl, coverPaletteRef.current.primary, resolved);
      } else {
        applyAccentCssVars(rootEl, '66, 133, 244', resolved);
      }
    };
    applyTheme();
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    mq.addEventListener('change', applyTheme);
    return () => mq.removeEventListener('change', applyTheme);
  }, [
    settings.theme,
    settings.glassMode,
    settings.backgroundMode,
    settings.solidAccentHex,
    settings.geminiColorSource,
    settings.customPalette,
    applyAccentCssVars,
  ]);

  // Initial hydrate from Electron main store + library
  useEffect(() => {
    let unsubScan: (() => void) | undefined;
    let unsubWin: (() => void) | undefined;
    let unsubCompact: (() => void) | undefined;
    let unsubExternal: (() => void) | undefined;

    const init = async () => {
      const [bundle, snapshot, stats, winState, externalItems] = await Promise.all([
        window.lightPlayer.getStoreBundle(),
        window.lightPlayer.getLibrarySnapshot(),
        window.lightPlayer.getCacheStats(),
        window.lightPlayer.windowControl({ type: 'getState' }),
        window.lightPlayer.consumeExternalFiles(),
      ]);

      setSettings(bundle.settings);
      setPlaylists(bundle.playlists);
      setPlaybackState(bundle.playbackState);
      setTracks(snapshot.tracks);
      setRoots(snapshot.roots);
      setCacheStats(stats);
      setIsMaximized(winState.isMaximized);
      setIsFullscreen(winState.isVideoFullscreen);
      setCompactMode(winState.compact);

      engine.setVolume(bundle.playbackState.lastVolume);
      engine.setMuted(bundle.playbackState.lastMuted);
      if (Array.isArray(bundle.settings.eqBands)) {
        engine.setEqBands(bundle.settings.eqBands);
      }

      if (externalItems.length > 0) {
        setQueue(externalItems);
        setCurrentIndex(0);
        const first = externalItems[0];
        if (first.kind === 'video') navigate('now-playing');
        await loadItemIntoEngine(engine, first, 0, setDuration);
        try {
          await engine.play();
        } catch {
          // ignore autoplay restriction
        }
      } else if (
        bundle.playbackState.lastQueueIds.length > 0 &&
        snapshot.tracks.length > 0
      ) {
        // Restore previous session queue & position cleanly in paused state
        const byId = new Map<string, MediaItem>(snapshot.tracks.map((t) => [t.id, t]));
        const restoredQueue = bundle.playbackState.lastQueueIds
          .map((id) => byId.get(id))
          .filter((x): x is MediaItem => Boolean(x));
        if (restoredQueue.length > 0) {
          const targetIdx = Math.max(
            0,
            restoredQueue.findIndex((t) => t.id === bundle.playbackState.lastTrackId),
          );
          const target = restoredQueue[targetIdx];
          setQueue(restoredQueue);
          setCurrentIndex(targetIdx);
          const resumeSec = bundle.playbackState.lastPositionSec ?? 0;
          setCurrentTime(resumeSec);
          await loadItemIntoEngine(engine, target, resumeSec > 2 ? resumeSec : 0, setDuration);
        }
      }

      if (snapshot.roots.length > 0) {
        setActiveFolderPath(snapshot.roots[0].path);
        // Kick off silent background incremental scan on startup
        void window.lightPlayer.scanLibrary().then((res) => {
          setTracks(res.tracks);
          setRoots(res.roots);
        });
      }
    };

    void init();

    unsubScan = window.lightPlayer.onScanProgress((prog) => {
      setScanProgress(prog);
    });
    unsubWin = window.lightPlayer.onWindowStateChange((s) => {
      setIsMaximized(s.isMaximized);
      setIsFullscreen(s.isVideoFullscreen);
      setCompactMode(s.compact);
    });
    unsubCompact = window.lightPlayer.onCompactStateChange((s) => {
      setCompactMode(s.compact);
    });
    unsubExternal = window.lightPlayer.onExternalFiles((items) => {
      if (items.length > 0) {
        void (async () => {
          setQueue(items);
          setCurrentIndex(0);
          if (items[0].kind === 'video') navigate('now-playing');
          await loadItemIntoEngine(engine, items[0], 0, setDuration);
          try {
            await engine.play();
          } catch {
            // ignore
          }
        })();
      }
    });

    return () => {
      unsubScan?.();
      unsubWin?.();
      unsubCompact?.();
      unsubExternal?.();
      engine.destroy();
    };
  }, [engine]);

  // Dynamic ambient backdrop colors from current album cover
  useEffect(() => {
    const coverUrl = buildCoverUrl(currentTrack?.coverHash);
    if (!coverUrl) {
      coverPaletteRef.current = DEFAULT_AMBIENT_PALETTE;
      document.documentElement.style.setProperty('--ambient-1', DEFAULT_AMBIENT_PALETTE.primary);
      document.documentElement.style.setProperty('--ambient-2', DEFAULT_AMBIENT_PALETTE.secondary);
      document.documentElement.style.setProperty('--ambient-3', DEFAULT_AMBIENT_PALETTE.tertiary);
      if (settings.backgroundMode === 'gemini-mesh' && settings.geminiColorSource === 'cover') {
        applyAccentCssVars(document.documentElement, DEFAULT_AMBIENT_PALETTE.primary, resolvedThemeRef.current);
      }
      return;
    }
    let cancelled = false;
    void extractPaletteFromImage(coverUrl).then((palette) => {
      if (cancelled) return;
      coverPaletteRef.current = palette;
      document.documentElement.style.setProperty('--ambient-1', palette.primary);
      document.documentElement.style.setProperty('--ambient-2', palette.secondary);
      document.documentElement.style.setProperty('--ambient-3', palette.tertiary);
      if (settings.backgroundMode === 'gemini-mesh' && settings.geminiColorSource === 'cover') {
        applyAccentCssVars(document.documentElement, palette.primary, resolvedThemeRef.current);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [currentTrack?.coverHash, settings.backgroundMode, settings.geminiColorSource, applyAccentCssVars]);

  // Track real listening / watching seconds while playing
  useEffect(() => {
    if (!isPlaying || !currentTrack) return;
    let lastTick = Date.now();
    const flush = () => {
      const now = Date.now();
      const deltaSec = Math.floor((now - lastTick) / 1000);
      if (deltaSec > 0) {
        lastTick += deltaSec * 1000;
        persistPlaybackState((prev) => ({
          ...prev,
          totalListenSec: (prev.totalListenSec ?? 0) + deltaSec,
        }));
      }
    };
    const timer = window.setInterval(flush, 15000);
    return () => {
      window.clearInterval(timer);
      flush();
    };
  }, [isPlaying, currentTrack?.id, persistPlaybackState]);

  // Load lyrics & sidecar subtitles whenever currentTrack changes
  useEffect(() => {
    if (!currentTrack) {
      setLyricsResult(null);
      setActiveSubtitle(null);
      return;
    }
    let cancelled = false;
    if (currentTrack.kind === 'audio') {
      setActiveSubtitle(null);
      void window.lightPlayer.resolveLyrics(currentTrack.id, currentTrack.path).then((res) => {
        if (!cancelled) setLyricsResult(res);
      });
    } else {
      setLyricsResult(null);
      void window.lightPlayer.autoFindSubtitle(currentTrack.path).then((sub) => {
        if (cancelled) return;
        setActiveSubtitle(sub);
        engine.setSubtitleTrack(sub ? { label: sub.label, vttContent: sub.vttContent } : null);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [currentTrack?.id, currentTrack?.path, currentTrack?.kind, engine]);

  // Mount-scoped persistent queue for extracting first valid video frames without StrictMode/scan cancellations
  const isMountedRef = useRef(true);
  const thumbQueueRef = useRef<MediaItem[]>([]);
  const thumbSeenIdsRef = useRef<Set<string>>(new Set());
  const activeThumbWorkersRef = useRef(0);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const pumpVideoThumbQueue = useCallback(() => {
    const runWorker = async () => {
      while (isMountedRef.current && thumbQueueRef.current.length > 0) {
        const item = thumbQueueRef.current.shift();
        if (!item) break;

        const streamUrl = buildMediaStreamUrl(item.path);
        const isMkv = item.ext.toLowerCase() === '.mkv';
        let base64: string | null = null;
        let durationSec = item.durationSec ?? 0;

        if (!item.coverHash) {
          if (isMkv) {
            const ffInfo = await window.lightPlayer.extractVideoCover(item.path);
            base64 = ffInfo.base64Jpeg;
            if (ffInfo.durationSec > 0) durationSec = ffInfo.durationSec;
          }
          if (!base64) {
            const info = await extractFirstValidVideoFrame(streamUrl);
            base64 = info.base64Jpeg;
            if (info.durationSec > 0) durationSec = info.durationSec;
          }
          if (!base64 && !isMkv) {
            const ffFallback = await window.lightPlayer.extractVideoCover(item.path);
            base64 = ffFallback.base64Jpeg;
            if (ffFallback.durationSec > 0 && durationSec <= 0) {
              durationSec = ffFallback.durationSec;
            }
          }
        } else if (!item.durationSec || item.durationSec <= 0) {
          if (isMkv) {
            const probe = await window.lightPlayer.probeMedia(item.path);
            if (probe.durationSec > 0) durationSec = probe.durationSec;
          }
          if (durationSec <= 0) {
            durationSec = await probeVideoDurationOnly(streamUrl);
          }
        }

        if (!isMountedRef.current || (!base64 && durationSec <= 0)) continue;

        try {
          const saved = await window.lightPlayer.saveVideoCover(item.id, base64, durationSec);
          if (!isMountedRef.current) continue;

          setTracks((prev) =>
            prev.map((t) =>
              t.id === item.id
                ? {
                    ...t,
                    coverHash: saved.coverHash ?? t.coverHash,
                    durationSec: saved.durationSec ?? t.durationSec,
                  }
                : t,
            ),
          );
          setQueue((prev) =>
            prev.map((t) =>
              t.id === item.id
                ? {
                    ...t,
                    coverHash: saved.coverHash ?? t.coverHash,
                    durationSec: saved.durationSec ?? t.durationSec,
                  }
                : t,
            ),
          );
        } catch {
          // ignore transient cover save error
        }
      }
      activeThumbWorkersRef.current = Math.max(0, activeThumbWorkersRef.current - 1);
    };

    while (activeThumbWorkersRef.current < 2 && thumbQueueRef.current.length > 0) {
      activeThumbWorkersRef.current += 1;
      void runWorker();
    }
  }, []);

  useEffect(() => {
    let added = false;
    for (const item of [...tracks, ...queue]) {
      const needsInfo = item.kind === 'video' && (!item.coverHash || !item.durationSec || item.durationSec <= 0);
      if (needsInfo && !thumbSeenIdsRef.current.has(item.id)) {
        thumbSeenIdsRef.current.add(item.id);
        thumbQueueRef.current.push(item);
        added = true;
      }
    }
    if (added) {
      pumpVideoThumbQueue();
    }
  }, [tracks, queue, pumpVideoThumbQueue]);

  const loadAndPlayItem = useCallback(
    async (item: MediaItem) => {
      setPlaybackError(null);
      const savedPos = playbackStateRef.current.resumePositions[item.id] ?? 0;
      const startAtSec = item.kind === 'video' && savedPos > 5 ? savedPos : 0;

      await loadItemIntoEngine(engine, item, startAtSec, setDuration);
      engine.setPlaybackRate(item.kind === 'video' ? playbackRate : 1);
      if (item.kind === 'audio' && playbackRate !== 1) {
        setPlaybackRate(1);
      }

      try {
        await engine.play();
      } catch {
        // Ignore autoplay interruption when rapidly skipping
      }

      persistPlaybackState((prev) => ({
        ...prev,
        recentIds: [item.id, ...prev.recentIds.filter((id) => id !== item.id)].slice(0, 40),
        totalPlayCount: (prev.totalPlayCount ?? 0) + 1,
      }));
    },
    [engine, persistPlaybackState, playbackRate],
  );

  const playTracks = useCallback(
    async (items: MediaItem[], startIndex = 0, goToStageIfVideo = true) => {
      if (items.length === 0) return;
      const safeIdx = Math.max(0, Math.min(startIndex, items.length - 1));
      const target = items[safeIdx];
      setQueue(items);
      setCurrentIndex(safeIdx);
      if (goToStageIfVideo && target.kind === 'video') {
        navigate('now-playing');
      }
      await loadAndPlayItem(target);
    },
    [loadAndPlayItem, navigate],
  );

  const playNext = useCallback(async () => {
    if (queue.length === 0) return;
    const { repeatMode, shuffle } = playbackStateRef.current;
    if (repeatMode === 'one' && currentTrack) {
      engine.seek(0);
      await engine.play();
      return;
    }

    let nextIdx = currentIndex + 1;
    if (shuffle && queue.length > 1) {
      let rand = Math.floor(Math.random() * queue.length);
      if (rand === currentIndex) rand = (currentIndex + 1) % queue.length;
      nextIdx = rand;
    } else if (nextIdx >= queue.length) {
      if (repeatMode === 'all') {
        nextIdx = 0;
      } else {
        setIsPlaying(false);
        return;
      }
    }

    setCurrentIndex(nextIdx);
    await loadAndPlayItem(queue[nextIdx]);
  }, [currentIndex, currentTrack, engine, loadAndPlayItem, queue]);

  const playPrev = useCallback(async () => {
    if (queue.length === 0) return;
    if (engine.getCurrentTime() > 4) {
      engine.seek(0);
      return;
    }
    const prevIdx = currentIndex - 1 >= 0 ? currentIndex - 1 : queue.length - 1;
    setCurrentIndex(prevIdx);
    await loadAndPlayItem(queue[prevIdx]);
  }, [currentIndex, engine, loadAndPlayItem, queue]);

  const togglePlayPause = useCallback(async () => {
    if (!currentTrack) return;
    if (engine.isPaused()) {
      await engine.play();
    } else {
      await engine.pause();
    }
  }, [currentTrack, engine]);

  const seek = useCallback(
    (sec: number) => {
      engine.seek(sec);
      setCurrentTime(sec);
    },
    [engine],
  );

  // Subscribe to PlaybackEngine events & auto-save video resume position
  const lastResumeSaveRef = useRef<number>(0);
  useEffect(() => {
    const unsubs = [
      engine.on('timeupdate', () => {
        const t = engine.getCurrentTime();
        const d = engine.getDuration();
        setCurrentTime(t);
      const now = Date.now();
      if (currentTrack && now - lastResumeSaveRef.current > 4500) {
        lastResumeSaveRef.current = now;
        persistPlaybackState((prev) => {
          const nextMap = { ...prev.resumePositions };
          if ((currentTrack.kind === 'video' && d > 300) || d > 900) {
            if (d > 0 && t > d - 15) {
              delete nextMap[currentTrack.id];
            } else if (t > 5) {
              nextMap[currentTrack.id] = Math.floor(t);
            }
          }
          return {
            ...prev,
            resumePositions: nextMap,
            lastTrackId: currentTrack.id,
            lastPositionSec: Math.floor(t),
          };
        });
      }
      }),
      engine.on('durationchange', () => setDuration(engine.getDuration())),
      engine.on('playing', () => setIsPlaying(true)),
      engine.on('pause', () => setIsPlaying(false)),
      engine.on('ended', () => {
        if (currentTrack) {
          persistPlaybackState((prev) => {
            if (!(currentTrack.id in prev.resumePositions)) return prev;
            const nextMap = { ...prev.resumePositions };
            delete nextMap[currentTrack.id];
            return { ...prev, resumePositions: nextMap };
          });
        }
        void playNext();
      }),
      engine.on('error', (payload) => {
        const info = payload as PlaybackErrorInfo | undefined;
        setPlaybackError(info?.message ?? '播放失败，请检查文件格式或路径是否存在。');
        setIsPlaying(false);
      }),
    ];
    return () => unsubs.forEach((u) => u());
  }, [currentTrack, engine, persistPlaybackState, playNext]);

  // Windows SMTC MediaSession integration
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    if (!currentTrack) {
      navigator.mediaSession.metadata = null;
      return;
    }

    const coverUrl = buildCoverUrl(currentTrack.coverHash);
    navigator.mediaSession.metadata = new MediaMetadata({
      title: currentTrack.title,
      artist: currentTrack.artist,
      album: currentTrack.album,
      artwork: coverUrl ? [{ src: coverUrl, sizes: '512x512', type: 'image/jpeg' }] : [],
    });

    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    navigator.mediaSession.setActionHandler('play', () => void togglePlayPause());
    navigator.mediaSession.setActionHandler('pause', () => void togglePlayPause());
    navigator.mediaSession.setActionHandler('previoustrack', () => void playPrev());
    navigator.mediaSession.setActionHandler('nexttrack', () => void playNext());
    navigator.mediaSession.setActionHandler('seekto', (details) => {
      if (typeof details.seekTime === 'number') seek(details.seekTime);
    });
  }, [currentTrack, isPlaying, playNext, playPrev, seek, togglePlayPause]);

  // Lyrics parsing & active line computation
  const parsedLyrics = useMemo(() => parseLrc(lyricsResult?.rawText), [lyricsResult?.rawText]);
  const currentLyricOffsetMs = currentTrack
    ? playbackState.lyricOffsetsMs[currentTrack.id] ?? 0
    : 0;
  const activeLyricIndex = useMemo(() => {
    if (!parsedLyrics.synced) return -1;
    return findActiveLyricIndex(parsedLyrics.lines, currentTime * 1000 + currentLyricOffsetMs);
  }, [parsedLyrics, currentTime, currentLyricOffsetMs]);

  // Volume / Repeat / Shuffle / Rate
  const setVolume = useCallback(
    (vol: number) => {
      const clamped = Math.max(0, Math.min(1, vol));
      engine.setVolume(clamped);
      if (clamped > 0 && playbackStateRef.current.lastMuted) {
        engine.setMuted(false);
      }
      persistPlaybackState((prev) => ({
        ...prev,
        lastVolume: clamped,
        lastMuted: clamped === 0 ? true : false,
      }));
    },
    [engine, persistPlaybackState],
  );

  const toggleMute = useCallback(() => {
    const nextMuted = !playbackStateRef.current.lastMuted;
    engine.setMuted(nextMuted);
    persistPlaybackState((prev) => ({ ...prev, lastMuted: nextMuted }));
  }, [engine, persistPlaybackState]);

  const cycleRepeatMode = useCallback(() => {
    const order: RepeatMode[] = ['off', 'all', 'one'];
    persistPlaybackState((prev) => {
      const next = order[(order.indexOf(prev.repeatMode) + 1) % order.length];
      return { ...prev, repeatMode: next };
    });
  }, [persistPlaybackState]);

  const toggleShuffle = useCallback(() => {
    persistPlaybackState((prev) => ({ ...prev, shuffle: !prev.shuffle }));
  }, [persistPlaybackState]);

  const setRate = useCallback(
    (rate: number) => {
      setPlaybackRate(rate);
      engine.setPlaybackRate(rate);
    },
    [engine],
  );

  // Persist queue & current track whenever queue or active item changes
  useEffect(() => {
    if (queue.length === 0) return;
    const ids = queue.map((q) => q.id).slice(0, 120);
    const activeId = currentTrack?.id ?? null;
    persistPlaybackState((prev) => {
      if (
        prev.lastTrackId === activeId &&
        prev.lastQueueIds.length === ids.length &&
        prev.lastQueueIds.every((v, i) => v === ids[i])
      ) {
        return prev;
      }
      return {
        ...prev,
        lastQueueIds: ids,
        lastTrackId: activeId,
      };
    });
  }, [queue, currentTrack?.id, persistPlaybackState]);

  const enqueueTracks = useCallback((items: MediaItem[]) => {
    if (items.length === 0) return;
    setQueue((prev) => {
      if (prev.length === 0) {
        setCurrentIndex(0);
        void loadAndPlayItem(items[0]);
        return items;
      }
      return [...prev, ...items];
    });
  }, [loadAndPlayItem]);

  const playNextInQueue = useCallback(
    (item: MediaItem) => {
      setQueue((prev) => {
        if (prev.length === 0 || currentIndex < 0) {
          setCurrentIndex(0);
          void loadAndPlayItem(item);
          return [item];
        }
        const copy = [...prev];
        copy.splice(currentIndex + 1, 0, item);
        return copy;
      });
    },
    [currentIndex, loadAndPlayItem],
  );

  const removeFromQueue = useCallback((idx: number) => {
    setQueue((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      if (idx < currentIndex) {
        setCurrentIndex((ci) => Math.max(0, ci - 1));
      } else if (idx === currentIndex) {
        if (next.length === 0) {
          setCurrentIndex(-1);
          void engine.pause();
        } else {
          const newIdx = Math.min(idx, next.length - 1);
          setCurrentIndex(newIdx);
          void loadAndPlayItem(next[newIdx]);
        }
      }
      return next;
    });
  }, [currentIndex, engine, loadAndPlayItem]);

  const moveQueueItem = useCallback((from: number, to: number) => {
    setQueue((prev) => {
      if (to < 0 || to >= prev.length || from === to) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(from, 1);
      copy.splice(to, 0, moved);

      setCurrentIndex((ci) => {
        if (ci === from) return to;
        if (from < ci && to >= ci) return ci - 1;
        if (from > ci && to <= ci) return ci + 1;
        return ci;
      });
      return copy;
    });
  }, []);

  const clearQueue = useCallback(() => {
    setQueue([]);
    setCurrentIndex(-1);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    engine.destroy();
  }, [engine]);

  const toggleFavorite = useCallback(
    (trackId: string) => {
      persistPlaybackState((prev) => {
        const exists = prev.favorites.includes(trackId);
        return {
          ...prev,
          favorites: exists
            ? prev.favorites.filter((id) => id !== trackId)
            : [trackId, ...prev.favorites],
        };
      });
    },
    [persistPlaybackState],
  );

  // Library, Settings, Lyrics, Subtitles, Playlists
  const openLocalFiles = useCallback(async () => {
    const items = await window.lightPlayer.openFiles();
    if (items.length > 0) {
      await playTracks(items, 0, true);
    }
  }, [playTracks]);

  const addLibraryFolder = useCallback(async () => {
    const res = await window.lightPlayer.addFolder();
    if (res) {
      setRoots(res.roots);
      setTracks(res.tracks);
      if (res.roots.length > 0) {
        setActiveFolderPath(res.roots[res.roots.length - 1].path);
        navigate('folders');
      }
    }
  }, [navigate]);

  const removeLibraryRoot = useCallback(async (rootId: string) => {
    const res = await window.lightPlayer.removeRoot(rootId);
    setRoots(res.roots);
    setTracks(res.tracks);
  }, []);

  const togglePinRoot = useCallback(async (rootId: string) => {
    const nextRoots = await window.lightPlayer.togglePinRoot(rootId);
    setRoots(nextRoots);
  }, []);

  const rescanLibrary = useCallback(async () => {
    const res = await window.lightPlayer.scanLibrary();
    setRoots(res.roots);
    setTracks(res.tracks);
  }, []);

  const updateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      void window.lightPlayer.saveSettings(next);
      return next;
    });
  }, []);

  const bindCustomLyrics = useCallback(
    async (providedPath?: string) => {
      if (!currentTrack) return;
      const lrcPath = providedPath ?? (await window.lightPlayer.pickLyricsFile());
      if (!lrcPath) return;
      const res = await window.lightPlayer.bindLyricsFile(currentTrack.id, currentTrack.path, lrcPath);
      setLyricsResult(res);
      persistPlaybackState((prev) => ({
        ...prev,
        customLyricBindings: {
          ...prev.customLyricBindings,
          [currentTrack.id]: lrcPath,
        },
      }));
    },
    [currentTrack, persistPlaybackState],
  );

  const bindLyricsForTrack = useCallback(
    async (item: MediaItem) => {
      const lrcPath = await window.lightPlayer.pickLyricsFile();
      if (!lrcPath) return;
      const res = await window.lightPlayer.bindLyricsFile(item.id, item.path, lrcPath);
      if (currentTrack?.id === item.id) {
        setLyricsResult(res);
      }
      persistPlaybackState((prev) => ({
        ...prev,
        customLyricBindings: {
          ...prev.customLyricBindings,
          [item.id]: lrcPath,
        },
      }));
    },
    [currentTrack?.id, persistPlaybackState],
  );

  const openContextMenu = useCallback((e: React.MouseEvent, item: MediaItem) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ x: e.clientX, y: e.clientY, item });
  }, []);

  const closeContextMenu = useCallback(() => {
    setContextMenu(null);
  }, []);

  const setEqPreset = useCallback(
    (presetId: string, bands: number[]) => {
      engine.setEqBands(bands);
      void updateSettings({ eqPreset: presetId, eqBands: bands });
    },
    [engine, updateSettings],
  );

  const adjustLyricOffset = useCallback(
    (deltaMs: number, reset = false) => {
      if (!currentTrack) return;
      persistPlaybackState((prev) => {
        const nextVal = reset ? 0 : (prev.lyricOffsetsMs[currentTrack.id] ?? 0) + deltaMs;
        return {
          ...prev,
          lyricOffsetsMs: {
            ...prev.lyricOffsetsMs,
            [currentTrack.id]: nextVal,
          },
        };
      });
    },
    [currentTrack, persistPlaybackState],
  );

  const pickSubtitle = useCallback(async () => {
    const sub = await window.lightPlayer.pickSubtitleFile();
    if (!sub) return;
    setActiveSubtitle(sub);
    setSubtitleEnabled(true);
    engine.setSubtitleTrack({ label: sub.label, vttContent: sub.vttContent });
    engine.setSubtitleEnabled(true);
  }, [engine]);

  const toggleSubtitleEnabled = useCallback(() => {
    setSubtitleEnabled((prev) => {
      const next = !prev;
      engine.setSubtitleEnabled(next);
      return next;
    });
  }, [engine]);

  const createPlaylist = useCallback((name: string): string | null => {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const newId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setPlaylists((prev) => {
      const next: Playlist[] = [
        ...prev,
        {
          id: newId,
          name: trimmed,
          itemIds: [],
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
      ];
      void window.lightPlayer.savePlaylists(next);
      return next;
    });
    return newId;
  }, []);

  const renamePlaylist = useCallback((id: string, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setPlaylists((prev) => {
      const next = prev.map((p) => (p.id === id ? { ...p, name: trimmed, updatedAt: Date.now() } : p));
      void window.lightPlayer.savePlaylists(next);
      return next;
    });
  }, []);

  const deletePlaylist = useCallback((id: string) => {
    setPlaylists((prev) => {
      const next = prev.filter((p) => p.id !== id);
      void window.lightPlayer.savePlaylists(next);
      return next;
    });
  }, []);

  const addToPlaylist = useCallback((playlistId: string, itemIds: string[]) => {
    setPlaylists((prev) => {
      const next = prev.map((p) => {
        if (p.id !== playlistId) return p;
        const merged = Array.from(new Set([...p.itemIds, ...itemIds]));
        return { ...p, itemIds: merged, updatedAt: Date.now() };
      });
      void window.lightPlayer.savePlaylists(next);
      return next;
    });
  }, []);

  const removeFromPlaylist = useCallback((playlistId: string, itemId: string) => {
    setPlaylists((prev) => {
      const next = prev.map((p) => {
        if (p.id !== playlistId) return p;
        return { ...p, itemIds: p.itemIds.filter((x) => x !== itemId), updatedAt: Date.now() };
      });
      void window.lightPlayer.savePlaylists(next);
      return next;
    });
  }, []);

  const refreshCacheStats = useCallback(async () => {
    const stats = await window.lightPlayer.getCacheStats();
    setCacheStats(stats);
  }, []);

  const clearCache = useCallback(async () => {
    const stats = await window.lightPlayer.clearCache();
    setCacheStats(stats);
  }, []);

  const toggleCompactMode = useCallback(async () => {
    const next = !compactMode;
    setCompactMode(next);
    await window.lightPlayer.windowControl({
      type: 'setCompactMode',
      enabled: next,
      kind: currentTrack?.kind ?? 'audio',
    });
  }, [compactMode, currentTrack?.kind]);

  useEffect(() => {
    if (!compactMode) return;
    void window.lightPlayer.windowControl({
      type: 'setCompactMode',
      enabled: true,
      kind: currentTrack?.kind ?? 'audio',
    });
  }, [compactMode, currentTrack?.kind]);

  const getPreciseTimeSec = useCallback(() => engine.getCurrentTime(), [engine]);

  const toggleFullscreen = useCallback(() => {
    const next = !isFullscreen;
    setIsFullscreen(next);
    void window.lightPlayer.windowControl({ type: 'setVideoFullscreen', enabled: next }).then((s) => {
      setIsMaximized(s.isMaximized);
      setIsFullscreen(s.isVideoFullscreen);
      setCompactMode(s.compact);
    });
  }, [isFullscreen]);

  const attachVideoHost = useCallback(
    (el: HTMLElement | null) => {
      engine.attachVideoHost(el);
    },
    [engine],
  );

  // Drag & Drop handler (supports media files + .lrc + .srt/.vtt)
  const handleDroppedFiles = useCallback(
    async (files: FileList) => {
      const paths: string[] = [];
      for (let i = 0; i < files.length; i++) {
        const fp = window.lightPlayer.getPathForFile(files[i]);
        if (fp) paths.push(fp);
      }
      if (paths.length === 0) return;

      const lrcFiles = paths.filter((p) => /\.(lrc|txt)$/i.test(p));
      if (lrcFiles.length > 0 && currentTrack?.kind === 'audio') {
        await bindCustomLyrics(lrcFiles[0]);
      }

      const subFiles = paths.filter((p) => /\.(srt|vtt)$/i.test(p));
      if (subFiles.length > 0 && currentTrack?.kind === 'video') {
        const sub = await window.lightPlayer.loadSubtitleFile(subFiles[0]);
        if (sub) {
          setActiveSubtitle(sub);
          setSubtitleEnabled(true);
          engine.setSubtitleTrack({ label: sub.label, vttContent: sub.vttContent });
          engine.setSubtitleEnabled(true);
        }
      }

      const mediaPaths = paths.filter((p) => !/\.(lrc|txt|srt|vtt)$/i.test(p));
      if (mediaPaths.length > 0) {
        const inspected = await window.lightPlayer.inspectPaths(mediaPaths);
        if (inspected.length > 0) {
          await playTracks(inspected, 0, true);
        }
      }
    },
    [bindCustomLyrics, currentTrack?.kind, engine, playTracks],
  );

  // Global keyboard shortcuts (including Light Suite shared F11 / Esc muscle memory)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'F11') {
        e.preventDefault();
        toggleFullscreen();
        return;
      }

      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        if (e.key === 'Escape') {
          const inputEl = e.target as HTMLInputElement;
          inputEl.blur();
          if (activeView === 'search' && !inputEl.value.trim()) {
            if (navHistory.length > 1) goBack();
            else navigate('home');
          }
        }
        return;
      }

      if (e.ctrlKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        const input = document.getElementById('lp-global-search');
        input?.focus();
        return;
      }

      switch (e.code) {
        case 'Space':
          e.preventDefault();
          void togglePlayPause();
          break;
        case 'ArrowLeft':
          e.preventDefault();
          seek(Math.max(0, engine.getCurrentTime() - 5));
          break;
        case 'ArrowRight':
          e.preventDefault();
          seek(engine.getCurrentTime() + 5);
          break;
        case 'ArrowUp':
          e.preventDefault();
          setVolume(playbackStateRef.current.lastVolume + 0.05);
          break;
        case 'ArrowDown':
          e.preventDefault();
          setVolume(playbackStateRef.current.lastVolume - 0.05);
          break;
        case 'KeyM':
          toggleMute();
          break;
        case 'KeyF':
          if (currentTrack?.kind === 'video' && activeView === 'now-playing') {
            toggleFullscreen();
          }
          break;
        case 'KeyL':
          if (activeView === 'now-playing') {
            setShowLyricsInStage((s) => !s);
          } else {
            void updateSettings({ showMiniLyricsInBar: !settings.showMiniLyricsInBar });
          }
          break;
        case 'Escape':
          if (contextMenu) {
            closeContextMenu();
          } else if (isQueueOpen) {
            setIsQueueOpen(false);
          } else if (isFullscreen) {
            toggleFullscreen();
          } else if (compactMode) {
            void toggleCompactMode();
          } else if (activeView === 'search') {
            setSearchQuery('');
            if (navHistory.length > 1) goBack();
            else navigate('home');
          } else if (activeView === 'settings' || activeView === 'now-playing') {
            if (navHistory.length > 1) goBack();
            else navigate('home');
          }
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeView,
    closeContextMenu,
    compactMode,
    contextMenu,
    currentTrack?.kind,
    engine,
    goBack,
    isFullscreen,
    isQueueOpen,
    navHistory.length,
    navigate,
    seek,
    setVolume,
    settings.showMiniLyricsInBar,
    toggleCompactMode,
    toggleFullscreen,
    toggleMute,
    togglePlayPause,
    updateSettings,
  ]);

  const value: PlayerContextValue = {
    resolvedTheme,
    activeView,
    navigate,
    goBack,
    canGoBack: navHistory.length > 1,
    searchQuery,
    setSearchQuery,
    activeFolderPath,
    setActiveFolderPath,

    tracks,
    roots,
    playlists,
    settings,
    playbackState,
    scanProgress,
    cacheStats,

    queue,
    currentIndex,
    currentTrack,
    isPlaying,
    currentTime,
    getPreciseTimeSec,
    duration,
    playbackRate,
    playbackError,
    clearPlaybackError: () => setPlaybackError(null),

    lyricsResult,
    parsedLyrics,
    activeLyricIndex,
    currentLyricOffsetMs,
    activeSubtitle,
    subtitleEnabled,

    isQueueOpen,
    setIsQueueOpen,
    compactMode,
    toggleCompactMode,
    isMaximized,
    isFullscreen,
    toggleFullscreen,
    showLyricsInStage,
    setShowLyricsInStage,
    attachVideoHost,

    playTracks,
    togglePlayPause,
    playNext,
    playPrev,
    seek,
    setVolume,
    toggleMute,
    cycleRepeatMode,
    toggleShuffle,
    setRate,
    enqueueTracks,
    playNextInQueue,
    removeFromQueue,
    moveQueueItem,
    clearQueue,
    toggleFavorite,

    contextMenu,
    openContextMenu,
    closeContextMenu,
    setEqPreset,

    openLocalFiles,
    addLibraryFolder,
    removeLibraryRoot,
    togglePinRoot,
    rescanLibrary,
    updateSettings,
    bindCustomLyrics,
    bindLyricsForTrack,
    adjustLyricOffset,
    pickSubtitle,
    toggleSubtitleEnabled,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    addToPlaylist,
    removeFromPlaylist,
    refreshCacheStats,
    clearCache,
    handleDroppedFiles,
  };

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
};

export function usePlayer(): PlayerContextValue {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used inside PlayerProvider');
  return ctx;
}
