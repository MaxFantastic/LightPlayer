import React, { useMemo, useState } from 'react';
import { Film, FolderOpen, FolderPlus, LayoutGrid, List, Play } from 'lucide-react';
import { TrackListRow } from '../components/TrackListRow';
import { usePlayer } from '../state/PlayerContext';
import { buildCoverUrl, formatDuration } from '../utils/format';

export const VideoView: React.FC = () => {
  const {
    tracks,
    searchQuery,
    playbackState,
    playTracks,
    addLibraryFolder,
    openLocalFiles,
    openContextMenu,
  } = usePlayer();
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const videoTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tracks.filter((t) => {
      if (t.kind !== 'video') return false;
      if (!q) return true;
      return t.title.toLowerCase().includes(q) || t.fileName.toLowerCase().includes(q);
    });
  }, [tracks, searchQuery]);

  return (
    <div className="view-scroll">
      <div className="page-header">
        <div>
          <h1 className="page-title">视频</h1>
          <p className="page-subtitle">
            共 {videoTracks.length} 个本地视频（支持 MP4 / WebM / MOV 与外挂 .srt / .vtt 字幕）
          </p>
        </div>

        <div className="header-actions">
          <button
            className={`icon-btn${viewMode === 'grid' ? ' is-active' : ''}`}
            title="网格视图"
            onClick={() => setViewMode('grid')}
          >
            <LayoutGrid size={17} />
          </button>
          <button
            className={`icon-btn${viewMode === 'list' ? ' is-active' : ''}`}
            title="列表视图"
            onClick={() => setViewMode('list')}
          >
            <List size={17} />
          </button>
          <button className="glass-button" onClick={() => void openLocalFiles()}>
            <FolderOpen size={14} />
            <span>打开视频文件</span>
          </button>
        </div>
      </div>

      {videoTracks.length === 0 ? (
        <div className="glass-card" style={{ padding: 36, textAlign: 'center' }}>
          <Film size={34} style={{ color: 'var(--text-muted)', marginBottom: 10 }} />
          <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 8 }}>暂无视频文件</div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 14 }}>
            可以添加视频文件夹，或直接把 MP4 / WebM 文件拖到窗口里播放。
          </div>
          <button className="glass-button glass-button-primary" onClick={() => void addLibraryFolder()}>
            <FolderPlus size={14} />
            <span>添加视频目录</span>
          </button>
        </div>
      ) : viewMode === 'list' ? (
        <div className="track-list">
          {videoTracks.map((item, idx) => (
            <TrackListRow
              key={item.id}
              item={item}
              index={idx}
              onPlay={() => void playTracks(videoTracks, idx, true)}
            />
          ))}
        </div>
      ) : (
        <div className="video-grid">
          {videoTracks.map((item, idx) => {
            const resumeSec = playbackState.resumePositions[item.id] ?? 0;
            const cover = buildCoverUrl(item.coverHash);
            return (
              <div
                key={item.id}
                className="glass-card glass-card-interactive media-card"
                onClick={() => void playTracks(videoTracks, idx, true)}
                onContextMenu={(e) => openContextMenu(e, item)}
              >
                <div className="media-card-art is-video">
                  {cover ? (
                    <img src={cover} alt={item.title} decoding="async" loading="lazy" />
                  ) : (
                    <Film size={32} style={{ color: 'var(--text-secondary)' }} />
                  )}
                  <span
                    style={{
                      position: 'absolute',
                      left: 10,
                      top: 10,
                      padding: '2px 8px',
                      borderRadius: 6,
                      fontSize: 11,
                      background: 'rgba(0,0,0,0.62)',
                      color: '#fff',
                    }}
                  >
                    {item.ext.replace('.', '').toUpperCase()}
                  </span>
                  {item.durationSec > 0 && (
                    <span className="video-duration-badge">
                      {formatDuration(item.durationSec)}
                    </span>
                  )}
                  <div className="card-play-badge">
                    <Play size={16} fill="currentColor" style={{ marginLeft: 2 }} />
                  </div>
                </div>
                <div className="media-card-title">{item.title}</div>
                <div className="media-card-sub">
                  {resumeSec > 5 ? `续播 ${formatDuration(resumeSec)}` : item.fileName}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
