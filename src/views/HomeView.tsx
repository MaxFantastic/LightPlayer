import React from 'react';
import { Clock, Film, FolderOpen, FolderPlus, Music, Pin, Play } from 'lucide-react';
import { usePlayer } from '../state/PlayerContext';
import { MediaItem } from '../types';
import { buildCoverUrl, formatDuration } from '../utils/format';

export const HomeView: React.FC = () => {
  const {
    tracks,
    roots,
    playbackState,
    playTracks,
    openLocalFiles,
    addLibraryFolder,
    setActiveFolderPath,
    navigate,
  } = usePlayer();

  const trackById = new Map<string, MediaItem>(tracks.map((t) => [t.id, t]));
  const recentItems = playbackState.recentIds
    .map((id) => trackById.get(id))
    .filter((x): x is MediaItem => Boolean(x));

  const resumeItems = tracks.filter((t) => (playbackState.resumePositions[t.id] ?? 0) > 5);
  const pinnedRoots = roots.filter((r) => r.pinned);

  return (
    <div className="view-scroll">
      <div className="page-header">
        <div>
          <h1 className="page-title">最近播放</h1>
          <p className="page-subtitle">
            {tracks.length > 0
              ? `已索引 ${tracks.length} 个本地媒体项目 · 支持直接拖入任意音视频或 .lrc 歌词`
              : '添加你的音乐/视频目录，或者直接拖入本地文件开始播放'}
          </p>
        </div>

        <div className="header-actions">
          <button className="glass-button" onClick={() => void openLocalFiles()}>
            <FolderOpen size={15} />
            <span>打开文件</span>
          </button>
          <button className="glass-button glass-button-primary" onClick={() => void addLibraryFolder()}>
            <FolderPlus size={15} />
            <span>添加媒体目录</span>
          </button>
        </div>
      </div>

      {tracks.length === 0 && recentItems.length === 0 ? (
        <div
          className="glass-card"
          style={{
            padding: '44px 28px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 14,
            marginTop: 12,
          }}
        >
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 20,
              background: 'var(--accent-soft)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent)',
            }}
          >
            <Music size={30} />
          </div>
          <div style={{ fontSize: 18, fontWeight: 600 }}>欢迎来到 LightPlayer</div>
          <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', maxWidth: 460, lineHeight: 1.6 }}>
            把本地音乐或视频文件夹添加进来，就能保留原有磁盘目录结构随时浏览和连播；也可以直接把 MP3、FLAC、MP4 或 .lrc 歌词拖进窗口。
          </div>
          <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
            <button className="glass-button glass-button-primary" onClick={() => void addLibraryFolder()}>
              <FolderPlus size={15} />
              <span>添加第一个文件夹</span>
            </button>
            <button className="glass-button" onClick={() => void openLocalFiles()}>
              <FolderOpen size={15} />
              <span>直接打开文件</span>
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 26 }}>
          {pinnedRoots.length > 0 && (
            <section>
              <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 12 }}>常用目录</div>
              <div className="folder-chips-row">
                {pinnedRoots.map((root) => (
                  <div
                    key={root.id}
                    className="glass-card glass-card-interactive folder-card"
                    onClick={() => {
                      setActiveFolderPath(root.path);
                      navigate('folders');
                    }}
                  >
                    <Pin size={18} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 600 }}>{root.label}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 220 }}>
                        {root.path}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {resumeItems.length > 0 && (
            <section>
              <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 12 }}>继续观看 / 续播</div>
              <div className="video-grid">
                {resumeItems.slice(0, 6).map((item) => {
                  const pos = playbackState.resumePositions[item.id] ?? 0;
                  const cover = buildCoverUrl(item.coverHash);
                  return (
                    <div
                      key={item.id}
                      className="glass-card glass-card-interactive media-card"
                      onClick={() => void playTracks([item], 0, true)}
                    >
                      <div className="media-card-art is-video">
                        {cover ? (
                          <img src={cover} alt={item.title} />
                        ) : (
                          <Film size={28} style={{ color: 'var(--text-secondary)' }} />
                        )}
                        <div className="card-play-badge">
                          <Play size={16} fill="currentColor" style={{ marginLeft: 2 }} />
                        </div>
                      </div>
                      <div className="media-card-title">{item.title}</div>
                      <div className="media-card-sub">上次看到 {formatDuration(pos)}</div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <section>
            <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Clock size={16} />
              <span>最近播放</span>
            </div>

            {recentItems.length === 0 ? (
              <div style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
                还没有播放记录，去「文件夹」或「音乐」选一首开始吧。
              </div>
            ) : (
              <div className="cards-grid">
                {recentItems.slice(0, 18).map((item, idx) => {
                  const cover = buildCoverUrl(item.coverHash);
                  return (
                    <div
                      key={item.id}
                      className="glass-card glass-card-interactive media-card"
                      onClick={() => void playTracks(recentItems, idx, true)}
                    >
                      <div className="media-card-art">
                        {cover ? (
                          <img src={cover} alt={item.title} />
                        ) : item.kind === 'video' ? (
                          <Film size={32} style={{ color: 'var(--text-secondary)' }} />
                        ) : (
                          <Music size={32} style={{ color: 'var(--text-secondary)' }} />
                        )}
                        <div className="card-play-badge">
                          <Play size={16} fill="currentColor" style={{ marginLeft: 2 }} />
                        </div>
                      </div>
                      <div className="media-card-title">{item.title}</div>
                      <div className="media-card-sub">
                        {item.kind === 'video' ? '本地视频' : item.artist}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
