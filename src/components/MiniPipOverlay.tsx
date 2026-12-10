import React, { useEffect, useRef } from 'react';
import { Maximize2, Pause, Play, X } from 'lucide-react';
import { usePlayer } from '../state/PlayerContext';

export const MiniPipOverlay: React.FC = () => {
  const {
    currentTrack,
    activeView,
    compactMode,
    isPlaying,
    togglePlayPause,
    navigate,
    attachVideoHost,
    clearQueue,
  } = usePlayer();

  const hostRef = useRef<HTMLDivElement | null>(null);
  const visible = Boolean(
    currentTrack && currentTrack.kind === 'video' && activeView !== 'now-playing' && !compactMode,
  );

  useEffect(() => {
    if (visible && hostRef.current) {
      attachVideoHost(hostRef.current);
    }
  }, [visible, attachVideoHost]);

  if (!visible || !currentTrack) return null;

  return (
    <div className="mini-pip">
      <div ref={hostRef} className="video-host-mount" />
      <div className="mini-pip-controls">
        <button
          className="icon-btn"
          style={{ color: '#fff', background: 'rgba(0,0,0,0.45)' }}
          title={isPlaying ? '暂停' : '播放'}
          onClick={() => void togglePlayPause()}
        >
          {isPlaying ? <Pause size={15} /> : <Play size={15} />}
        </button>

        <div style={{ display: 'flex', gap: 6 }}>
          <button
            className="icon-btn"
            style={{ color: '#fff', background: 'rgba(0,0,0,0.45)' }}
            title="回到视频舞台"
            onClick={() => navigate('now-playing')}
          >
            <Maximize2 size={14} />
          </button>
          <button
            className="icon-btn"
            style={{ color: '#fff', background: 'rgba(0,0,0,0.45)' }}
            title="停止播放"
            onClick={clearQueue}
          >
            <X size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};
