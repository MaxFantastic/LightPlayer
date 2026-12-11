import React, { useEffect, useRef } from 'react';
import { GripHorizontal, Maximize2, Music, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';
import { usePlayer } from '../state/PlayerContext';
import { buildCoverUrl } from '../utils/format';

export const CompactOverlayView: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    parsedLyrics,
    activeLyricIndex,
    togglePlayPause,
    playNext,
    playPrev,
    toggleCompactMode,
    attachVideoHost,
  } = usePlayer();

  const videoHostRef = useRef<HTMLDivElement | null>(null);
  const isVideo = currentTrack?.kind === 'video';
  const coverUrl = buildCoverUrl(currentTrack?.coverHash);
  const currentLyric =
    !isVideo && activeLyricIndex >= 0 && activeLyricIndex < parsedLyrics.lines.length
      ? parsedLyrics.lines[activeLyricIndex].text
      : null;

  useEffect(() => {
    if (isVideo && videoHostRef.current) {
      attachVideoHost(videoHostRef.current);
    }
  }, [isVideo, attachVideoHost, currentTrack?.id]);

  return (
    <div className="compact-shell glass-shell">
      <div className="compact-header">
        <div className="compact-drag-label">
          <GripHorizontal size={13} />
          <span>LightPlayer 迷你窗</span>
        </div>

        <div className="compact-header-actions">
          <button
            className="icon-btn"
            style={{ width: 24, height: 24 }}
            title="展开完整窗口"
            aria-label="展开完整窗口"
            onClick={() => void toggleCompactMode()}
          >
            <Maximize2 size={13} />
          </button>
          <button
            className="icon-btn"
            style={{ width: 24, height: 24 }}
            title="关闭"
            aria-label="关闭"
            onClick={() => void window.lightPlayer.windowControl({ type: 'close' })}
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {isVideo ? (
        <div className="compact-video-wrap">
          <div ref={videoHostRef} className="video-host-mount" />
          <div className="compact-video-bar">
            <button
              className="icon-btn"
              style={{ color: '#fff', width: 28, height: 28 }}
              title={isPlaying ? '暂停' : '播放'}
              aria-label={isPlaying ? '暂停' : '播放'}
              onClick={() => void togglePlayPause()}
            >
              {isPlaying ? <Pause size={14} /> : <Play size={14} />}
            </button>
            <span className="compact-video-title">{currentTrack?.title}</span>
            <button
              className="icon-btn"
              style={{ color: '#fff', width: 28, height: 28 }}
              title="展开完整窗口"
              aria-label="展开完整窗口"
              onClick={() => void toggleCompactMode()}
            >
              <Maximize2 size={13} />
            </button>
          </div>
        </div>
      ) : (
        <div className="compact-row">
          <div className="transport-art" style={{ width: 62, height: 62 }}>
            {coverUrl ? <img src={coverUrl} alt="" /> : <Music size={24} />}
          </div>

          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="compact-track-title">
              {currentTrack ? currentTrack.title : 'LightPlayer'}
            </div>
            <div className="compact-track-sub">
              {currentLyric ?? currentTrack?.artist ?? '等待播放'}
            </div>

            <div className="compact-controls">
              <button
                className="icon-btn"
                style={{ width: 28, height: 28 }}
                title="上一首"
                aria-label="上一首"
                onClick={() => void playPrev()}
              >
                <SkipBack size={14} />
              </button>
              <button
                className="play-main-btn"
                style={{ width: 32, height: 32 }}
                title={isPlaying ? '暂停' : '播放'}
                aria-label={isPlaying ? '暂停' : '播放'}
                onClick={() => void togglePlayPause()}
              >
                {isPlaying ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" style={{ marginLeft: 1 }} />}
              </button>
              <button
                className="icon-btn"
                style={{ width: 28, height: 28 }}
                title="下一首"
                aria-label="下一首"
                onClick={() => void playNext()}
              >
                <SkipForward size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
