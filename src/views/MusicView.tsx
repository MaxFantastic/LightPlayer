import React, { useMemo, useState } from 'react';
import { Disc3, FolderPlus, Music, Play, Shuffle } from 'lucide-react';
import { TrackListRow } from '../components/TrackListRow';
import { usePlayer } from '../state/PlayerContext';
import { MediaItem } from '../types';
import { buildCoverUrl } from '../utils/format';

type MusicTab = 'songs' | 'albums' | 'artists';

export const MusicView: React.FC = () => {
  const { tracks, searchQuery, playTracks, addLibraryFolder } = usePlayer();
  const [tab, setTab] = useState<MusicTab>('songs');
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);

  const audioTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tracks.filter((t) => {
      if (t.kind !== 'audio') return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q) ||
        t.fileName.toLowerCase().includes(q)
      );
    });
  }, [tracks, searchQuery]);

  const albums = useMemo(() => {
    const map = new Map<string, MediaItem[]>();
    for (const t of audioTracks) {
      const key = t.album || '未知专辑';
      const arr = map.get(key) ?? [];
      arr.push(t);
      map.set(key, arr);
    }
    return [...map.entries()].map(([name, items]) => ({
      name,
      artist: items[0]?.artist ?? '未知艺术家',
      coverHash: items.find((x) => x.coverHash)?.coverHash,
      items,
    }));
  }, [audioTracks]);

  const artists = useMemo(() => {
    const map = new Map<string, MediaItem[]>();
    for (const t of audioTracks) {
      const key = t.artist || '未知艺术家';
      const arr = map.get(key) ?? [];
      arr.push(t);
      map.set(key, arr);
    }
    return [...map.entries()].map(([name, items]) => ({
      name,
      coverHash: items.find((x) => x.coverHash)?.coverHash,
      items,
    }));
  }, [audioTracks]);

  const activeGroupItems = useMemo(() => {
    if (!selectedGroup) return null;
    if (tab === 'albums') return albums.find((a) => a.name === selectedGroup)?.items ?? null;
    if (tab === 'artists') return artists.find((a) => a.name === selectedGroup)?.items ?? null;
    return null;
  }, [albums, artists, selectedGroup, tab]);

  return (
    <div className="view-scroll">
      <div className="page-header">
        <div>
          <h1 className="page-title">音乐</h1>
          <p className="page-subtitle">共 {audioTracks.length} 首音频</p>
        </div>

        <div className="header-actions">
          {audioTracks.length > 0 && (
            <>
              <button
                className="glass-button glass-button-primary"
                onClick={() => void playTracks(audioTracks, 0, false)}
              >
                <Play size={14} fill="currentColor" />
                <span>全部播放</span>
              </button>
              <button
                className="glass-button"
                onClick={() => {
                  const rand = Math.floor(Math.random() * audioTracks.length);
                  void playTracks(audioTracks, rand, false);
                }}
              >
                <Shuffle size={14} />
                <span>随机播放</span>
              </button>
            </>
          )}
        </div>
      </div>

      <div className="tabs-row">
        <div className="segmented-control">
          <button
            className={`segment-btn${tab === 'songs' ? ' is-active' : ''}`}
            onClick={() => {
              setTab('songs');
              setSelectedGroup(null);
            }}
          >
            全部歌曲
          </button>
          <button
            className={`segment-btn${tab === 'albums' ? ' is-active' : ''}`}
            onClick={() => {
              setTab('albums');
              setSelectedGroup(null);
            }}
          >
            专辑 ({albums.length})
          </button>
          <button
            className={`segment-btn${tab === 'artists' ? ' is-active' : ''}`}
            onClick={() => {
              setTab('artists');
              setSelectedGroup(null);
            }}
          >
            歌手 ({artists.length})
          </button>
        </div>
      </div>

      {audioTracks.length === 0 ? (
        <div className="glass-card" style={{ padding: 36, textAlign: 'center' }}>
          <Music size={34} style={{ color: 'var(--text-muted)', marginBottom: 10 }} />
          <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 8 }}>暂无音乐文件</div>
          <button className="glass-button glass-button-primary" onClick={() => void addLibraryFolder()}>
            <FolderPlus size={14} />
            <span>添加音乐目录</span>
          </button>
        </div>
      ) : activeGroupItems ? (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <button className="glass-button" onClick={() => setSelectedGroup(null)}>
              返回列表
            </button>
            <div style={{ fontSize: 18, fontWeight: 600 }}>{selectedGroup}</div>
            <button
              className="glass-button glass-button-primary"
              onClick={() => void playTracks(activeGroupItems, 0, false)}
            >
              <Play size={14} fill="currentColor" />
              <span>播放全部</span>
            </button>
          </div>
          <div className="track-list">
            {activeGroupItems.map((item, idx) => (
              <TrackListRow
                key={item.id}
                item={item}
                index={idx}
                onPlay={() => void playTracks(activeGroupItems, idx, false)}
              />
            ))}
          </div>
        </div>
      ) : tab === 'songs' ? (
        <div className="track-list">
          {audioTracks.map((item, idx) => (
            <TrackListRow
              key={item.id}
              item={item}
              index={idx}
              onPlay={() => void playTracks(audioTracks, idx, false)}
            />
          ))}
        </div>
      ) : tab === 'albums' ? (
        <div className="cards-grid">
          {albums.map((alb) => {
            const cover = buildCoverUrl(alb.coverHash);
            return (
              <div
                key={alb.name}
                className="glass-card glass-card-interactive media-card"
                onClick={() => setSelectedGroup(alb.name)}
              >
                <div className="media-card-art">
                  {cover ? <img src={cover} alt={alb.name} decoding="async" loading="lazy" /> : <Disc3 size={34} style={{ color: 'var(--text-secondary)' }} />}
                  <div
                    className="card-play-badge"
                    onClick={(e) => {
                      e.stopPropagation();
                      void playTracks(alb.items, 0, false);
                    }}
                  >
                    <Play size={16} fill="currentColor" style={{ marginLeft: 2 }} />
                  </div>
                </div>
                <div className="media-card-title">{alb.name}</div>
                <div className="media-card-sub">
                  {alb.artist} · {alb.items.length} 首
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="cards-grid">
          {artists.map((art) => {
            const cover = buildCoverUrl(art.coverHash);
            return (
              <div
                key={art.name}
                className="glass-card glass-card-interactive media-card"
                onClick={() => setSelectedGroup(art.name)}
              >
                <div className="media-card-art" style={{ borderRadius: '50%' }}>
                  {cover ? <img src={cover} alt={art.name} decoding="async" loading="lazy" /> : <Music size={34} style={{ color: 'var(--text-secondary)' }} />}
                  <div
                    className="card-play-badge"
                    onClick={(e) => {
                      e.stopPropagation();
                      void playTracks(art.items, 0, false);
                    }}
                  >
                    <Play size={16} fill="currentColor" style={{ marginLeft: 2 }} />
                  </div>
                </div>
                <div className="media-card-title" style={{ textAlign: 'center' }}>{art.name}</div>
                <div className="media-card-sub" style={{ textAlign: 'center' }}>
                  {art.items.length} 首歌曲
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
