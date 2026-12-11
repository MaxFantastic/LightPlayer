import React, { useEffect, useRef, useState } from 'react';
import {
  Captions,
  Film,
  Heart,
  ListOrdered,
  Maximize2,
  Mic2,
  Minimize2,
  Music,
  Pause,
  PictureInPicture2,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { EqPopover } from './EqPopover';
import { usePlayer } from '../state/PlayerContext';
import { buildCoverUrl, formatDuration } from '../utils/format';

interface TransportBarProps {
  overlay?: boolean;
  autoHidden?: boolean;
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export const TransportBar: React.FC<TransportBarProps> = ({ overlay, autoHidden }) => {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    playbackState,
    playbackRate,
    parsedLyrics,
    activeLyricIndex,
    settings,
    activeView,
    navigate,
    togglePlayPause,
    playNext,
    playPrev,
    seek,
    setVolume,
    toggleMute,
    cycleRepeatMode,
    toggleShuffle,
    setRate,
    toggleFavorite,
    isQueueOpen,
    setIsQueueOpen,
    showLyricsInStage,
    setShowLyricsInStage,
    activeSubtitle,
    subtitleEnabled,
    toggleSubtitleEnabled,
    pickSubtitle,
    isFullscreen,
    toggleFullscreen,
    toggleCompactMode,
  } = usePlayer();

  // Scrubbing preview state: dragging updates preview timestamp ONLY, actual seek fires on release
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubTime, setScrubTime] = useState(0);
  const [hoverInfo, setHoverInfo] = useState<{ pct: number; time: number } | null>(null);
  const [eqOpen, setEqOpen] = useState(false);
  const isScrubbingRef = useRef(false);
  const scrubTimeRef = useRef(0);
  const isEqActive = settings.eqBands?.some((b) => Math.abs(b) > 0.05) ?? false;

  useEffect(() => {
    if (!isScrubbing) return;

    const commitScrub = () => {
      if (!isScrubbingRef.current) return;
      isScrubbingRef.current = false;
      setIsScrubbing(false);
      seek(scrubTimeRef.current);
    };

    window.addEventListener('pointerup', commitScrub);
    window.addEventListener('pointercancel', commitScrub);
    window.addEventListener('mouseup', commitScrub);
    return () => {
      window.removeEventListener('pointerup', commitScrub);
      window.removeEventListener('pointercancel', commitScrub);
      window.removeEventListener('mouseup', commitScrub);
    };
  }, [isScrubbing, seek]);

  const maxDuration = duration > 0 ? duration : 1;
  const displayedTime = Math.min(isScrubbing ? scrubTime : currentTime, maxDuration);
  const progressPct = Math.max(0, Math.min(100, (displayedTime / maxDuration) * 100));
  const volumeVal = playbackState.lastMuted ? 0 : playbackState.lastVolume;
  const volumePct = Math.max(0, Math.min(100, volumeVal * 100));

  const coverUrl = buildCoverUrl(currentTrack?.coverHash);
  const isFav = currentTrack ? playbackState.favorites.includes(currentTrack.id) : false;
  const activeLyricText =
    currentTrack?.kind === 'audio' &&
    settings.showMiniLyricsInBar &&
    activeLyricIndex >= 0 &&
    activeLyricIndex < parsedLyrics.lines.length
      ? parsedLyrics.lines[activeLyricIndex].text
      : null;

  const nextSpeed = () => {
    const idx = SPEED_OPTIONS.indexOf(playbackRate);
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    setRate(next);
  };

  return (
    <div
      className={`transport-wrap${overlay ? ' is-overlay' : ''}${autoHidden ? ' is-auto-hidden' : ''}`}
    >
      <footer className="transport-bar">
        {/* Left: Cover + Title + Mini Lyric + Heart */}
        <div className="transport-left">
          <div
            className="transport-art"
            role="button"
            tabIndex={0}
            title="打开正在播放"
            aria-label="打开正在播放"
            onClick={() => navigate('now-playing')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                navigate('now-playing');
              }
            }}
          >
            {coverUrl ? (
              <img src={coverUrl} alt={currentTrack?.title ?? ''} />
            ) : currentTrack?.kind === 'video' ? (
              <Film size={22} style={{ color: 'var(--text-secondary)' }} />
            ) : (
              <Music size={22} style={{ color: 'var(--text-secondary)' }} />
            )}
          </div>

          <div className="transport-meta">
            <div
              className="transport-title"
              role="button"
              tabIndex={0}
              aria-label="打开正在播放"
              onClick={() => navigate('now-playing')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  navigate('now-playing');
                }
              }}
            >
              {currentTrack ? currentTrack.title : 'LightPlayer 准备就绪'}
            </div>
            <div className="transport-sub">
              {currentTrack
                ? currentTrack.kind === 'video'
                  ? `视频 · ${currentTrack.fileName}`
                  : `${currentTrack.artist} · ${currentTrack.album}`
                : '从文件夹选一首歌，或拖入音视频开始播放'}
            </div>
            {activeLyricText && activeView !== 'now-playing' && (
              <div className="transport-mini-lyric" title={activeLyricText}>
                {activeLyricText}
              </div>
            )}
          </div>

          {currentTrack && (
            <button
              className={`icon-btn${isFav ? ' is-active' : ''}`}
              title={isFav ? '取消收藏' : '收藏'}
              aria-label={isFav ? '取消收藏' : '收藏'}
              onClick={() => toggleFavorite(currentTrack.id)}
            >
              <Heart size={16} fill={isFav ? 'currentColor' : 'none'} />
            </button>
          )}
        </div>

        {/* Center: Playback Controls + Seekbar */}
        <div className="transport-center">
          <div className="transport-buttons">
            <button className="icon-btn" title="上一曲" aria-label="上一曲" onClick={() => void playPrev()}>
              <SkipBack size={17} />
            </button>

            <button
              className="play-main-btn"
              title={isPlaying ? '暂停 (Space)' : '播放 (Space)'}
              aria-label={isPlaying ? '暂停 (Space)' : '播放 (Space)'}
              onClick={() => void togglePlayPause()}
            >
              {isPlaying ? (
                <Pause size={18} fill="currentColor" />
              ) : (
                <Play size={18} fill="currentColor" style={{ marginLeft: 2 }} />
              )}
            </button>

            <button className="icon-btn" title="下一曲" aria-label="下一曲" onClick={() => void playNext()}>
              <SkipForward size={17} />
            </button>
          </div>

          <div className="seek-row">
            <span className="time-text">{formatDuration(displayedTime)}</span>
            <div
              className="seek-slider-wrap"
              onMouseMove={(e) => {
                if (duration <= 0) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                setHoverInfo({ pct: ratio * 100, time: ratio * duration });
              }}
              onMouseLeave={() => setHoverInfo(null)}
            >
              {hoverInfo && duration > 0 && (
                <div className="seek-hover-tooltip" style={{ left: `${hoverInfo.pct}%` }}>
                  {formatDuration(hoverInfo.time)}
                </div>
              )}
              <input
                type="range"
                className="seek-slider"
                min={0}
                max={maxDuration}
                step={0.1}
                value={displayedTime}
                style={{
                  backgroundImage: `linear-gradient(to right, var(--accent) ${progressPct}%, rgba(148, 163, 184, 0.28) ${progressPct}%)`,
                }}
                onPointerDown={() => {
                  isScrubbingRef.current = true;
                  scrubTimeRef.current = currentTime;
                  setScrubTime(currentTime);
                  setIsScrubbing(true);
                }}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (isScrubbingRef.current) {
                    scrubTimeRef.current = val;
                    setScrubTime(val);
                  } else {
                    seek(val);
                  }
                }}
                aria-label="播放进度"
              />
            </div>
            <span className="time-text" style={{ textAlign: 'right' }}>
              {formatDuration(duration)}
            </span>
          </div>
        </div>

        {/* Right: Adaptive Audio / Video Controls + Volume + Queue */}
        <div className="transport-right">
          {currentTrack?.kind === 'video' ? (
            <>
              <button
                className="glass-button"
                style={{ padding: '0 10px', height: 28, fontSize: 12 }}
                title="切换倍速"
                onClick={nextSpeed}
              >
                {playbackRate}x
              </button>

              <button
                className={`icon-btn${activeSubtitle && subtitleEnabled ? ' is-active' : ''}`}
                title={activeSubtitle ? '切换字幕开关 (右键/点击选字幕)' : '加载外挂字幕 (.srt/.vtt)'}
                aria-label={activeSubtitle ? '切换字幕开关 (右键/点击选字幕)' : '加载外挂字幕 (.srt/.vtt)'}
                onClick={() => {
                  if (activeSubtitle) toggleSubtitleEnabled();
                  else void pickSubtitle();
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  void pickSubtitle();
                }}
              >
                <Captions size={17} />
              </button>

              <button
                className="icon-btn"
                title="置顶迷你小窗"
                aria-label="置顶迷你小窗"
                onClick={() => void toggleCompactMode()}
              >
                <PictureInPicture2 size={16} />
              </button>

              <button
                className={`icon-btn${isFullscreen ? ' is-active' : ''}`}
                title={isFullscreen ? '退出全屏 (Esc/F)' : '全屏播放 (F)'}
                aria-label={isFullscreen ? '退出全屏 (Esc/F)' : '全屏播放 (F)'}
                onClick={toggleFullscreen}
              >
                {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
              </button>
            </>
          ) : (
            <>
              <button
                className={`icon-btn${playbackState.shuffle ? ' is-active' : ''}`}
                title="随机播放"
                aria-label="随机播放"
                onClick={toggleShuffle}
              >
                <Shuffle size={16} />
              </button>

              <button
                className={`icon-btn${playbackState.repeatMode !== 'off' ? ' is-active' : ''}`}
                title={
                  playbackState.repeatMode === 'one'
                    ? '单曲循环'
                    : playbackState.repeatMode === 'all'
                      ? '列表循环'
                      : '顺序播放'
                }
                aria-label={
                  playbackState.repeatMode === 'one'
                    ? '单曲循环'
                    : playbackState.repeatMode === 'all'
                      ? '列表循环'
                      : '顺序播放'
                }
                onClick={cycleRepeatMode}
              >
                {playbackState.repeatMode === 'one' ? <Repeat1 size={16} /> : <Repeat size={16} />}
              </button>

              <button
                className={`icon-btn${activeView === 'now-playing' && showLyricsInStage ? ' is-active' : ''}`}
                title="查看沉浸歌词"
                aria-label="查看沉浸歌词"
                onClick={() => {
                  if (activeView !== 'now-playing') {
                    setShowLyricsInStage(true);
                    navigate('now-playing');
                  } else {
                    setShowLyricsInStage(!showLyricsInStage);
                  }
                }}
              >
                <Mic2 size={16} />
              </button>
            </>
          )}

          <div className="volume-wrap">
            <button
              className="icon-btn"
              title={playbackState.lastMuted ? '取消静音 (M)' : '静音 (M)'}
              aria-label={playbackState.lastMuted ? '取消静音 (M)' : '静音 (M)'}
              onClick={toggleMute}
            >
              {playbackState.lastMuted || playbackState.lastVolume === 0 ? (
                <VolumeX size={16} />
              ) : (
                <Volume2 size={16} />
              )}
            </button>
            <input
              type="range"
              className="seek-slider"
              min={0}
              max={1}
              step={0.01}
              value={volumeVal}
              style={{
                backgroundImage: `linear-gradient(to right, var(--accent) ${volumePct}%, rgba(148, 163, 184, 0.28) ${volumePct}%)`,
              }}
              onChange={(e) => setVolume(Number(e.target.value))}
              aria-label="音量"
            />
          </div>

          <button
            className={`icon-btn${eqOpen || isEqActive ? ' is-active' : ''}`}
            title="音频均衡器 (EQ)"
            aria-label="音频均衡器 (EQ)"
            onClick={() => setEqOpen((o) => !o)}
          >
            <SlidersHorizontal size={16} />
          </button>

          <button
            className={`icon-btn${isQueueOpen ? ' is-active' : ''}`}
            title="播放队列"
            aria-label="播放队列"
            onClick={() => setIsQueueOpen(!isQueueOpen)}
          >
            <ListOrdered size={17} />
          </button>
        </div>
      </footer>
      <EqPopover open={eqOpen} onClose={() => setEqOpen(false)} />
    </div>
  );
};
