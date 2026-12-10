import React, { useEffect, useRef } from 'react';
import { Maximize2, Music, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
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
    <div className="compact-shell glass-shell" style={{ borderRadius: 0 }}>
      {isVideo ? (
        <div style={{ position: 'relative', flex: 1, borderRadius: 12, overflow: 'hidden', background: '#000' }}>
          <div ref={videoHostRef} className="video-host-mount" />
          <div
            style={{
              position: 'absolute',
              inset: 'auto 8px 8px 8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '4px 10px',
              borderRadius: 999,
              background: 'rgba(12, 16, 26, 0.72)',
              backdropFilter: 'blur(16px)',
              WebkitAppRegion: 'no-drag',
            } as React.CSSProperties}
          >
            <button className="icon-btn" style={{ color: '#fff' }} onClick={() => void togglePlayPause()}>
              {isPlaying ? <Pause size={15} /> : <Play size={15} />}
            </button>
            <span style={{ fontSize: 12, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 210 }}>
              {currentTrack?.title}
            </span>
            <button className="icon-btn" style={{ color: '#fff' }} title="退出小窗" onClick={() => void toggleCompactMode()}>
              <Maximize2 size={14} />
            </button>
          </div>
        </div>
      ) : (
        <div className="compact-row">
          <div className="transport-art" style={{ width: 64, height: 64 }}>
            {coverUrl ? <img src={coverUrl} alt="" /> : <Music size={24} />}
          </div>

          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {currentTrack ? currentTrack.title : 'LightPlayer'}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {currentLyric ?? currentTrack?.artist ?? '等待播放'}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
              <button className="icon-btn" style={{ width: 28, height: 28 }} onClick={() => void playPrev()}>
                <SkipBack size={14} />
              </button>
              <button className="play-main-btn" style={{ width: 32, height: 32 }} onClick={() => void togglePlayPause()}>
                {isPlaying ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
              </button>
              <button className="icon-btn" style={{ width: 28, height: 28 }} onClick={() => void playNext()}>
                <SkipForward size={14} />
              </button>
            </div>
          </div>

          <button
            className="icon-btn"
            title="恢复完整窗口"
            onClick={() => void toggleCompactMode()}
          >
            <Maximize2 size={15} />
          </button>
        </div>
      )}
    </div>
  );
};
