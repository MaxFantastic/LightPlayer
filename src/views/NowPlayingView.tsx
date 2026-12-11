import React, { useEffect, useRef, useState } from 'react';
import {
  Captions,
  Disc3,
  FileText,
  Maximize2,
  Mic2,
  Minimize2,
  Music,
  RotateCcw,
} from 'lucide-react';
import { findActiveLyricIndex } from '../engine/lrcParser';
import { usePlayer } from '../state/PlayerContext';
import { buildCoverUrl } from '../utils/format';

interface NowPlayingViewProps {
  onVideoActivityChange?: (idleHidden: boolean) => void;
}

export const NowPlayingView: React.FC<NowPlayingViewProps> = ({ onVideoActivityChange }) => {
  const {
    currentTrack,
    isPlaying,
    getPreciseTimeSec,
    lyricsResult,
    parsedLyrics,
    activeLyricIndex,
    currentLyricOffsetMs,
    showLyricsInStage,
    setShowLyricsInStage,
    seek,
    bindCustomLyrics,
    adjustLyricOffset,
    attachVideoHost,
    isFullscreen,
    toggleFullscreen,
    activeSubtitle,
    subtitleEnabled,
    toggleSubtitleEnabled,
    pickSubtitle,
    openLocalFiles,
  } = usePlayer();

  const videoHostRef = useRef<HTMLDivElement | null>(null);
  const lyricsScrollRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<(HTMLDivElement | null)[]>([]);
  const scrollAnimRafRef = useRef<number | null>(null);
  const [userScrolling, setUserScrolling] = useState(false);
  const [videoIdle, setVideoIdle] = useState(false);
  const [liveLyricIndex, setLiveLyricIndex] = useState<number>(activeLyricIndex);
  const scrollCooldownRef = useRef<number | null>(null);
  const idleTimerRef = useRef<number | null>(null);

  const isVideo = currentTrack?.kind === 'video';
  const coverUrl = buildCoverUrl(currentTrack?.coverHash);

  // Sync local index when paused, track changes, or offset changes
  useEffect(() => {
    setLiveLyricIndex(activeLyricIndex);
  }, [activeLyricIndex]);

  // 60Hz precision lyric index tracking while playing
  useEffect(() => {
    if (isVideo || !isPlaying || !parsedLyrics.synced || parsedLyrics.lines.length === 0) {
      return;
    }

    let rafId = 0;
    const tick = () => {
      const idx = findActiveLyricIndex(
        parsedLyrics.lines,
        getPreciseTimeSec() * 1000 + currentLyricOffsetMs,
      );
      setLiveLyricIndex((prev) => (prev === idx ? prev : idx));
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isVideo, isPlaying, parsedLyrics, getPreciseTimeSec, currentLyricOffsetMs]);

  const displayLyricIndex = liveLyricIndex;

  // Mount video DOM element when playing video in stage
  useEffect(() => {
    if (isVideo && videoHostRef.current) {
      attachVideoHost(videoHostRef.current);
    }
  }, [isVideo, attachVideoHost, currentTrack?.id]);

  // Video mouse idle auto-hide (2 seconds)
  useEffect(() => {
    if (!isVideo) {
      setVideoIdle(false);
      onVideoActivityChange?.(false);
      return;
    }

    const wakeUp = () => {
      setVideoIdle(false);
      onVideoActivityChange?.(false);
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = window.setTimeout(() => {
        setVideoIdle(true);
        onVideoActivityChange?.(true);
      }, 2000);
    };

    wakeUp();
    window.addEventListener('mousemove', wakeUp);
    window.addEventListener('keydown', wakeUp);
    return () => {
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
      window.removeEventListener('mousemove', wakeUp);
      window.removeEventListener('keydown', wakeUp);
      setVideoIdle(false);
      onVideoActivityChange?.(false);
    };
  }, [isVideo, onVideoActivityChange]);

  // Silky custom rAF easeOutQuart vertical scroll for lyrics
  useEffect(() => {
    if (userScrolling || !parsedLyrics.synced || displayLyricIndex < 0) return;
    const container = lyricsScrollRef.current;
    const el = lineRefs.current[displayLyricIndex];
    if (!container || !el) return;

    if (scrollAnimRafRef.current) {
      cancelAnimationFrame(scrollAnimRafRef.current);
      scrollAnimRafRef.current = null;
    }

    const startTop = container.scrollTop;
    const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
    const rawTarget = el.offsetTop - container.clientHeight * 0.36 + el.offsetHeight / 2;
    const targetTop = Math.max(0, Math.min(maxScroll, rawTarget));
    const delta = targetTop - startTop;
    if (Math.abs(delta) < 1) return;

    const durationMs = 440;
    const startTime = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - t, 4);
      container.scrollTop = startTop + delta * eased;
      if (t < 1) {
        scrollAnimRafRef.current = requestAnimationFrame(step);
      } else {
        scrollAnimRafRef.current = null;
      }
    };

    scrollAnimRafRef.current = requestAnimationFrame(step);
    return () => {
      if (scrollAnimRafRef.current) {
        cancelAnimationFrame(scrollAnimRafRef.current);
        scrollAnimRafRef.current = null;
      }
    };
  }, [displayLyricIndex, parsedLyrics.synced, userScrolling]);

  const handleManualScroll = () => {
    if (scrollAnimRafRef.current) {
      cancelAnimationFrame(scrollAnimRafRef.current);
      scrollAnimRafRef.current = null;
    }
    setUserScrolling(true);
    if (scrollCooldownRef.current) window.clearTimeout(scrollCooldownRef.current);
    scrollCooldownRef.current = window.setTimeout(() => {
      setUserScrolling(false);
    }, 3000);
  };

  if (!currentTrack) {
    return (
      <div
        className="view-scroll"
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 14,
          textAlign: 'center',
        }}
      >
        <Disc3 size={52} style={{ color: 'var(--text-muted)' }} />
        <div style={{ fontSize: 20, fontWeight: 600 }}>当前没有正在播放的媒体</div>
        <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
          打开本地音视频文件，或直接把文件拖进 LightPlayer 窗口即可播放
        </div>
        <button className="glass-button glass-button-primary" onClick={() => void openLocalFiles()}>
          选择文件播放
        </button>
      </div>
    );
  }

  if (isVideo) {
    return (
      <div className={`video-stage${videoIdle ? ' is-idle' : ''}`} onDoubleClick={toggleFullscreen}>
        <div ref={videoHostRef} className="video-host-mount" />

        <div className={`video-stage-actions${videoIdle ? ' is-auto-hidden' : ''}`}>
          <button
            className="glass-button"
            style={{ background: 'rgba(12,16,26,0.72)', color: '#fff' }}
            onClick={(e) => {
              e.currentTarget.blur();
              void pickSubtitle();
            }}
          >
            <Captions size={14} />
            <span>{activeSubtitle ? `字幕: ${activeSubtitle.label}` : '加载字幕 (.srt/.vtt)'}</span>
          </button>
          {activeSubtitle && (
            <button
              className="glass-button"
              style={{ background: 'rgba(12,16,26,0.72)', color: '#fff' }}
              onClick={(e) => {
                e.currentTarget.blur();
                toggleSubtitleEnabled();
              }}
            >
              {subtitleEnabled ? '隐藏字幕' : '显示字幕'}
            </button>
          )}
          <button
            className="glass-button"
            style={{ background: 'rgba(12,16,26,0.72)', color: '#fff' }}
            onClick={(e) => {
              e.currentTarget.blur();
              toggleFullscreen();
            }}
          >
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            <span>{isFullscreen ? '退出全屏' : '全屏'}</span>
          </button>
        </div>
      </div>
    );
  }

  const sourceLabel =
    lyricsResult?.source === 'custom'
      ? '手动关联 .lrc'
      : lyricsResult?.source === 'embedded'
        ? '内嵌歌词'
        : lyricsResult?.source === 'sidecar'
          ? '同目录 .lrc'
          : '未找到本地歌词';

  return (
    <div className={`now-playing-audio${showLyricsInStage ? '' : ' is-cover-only'}`}>
      <div className="cover-column">
        <div className="hero-cover">
          {coverUrl ? (
            <img src={coverUrl} alt={currentTrack.title} />
          ) : (
            <Music size={72} style={{ color: 'var(--text-muted)' }} />
          )}
        </div>

        <div className="hero-meta">
          <div className="hero-title">{currentTrack.title}</div>
          <div className="hero-sub">
            {currentTrack.artist} · {currentTrack.album}
          </div>
        </div>

        <div className="hero-actions">
          <button
            className={`glass-button${showLyricsInStage ? ' glass-button-primary' : ''}`}
            onClick={() => setShowLyricsInStage(!showLyricsInStage)}
          >
            <Mic2 size={14} />
            <span>{showLyricsInStage ? '切换纯封面' : '显示沉浸歌词'}</span>
          </button>

          <button className="glass-button" onClick={() => void bindCustomLyrics()}>
            <FileText size={14} />
            <span>关联 .lrc 歌词</span>
          </button>
        </div>
      </div>

      {showLyricsInStage && (
        <div className="lyrics-column">
          <div className="lyrics-toolbar">
            <span className="glass-badge">
              来源：{sourceLabel}
              {currentLyricOffsetMs !== 0 &&
                ` · 偏移 ${currentLyricOffsetMs > 0 ? '+' : ''}${(currentLyricOffsetMs / 1000).toFixed(1)}s`}
            </span>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                className="glass-button"
                style={{ height: 28, padding: '0 10px', fontSize: 12 }}
                title="歌词提前 0.5 秒"
                onClick={() => adjustLyricOffset(-500)}
              >
                -0.5s
              </button>
              <button
                className="glass-button"
                style={{ height: 28, padding: '0 10px', fontSize: 12 }}
                title="歌词延后 0.5 秒"
                onClick={() => adjustLyricOffset(500)}
              >
                +0.5s
              </button>
              {currentLyricOffsetMs !== 0 && (
                <button
                  className="icon-btn"
                  style={{ width: 28, height: 28 }}
                  title="重置歌词偏移"
                  onClick={() => adjustLyricOffset(0, true)}
                >
                  <RotateCcw size={13} />
                </button>
              )}
            </div>
          </div>

          {parsedLyrics.lines.length === 0 ? (
            <div
              className="glass-card"
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 12,
                padding: 28,
                textAlign: 'center',
              }}
            >
              <Mic2 size={36} style={{ color: 'var(--text-muted)' }} />
              <div style={{ fontSize: 16, fontWeight: 600 }}>暂未匹配到歌词</div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', maxWidth: 360 }}>
                支持自动读取音频内嵌歌词，以及同目录下同名 `.lrc` 文件（UTF-8 / GBK 自动防乱码）。你也可以直接把 `.lrc` 拖进窗口。
              </div>
              <button className="glass-button glass-button-primary" onClick={() => void bindCustomLyrics()}>
                手动选择 .lrc 歌词文件
              </button>
            </div>
          ) : (
            <div
              ref={lyricsScrollRef}
              className="lyrics-scroll"
              onWheel={handleManualScroll}
              onTouchMove={handleManualScroll}
            >
              {parsedLyrics.lines.map((line, idx) => {
                const isActive = parsedLyrics.synced && idx === displayLyricIndex;
                const dist =
                  parsedLyrics.synced && displayLyricIndex >= 0
                    ? Math.min(3, Math.abs(idx - displayLyricIndex))
                    : 1;
                return (
                  <div
                    key={`${line.timeMs}-${idx}`}
                    ref={(el) => {
                      lineRefs.current[idx] = el;
                    }}
                    data-distance={dist}
                    className={`lyric-line${isActive ? ' is-active' : ''}`}
                    role={parsedLyrics.synced ? 'button' : undefined}
                    tabIndex={parsedLyrics.synced ? 0 : undefined}
                    onClick={() => {
                      if (parsedLyrics.synced) {
                        seek(Math.max(0, (line.timeMs - currentLyricOffsetMs) / 1000));
                        setUserScrolling(false);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (
                        parsedLyrics.synced &&
                        e.target === e.currentTarget &&
                        (e.key === 'Enter' || e.key === ' ')
                      ) {
                        e.preventDefault();
                        seek(Math.max(0, (line.timeMs - currentLyricOffsetMs) / 1000));
                        setUserScrolling(false);
                      }
                    }}
                  >
                    <div className="lyric-main-text">{line.text}</div>
                    {line.translation && <div className="lyric-trans-text">{line.translation}</div>}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
