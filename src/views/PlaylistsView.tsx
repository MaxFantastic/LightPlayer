import React, { useMemo, useState } from 'react';
import { Check, Heart, ListMusic, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { TrackListRow } from '../components/TrackListRow';
import { usePlayer } from '../state/PlayerContext';
import { MediaItem } from '../types';

export const PlaylistsView: React.FC = () => {
  const {
    tracks,
    playlists,
    playbackState,
    playTracks,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    removeFromPlaylist,
  } = usePlayer();

  const [selectedId, setSelectedId] = useState<string>('favorites');
  const [newName, setNewName] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');

  const trackById = useMemo(() => new Map<string, MediaItem>(tracks.map((t) => [t.id, t])), [tracks]);

  const favoriteItems = useMemo(
    () => playbackState.favorites.map((id) => trackById.get(id)).filter((x): x is MediaItem => Boolean(x)),
    [playbackState.favorites, trackById],
  );

  const selectedPlaylist = playlists.find((p) => p.id === selectedId) ?? null;
  const activeItems = useMemo(() => {
    if (selectedId === 'favorites') return favoriteItems;
    if (!selectedPlaylist) return [];
    return selectedPlaylist.itemIds
      .map((id) => trackById.get(id))
      .filter((x): x is MediaItem => Boolean(x));
  }, [favoriteItems, selectedId, selectedPlaylist, trackById]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    createPlaylist(newName);
    setNewName('');
  };

  return (
    <div className="view-scroll">
      <div className="page-header">
        <div>
          <h1 className="page-title">播放列表</h1>
          <p className="page-subtitle">收藏与本地自定义歌单 / 片单</p>
        </div>

        <form onSubmit={handleCreate} style={{ display: 'flex', gap: 8 }}>
          <input
            className="glass-input"
            style={{ width: 200, paddingLeft: 12 }}
            placeholder="新建列表名称..."
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <button type="submit" className="glass-button glass-button-primary">
            <Plus size={14} />
            <span>新建</span>
          </button>
        </form>
      </div>

      <div className="tabs-row">
        <div className="segmented-control" style={{ flexWrap: 'wrap' }}>
          <button
            className={`segment-btn${selectedId === 'favorites' ? ' is-active' : ''}`}
            onClick={() => setSelectedId('favorites')}
          >
            <Heart size={13} />
            <span>我的收藏 ({favoriteItems.length})</span>
          </button>

          {playlists.map((pl) => (
            <div key={pl.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
              <button
                className={`segment-btn${selectedId === pl.id ? ' is-active' : ''}`}
                onClick={() => setSelectedId(pl.id)}
              >
                <ListMusic size={13} />
                <span>
                  {pl.name} ({pl.itemIds.length})
                </span>
              </button>
              <button
                className="icon-btn"
                style={{ width: 26, height: 26 }}
                title="删除列表"
                onClick={() => {
                  deletePlaylist(pl.id);
                  if (selectedId === pl.id) setSelectedId('favorites');
                }}
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="glass-card" style={{ padding: '14px 16px', marginBottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {renaming && selectedPlaylist ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                renamePlaylist(selectedPlaylist.id, renameDraft);
                setRenaming(false);
              }}
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <input
                className="glass-input"
                style={{ width: 180, height: 30, paddingLeft: 10 }}
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                autoFocus
              />
              <button type="submit" className="icon-btn is-active" style={{ width: 28, height: 28 }}>
                <Check size={14} />
              </button>
            </form>
          ) : (
            <div style={{ fontSize: 15, fontWeight: 600 }}>
              {selectedId === 'favorites' ? '我的收藏' : selectedPlaylist?.name ?? ''} · {activeItems.length} 项
            </div>
          )}

          {selectedPlaylist && !renaming && (
            <button
              className="icon-btn"
              style={{ width: 28, height: 28 }}
              title="重命名列表"
              onClick={() => {
                setRenameDraft(selectedPlaylist.name);
                setRenaming(true);
              }}
            >
              <Pencil size={13} />
            </button>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className="glass-button glass-button-primary"
            disabled={activeItems.length === 0}
            onClick={() => void playTracks(activeItems, 0, true)}
          >
            <Play size={14} fill="currentColor" />
            <span>播放此列表</span>
          </button>
        </div>
      </div>

      {activeItems.length === 0 ? (
        <div style={{ padding: 28, color: 'var(--text-muted)', fontSize: 13 }}>
          这个列表还是空的。在任意歌曲或视频上点击右键 → 「添加到播放列表」即可精准加入。
        </div>
      ) : (
        <div className="track-list">
          {activeItems.map((item, idx) => (
            <TrackListRow
              key={item.id}
              item={item}
              index={idx}
              onPlay={() => void playTracks(activeItems, idx, true)}
              extraAction={
                selectedPlaylist ? (
                  <button
                    className="icon-btn"
                    style={{ width: 28, height: 28 }}
                    title="从列表移除"
                    onClick={() => removeFromPlaylist(selectedPlaylist.id, item.id)}
                  >
                    <Trash2 size={13} />
                  </button>
                ) : undefined
              }
            />
          ))}
        </div>
      )}
    </div>
  );
};
