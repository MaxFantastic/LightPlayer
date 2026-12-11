import React, { useMemo } from 'react';
import { Film, Folder, Music, Play, Search } from 'lucide-react';
import mascotIcon from '../assets/lightplayer-mascot.png';
import { TrackListRow } from '../components/TrackListRow';
import { usePlayer } from '../state/PlayerContext';
import { buildCoverUrl, formatDuration } from '../utils/format';

export const SearchView: React.FC = () => {
  const {
    tracks,
    searchQuery,
    playTracks,
    setActiveFolderPath,
    navigate,
    openContextMenu,
  } = usePlayer();

  const q = searchQuery.trim().toLowerCase();

  const matchedSongs = useMemo(() => {
    if (!q) return [];
    return tracks.filter(
      (t) =>
        t.kind === 'audio' &&
        (t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          t.album.toLowerCase().includes(q) ||
          t.fileName.toLowerCase().includes(q)),
    );
  }, [tracks, q]);

  const matchedVideos = useMemo(() => {
    if (!q) return [];
    return tracks.filter(
      (t) =>
        t.kind === 'video' &&
        (t.title.toLowerCase().includes(q) ||
          t.fileName.toLowerCase().includes(q) ||
          t.dirPath.toLowerCase().includes(q)),
    );
  }, [tracks, q]);

  const matchedFolders = useMemo(() => {
    if (!q) return [];
    const seen = new Map<string, { path: string; name: string; count: number }>();
    for (const t of tracks) {
      const dir = t.dirPath;
      const folderName = dir.split(/[/\\]/).filter(Boolean).pop() ?? dir;
      if (folderName.toLowerCase().includes(q) || dir.toLowerCase().includes(q)) {
        const cur = seen.get(dir);
        if (cur) cur.count += 1;
        else seen.set(dir, { path: dir, name: folderName, count: 1 });
      }
    }
    return [...seen.values()];
  }, [tracks, q]);

  const totalMatches = matchedSongs.length + matchedVideos.length + matchedFolders.length;

  return (
    <div className="view-scroll">
      <div className="page-header">
        <div>
          <h1 className="page-title">搜索结果</h1>
          <p className="page-subtitle">
            {q ? `关键词 “${searchQuery.trim()}” 共找到 ${totalMatches} 项结果` : '在顶部搜索框输入歌曲、歌手、视频或文件夹名称'}
          </p>
        </div>
      </div>

      {!q ? (
        <div className="glass-card" style={{ padding: 36, textAlign: 'center' }}>
          <Search size={36} style={{ color: 'var(--text-muted)', marginBottom: 10 }} />
          <div style={{ fontSize: 15, fontWeight: 600 }}>全局聚合检索已就绪</div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
            支持同时搜索本地歌曲、视频文件与磁盘文件夹目录
          </div>
        </div>
      ) : totalMatches === 0 ? (
        <div className="glass-card" style={{ padding: 36, textAlign: 'center', color: 'var(--text-secondary)', fontSize: 13.5 }}>
          <img
            src={mascotIcon}
            alt="LightPlayer"
            style={{ width: 56, height: 56, objectFit: 'contain', opacity: 0.9, marginBottom: 10 }}
          />
          <div>没有找到与 “{searchQuery.trim()}” 匹配的歌曲、视频或文件夹</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 26 }}>
          {matchedSongs.length > 0 && (
            <section>
              <div className="home-section-head">
                <div className="home-section-title">
                  <Music size={16} style={{ color: 'var(--accent)' }} />
                  <span>歌曲 ({matchedSongs.length})</span>
                </div>
                <button
                  className="glass-button glass-button-primary"
                  onClick={() => void playTracks(matchedSongs, 0, false)}
                >
                  <Play size={14} fill="currentColor" />
                  <span>播放全部歌曲</span>
                </button>
              </div>
              <div className="track-list">
                {matchedSongs.slice(0, 40).map((item, idx) => (
                  <TrackListRow
                    key={item.id}
                    item={item}
                    index={idx}
                    onPlay={() => void playTracks(matchedSongs, idx, false)}
                  />
                ))}
              </div>
            </section>
          )}

          {matchedVideos.length > 0 && (
            <section>
              <div className="home-section-head">
                <div className="home-section-title">
                  <Film size={16} style={{ color: 'var(--accent)' }} />
                  <span>视频 ({matchedVideos.length})</span>
                </div>
              </div>
              <div className="video-grid">
                {matchedVideos.map((item, idx) => {
                  const cover = buildCoverUrl(item.coverHash);
                  return (
                    <div
                      key={item.id}
                      className="glass-card glass-card-interactive media-card"
                      onClick={() => void playTracks(matchedVideos, idx, true)}
                      onContextMenu={(e) => openContextMenu(e, item)}
                    >
                      <div className="media-card-art is-video">
                        {cover ? (
                          <img src={cover} alt={item.title} decoding="async" loading="lazy" />
                        ) : (
                          <Film size={30} style={{ color: 'var(--text-secondary)' }} />
                        )}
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
                      <div className="media-card-sub">{item.fileName}</div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {matchedFolders.length > 0 && (
            <section>
              <div className="home-section-head">
                <div className="home-section-title">
                  <Folder size={16} style={{ color: 'var(--accent)' }} />
                  <span>文件夹 ({matchedFolders.length})</span>
                </div>
              </div>
              <div className="folder-chips-row">
                {matchedFolders.map((f) => (
                  <div
                    key={f.path}
                    className="glass-card glass-card-interactive folder-card"
                    onClick={() => {
                      setActiveFolderPath(f.path);
                      navigate('folders');
                    }}
                  >
                    <Folder size={18} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 600 }}>{f.name}</div>
                      <div
                        style={{
                          fontSize: 11.5,
                          color: 'var(--text-muted)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {f.count} 个项目 · {f.path}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
