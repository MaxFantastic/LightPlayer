import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  FileText,
  FolderOpen,
  Heart,
  ListMusic,
  ListPlus,
  Play,
  Plus,
  SkipForward,
} from 'lucide-react';
import { usePlayer } from '../state/PlayerContext';

export const ContextMenu: React.FC = () => {
  const {
    contextMenu,
    closeContextMenu,
    playTracks,
    playNextInQueue,
    enqueueTracks,
    playlists,
    addToPlaylist,
    createPlaylist,
    playbackState,
    toggleFavorite,
    bindLyricsForTrack,
  } = usePlayer();

  const [showPlaylistSub, setShowPlaylistSub] = useState(false);
  const [newPlName, setNewPlName] = useState('');
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setShowPlaylistSub(false);
    setNewPlName('');
  }, [contextMenu?.item.id, contextMenu?.x, contextMenu?.y]);

  useEffect(() => {
    if (!contextMenu) return;

    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        closeContextMenu();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeContextMenu();
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [contextMenu, closeContextMenu]);

  if (!contextMenu) return null;

  const { item, x, y } = contextMenu;
  const isFav = playbackState.favorites.includes(item.id);
  const menuW = 246;
  const menuH = showPlaylistSub ? 380 : 285;
  const left = Math.max(8, Math.min(x, window.innerWidth - menuW - 12));
  const top = Math.max(8, Math.min(y, window.innerHeight - menuH - 12));

  const handleCreateAndAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlName.trim()) return;
    const newId = createPlaylist(newPlName);
    if (newId) {
      addToPlaylist(newId, [item.id]);
    }
    closeContextMenu();
  };

  return (
    <div
      ref={menuRef}
      className="context-menu glass-shell"
      style={{ left, top, width: menuW }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="context-menu-header" title={item.title}>
        {item.title}
      </div>

      <button
        className="context-menu-item"
        onClick={() => {
          void playTracks([item], 0, item.kind === 'video');
          closeContextMenu();
        }}
      >
        <Play size={14} />
        <span>立即播放</span>
      </button>

      <button
        className="context-menu-item"
        onClick={() => {
          playNextInQueue(item);
          closeContextMenu();
        }}
      >
        <SkipForward size={14} />
        <span>下一首播放</span>
      </button>

      <button
        className="context-menu-item"
        onClick={() => {
          enqueueTracks([item]);
          closeContextMenu();
        }}
      >
        <ListPlus size={14} />
        <span>加入播放队列</span>
      </button>

      <div className="context-menu-divider" />

      <button
        className="context-menu-item"
        onClick={() => setShowPlaylistSub((s) => !s)}
      >
        <ListMusic size={14} />
        <span style={{ flex: 1 }}>添加到播放列表</span>
        <ChevronRight
          size={14}
          style={{
            transform: showPlaylistSub ? 'rotate(90deg)' : 'none',
            transition: 'transform 140ms ease',
          }}
        />
      </button>

      {showPlaylistSub && (
        <div className="context-menu-sub">
          {playlists.map((pl) => {
            const added = pl.itemIds.includes(item.id);
            return (
              <button
                key={pl.id}
                className="context-menu-sub-item"
                onClick={() => {
                  addToPlaylist(pl.id, [item.id]);
                  closeContextMenu();
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{pl.name}</span>
                {added && <span style={{ fontSize: 11, color: 'var(--accent-text)' }}>已添加</span>}
              </button>
            );
          })}

          <form onSubmit={handleCreateAndAdd} className="context-menu-new-pl">
            <input
              className="glass-input"
              style={{ height: 26, padding: '0 8px', fontSize: 12 }}
              placeholder="新建歌单并加入..."
              value={newPlName}
              onChange={(e) => setNewPlName(e.target.value)}
            />
            <button type="submit" className="icon-btn" style={{ width: 26, height: 26 }} title="创建并加入">
              <Plus size={13} />
            </button>
          </form>
        </div>
      )}

      <button
        className="context-menu-item"
        onClick={() => {
          toggleFavorite(item.id);
          closeContextMenu();
        }}
      >
        <Heart size={14} fill={isFav ? 'currentColor' : 'none'} style={isFav ? { color: '#ff5c7c' } : undefined} />
        <span>{isFav ? '从我的收藏移除' : '添加到我的收藏'}</span>
      </button>

      {item.kind === 'audio' && (
        <button
          className="context-menu-item"
          onClick={() => {
            void bindLyricsForTrack(item);
            closeContextMenu();
          }}
        >
          <FileText size={14} />
          <span>关联本地 .lrc 歌词</span>
        </button>
      )}

      <div className="context-menu-divider" />

      <button
        className="context-menu-item"
        onClick={() => {
          void window.lightPlayer.revealInExplorer(item.path);
          closeContextMenu();
        }}
      >
        <FolderOpen size={14} />
        <span>在资源管理器中显示</span>
      </button>
    </div>
  );
};
