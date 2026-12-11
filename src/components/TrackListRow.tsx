import React from 'react';
import { Film, Heart, ListPlus, Music, Play, FolderOpen } from 'lucide-react';
import { usePlayer } from '../state/PlayerContext';
import { MediaItem } from '../types';
import { buildCoverUrl, formatDuration } from '../utils/format';

interface TrackListRowProps {
  item: MediaItem;
  index: number;
  onPlay: () => void;
  extraAction?: React.ReactNode;
}

export const TrackListRow: React.FC<TrackListRowProps> = ({
  item,
  index,
  onPlay,
  extraAction,
}) => {
  const { currentTrack, playbackState, toggleFavorite, enqueueTracks, openContextMenu } = usePlayer();
  const isPlayingThis = currentTrack?.id === item.id;
  const isFav = playbackState.favorites.includes(item.id);
  const coverUrl = buildCoverUrl(item.coverHash);
  const isLossless = item.kind === 'audio' && (item.ext === '.flac' || item.ext === '.wav');

  return (
    <div
      className={`track-row${isPlayingThis ? ' is-playing' : ''}`}
      role="button"
      tabIndex={0}
      onDoubleClick={onPlay}
      onClick={onPlay}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onPlay();
        }
      }}
      onContextMenu={(e) => openContextMenu(e, item)}
    >
      <div className="track-index">{index + 1}</div>

      <div className="track-thumb">
        {coverUrl ? (
          <img src={coverUrl} alt="" decoding="async" loading="lazy" />
        ) : item.kind === 'video' ? (
          <Film size={16} />
        ) : (
          <Music size={16} />
        )}
      </div>

      <div className="track-main">
        <div className="track-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {item.title}
          </span>
          {isLossless && (
            <span className="lossless-badge">{item.ext.replace('.', '').toUpperCase()}</span>
          )}
        </div>
        <div className="track-sub">
          {item.kind === 'video' ? item.fileName : item.artist}
        </div>
      </div>

      <div className="track-meta">
        {item.kind === 'video' ? `视频 · ${item.ext.replace('.', '').toUpperCase()}` : item.album}
      </div>

      <div className="track-actions" onClick={(e) => e.stopPropagation()}>
        <button className="icon-btn" style={{ width: 28, height: 28 }} title="播放" aria-label="播放" onClick={onPlay}>
          <Play size={14} />
        </button>
        <button
          className="icon-btn"
          style={{ width: 28, height: 28 }}
          title="加入队列"
          aria-label="加入队列"
          onClick={() => enqueueTracks([item])}
        >
          <ListPlus size={14} />
        </button>
        <button
          className={`icon-btn${isFav ? ' is-active' : ''}`}
          style={{ width: 28, height: 28 }}
          title={isFav ? '取消收藏' : '收藏'}
          aria-label={isFav ? '取消收藏' : '收藏'}
          onClick={() => toggleFavorite(item.id)}
        >
          <Heart size={14} fill={isFav ? 'currentColor' : 'none'} />
        </button>
        <button
          className="icon-btn"
          style={{ width: 28, height: 28 }}
          title="在资源管理器中显示"
          aria-label="在资源管理器中显示"
          onClick={() => void window.lightPlayer.revealInExplorer(item.path)}
        >
          <FolderOpen size={14} />
        </button>
        {extraAction}
      </div>

      <div className="track-duration">{formatDuration(item.durationSec)}</div>
    </div>
  );
};
