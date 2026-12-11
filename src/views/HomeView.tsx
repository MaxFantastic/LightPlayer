import React, { useMemo } from 'react';
import {
  ArrowRight,
  Clock,
  Disc3,
  Film,
  FolderOpen,
  FolderPlus,
  Heart,
  Headphones,
  Music,
  Play,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import mascotIcon from '../assets/lightplayer-mascot.png';
import { usePlayer } from '../state/PlayerContext';
import { MediaItem } from '../types';
import { buildCoverUrl, formatDuration } from '../utils/format';

function formatListenDuration(totalSec: number): string {
  if (!Number.isFinite(totalSec) || totalSec <= 0) return '0 分钟';
  const mins = Math.floor(totalSec / 60);
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hours > 0) return `${hours} 小时 ${remMins} 分`;
  if (mins > 0) return `${mins} 分钟`;
  return `${Math.floor(totalSec)} 秒`;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 6) return '夜深了，音乐与光影还在陪你';
  if (hour < 12) return '早上好，开始今天的声音旅程';
  if (hour < 18) return '下午好，挑一段喜欢的内容放松一下';
  return '晚上好，欢迎回到你的本地媒体空间';
}

export const HomeView: React.FC = () => {
  const {
    tracks,
    playbackState,
    playTracks,
    toggleFavorite,
    openLocalFiles,
    addLibraryFolder,
    navigate,
    openContextMenu,
  } = usePlayer();

  const trackById = useMemo(
    () => new Map<string, MediaItem>(tracks.map((t) => [t.id, t])),
    [tracks],
  );

  const audioCount = useMemo(() => tracks.filter((t) => t.kind === 'audio').length, [tracks]);
  const videoCount = useMemo(() => tracks.filter((t) => t.kind === 'video').length, [tracks]);

  const favoriteAudioTracks = useMemo(
    () =>
      playbackState.favorites
        .map((id) => trackById.get(id))
        .filter((t): t is MediaItem => Boolean(t && t.kind === 'audio')),
    [playbackState.favorites, trackById],
  );

  const mosaicCovers = useMemo(
    () =>
      favoriteAudioTracks
        .map((t) => buildCoverUrl(t.coverHash))
        .filter((u): u is string => Boolean(u))
        .slice(0, 4),
    [favoriteAudioTracks],
  );

  const featuredVideos = useMemo(() => {
    const allVideos = tracks.filter((t) => t.kind === 'video');
    const favVideos = playbackState.favorites
      .map((id) => trackById.get(id))
      .filter((t): t is MediaItem => Boolean(t && t.kind === 'video'));
    const favIds = new Set(favVideos.map((v) => v.id));
    const rest = allVideos
      .filter((v) => !favIds.has(v.id))
      .sort((a, b) => Number(Boolean(b.coverHash)) - Number(Boolean(a.coverHash)));
    return [...favVideos, ...rest].slice(0, 6);
  }, [tracks, playbackState.favorites, trackById]);

  const recentItems = useMemo(
    () =>
      playbackState.recentIds
        .map((id) => trackById.get(id))
        .filter((x): x is MediaItem => Boolean(x))
        .slice(0, 6),
    [playbackState.recentIds, trackById],
  );

  return (
    <div className="view-scroll">
      {/* Brand Hero Header */}
      <div className="home-hero">
        <div>
          <div className="home-brand-title">
            <img src={mascotIcon} alt="LightPlayer" className="home-brand-mascot" />
            <span>LightPlayer</span>
            <span className="glass-badge" style={{ fontSize: 11, fontWeight: 500, marginLeft: 4 }}>
              Light Suite
            </span>
          </div>
          <p className="page-subtitle" style={{ marginTop: 6 }}>
            {getGreeting()}
          </p>
        </div>

        <div className="header-actions">
          <button className="glass-button" onClick={() => void openLocalFiles()}>
            <FolderOpen size={15} />
            <span>打开文件</span>
          </button>
          <button className="glass-button glass-button-primary" onClick={() => void addLibraryFolder()}>
            <FolderPlus size={15} />
            <span>添加目录</span>
          </button>
        </div>
      </div>

      {/* Playback Stats Strip */}
      <section className="stats-grid">
        <div className="glass-card stat-card">
          <div className="stat-icon">
            <Play size={16} />
          </div>
          <div>
            <div className="stat-value">{playbackState.totalPlayCount ?? 0} 次</div>
            <div className="stat-label">累计播放</div>
          </div>
        </div>

        <div className="glass-card stat-card">
          <div className="stat-icon">
            <Headphones size={16} />
          </div>
          <div>
            <div className="stat-value">{formatListenDuration(playbackState.totalListenSec ?? 0)}</div>
            <div className="stat-label">累计聆听与观看</div>
          </div>
        </div>

        <div className="glass-card stat-card">
          <div className="stat-icon">
            <Disc3 size={16} />
          </div>
          <div>
            <div className="stat-value">
              {audioCount} 首 · {videoCount} 部
            </div>
            <div className="stat-label">本地媒体库</div>
          </div>
        </div>

        <div className="glass-card stat-card">
          <div className="stat-icon">
            <Heart size={16} />
          </div>
          <div>
            <div className="stat-value">{playbackState.favorites.length} 项</div>
            <div className="stat-label">我的收藏</div>
          </div>
        </div>
      </section>

      {/* Section 1: Favorite Songs as Editorial Playlist Card */}
      <section className="home-section">
        <div className="home-section-head">
          <div className="home-section-title">
            <Heart size={17} style={{ color: 'var(--accent)' }} />
            <span>我喜欢的音乐 · 收藏歌单</span>
          </div>
          <button className="glass-button" onClick={() => navigate('playlists')}>
            <span>全部歌单</span>
            <ArrowRight size={14} />
          </button>
        </div>

        <div className="glass-card home-playlist-panel">
          <div className="home-playlist-cover-col">
            <div className="home-playlist-mosaic">
              {mosaicCovers.length >= 4 ? (
                mosaicCovers.slice(0, 4).map((src, i) => <img key={i} src={src} alt="" />)
              ) : mosaicCovers.length > 0 ? (
                <img src={mosaicCovers[0]} alt="" style={{ gridColumn: '1 / -1', gridRow: '1 / -1' }} />
              ) : (
                <div className="home-playlist-empty-art">
                  <Heart size={40} />
                </div>
              )}
            </div>

            <div style={{ width: '100%' }}>
              <div style={{ fontSize: 16, fontWeight: 700 }}>我喜欢的音乐</div>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 3 }}>
                已收藏 {favoriteAudioTracks.length} 首本地音乐
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, width: '100%' }}>
              <button
                className="glass-button glass-button-primary"
                style={{ flex: 1 }}
                disabled={favoriteAudioTracks.length === 0}
                onClick={() => void playTracks(favoriteAudioTracks, 0, false)}
              >
                <Play size={14} fill="currentColor" />
                <span>播放全部</span>
              </button>
              <button
                className="glass-button"
                disabled={favoriteAudioTracks.length === 0}
                title="随机播放收藏歌单"
                onClick={() => {
                  const rand = Math.floor(Math.random() * favoriteAudioTracks.length);
                  void playTracks(favoriteAudioTracks, rand, false);
                }}
              >
                <Shuffle size={14} />
              </button>
            </div>
          </div>

          <div className="home-playlist-tracks">
            {favoriteAudioTracks.length === 0 ? (
              <div className="home-empty-hint">
                <Music size={28} style={{ color: 'var(--text-muted)' }} />
                <div style={{ fontSize: 14, fontWeight: 600 }}>还没有收藏的歌曲</div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  在「音乐」「文件夹」或播放控台点一下红心，喜欢的歌就会自动收进这里。
                </div>
                <button className="glass-button" onClick={() => navigate('music')}>
                  去音乐库挑几首
                </button>
              </div>
            ) : (
              favoriteAudioTracks.slice(0, 5).map((item, idx) => {
                const cover = buildCoverUrl(item.coverHash);
                return (
                  <div
                    key={item.id}
                    className="home-playlist-row"
                    role="button"
                    tabIndex={0}
                    onClick={() => void playTracks(favoriteAudioTracks, idx, false)}
                    onKeyDown={(e) => {
                      if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        void playTracks(favoriteAudioTracks, idx, false);
                      }
                    }}
                    onContextMenu={(e) => openContextMenu(e, item)}
                  >
                    <span className="home-row-idx">{idx + 1}</span>
                    <div className="track-thumb" style={{ width: 36, height: 36 }}>
                      {cover ? <img src={cover} alt="" decoding="async" loading="lazy" /> : <Music size={15} />}
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="track-title">{item.title}</div>
                      <div className="track-sub">
                        {item.artist} · {item.album}
                      </div>
                    </div>
                    <span className="track-duration">{formatDuration(item.durationSec)}</span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* Section 2: Featured Videos */}
      <section className="home-section">
        <div className="home-section-head">
          <div className="home-section-title">
            <Sparkles size={17} style={{ color: 'var(--accent)' }} />
            <span>精选视频</span>
          </div>
          <button className="glass-button" onClick={() => navigate('videos')}>
            <span>全部视频 ({videoCount})</span>
            <ArrowRight size={14} />
          </button>
        </div>

        {featuredVideos.length === 0 ? (
          <div className="glass-card" style={{ padding: 24, color: 'var(--text-secondary)', fontSize: 13 }}>
            暂无本地视频，添加视频文件夹后会自动提取首个有效画面作为封面展示在这里。
          </div>
        ) : (
          <div className="video-grid">
            {featuredVideos.map((item, idx) => {
              const cover = buildCoverUrl(item.coverHash);
              const isFav = playbackState.favorites.includes(item.id);
              const resumeSec = playbackState.resumePositions[item.id] ?? 0;
              return (
                <div
                  key={item.id}
                  className="glass-card glass-card-interactive media-card"
                  role="button"
                  tabIndex={0}
                  onClick={() => void playTracks(featuredVideos, idx, true)}
                  onKeyDown={(e) => {
                    if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      void playTracks(featuredVideos, idx, true);
                    }
                  }}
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
                    <button
                      className={`card-fav-btn${isFav ? ' is-active' : ''}`}
                      title={isFav ? '取消精选收藏' : '设为精选收藏'}
                      aria-label={isFav ? '取消精选收藏' : '设为精选收藏'}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFavorite(item.id);
                      }}
                    >
                      <Heart size={13} fill={isFav ? 'currentColor' : 'none'} />
                    </button>
                    <div className="card-play-badge">
                      <Play size={16} fill="currentColor" style={{ marginLeft: 2 }} />
                    </div>
                  </div>
                  <div className="media-card-title">{item.title}</div>
                  <div className="media-card-sub">
                    {isFav ? '已收藏精选' : resumeSec > 5 ? `续播 ${formatDuration(resumeSec)}` : item.fileName}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 3: Recent Played Preview */}
      <section className="home-section">
        <div className="home-section-head">
          <div className="home-section-title">
            <Clock size={17} style={{ color: 'var(--accent)' }} />
            <span>最近播放</span>
          </div>
          <button className="glass-button" onClick={() => navigate('recent')}>
            <span>全部记录</span>
            <ArrowRight size={14} />
          </button>
        </div>

        {recentItems.length === 0 ? (
          <div className="glass-card" style={{ padding: 24, color: 'var(--text-secondary)', fontSize: 13 }}>
            还没有最近播放记录，去选一首音乐或一部视频开始吧。
          </div>
        ) : (
          <div className="cards-grid">
            {recentItems.map((item, idx) => {
              const cover = buildCoverUrl(item.coverHash);
              return (
                <div
                  key={item.id}
                  className="glass-card glass-card-interactive media-card"
                  role="button"
                  tabIndex={0}
                  onClick={() => void playTracks(recentItems, idx, true)}
                  onKeyDown={(e) => {
                    if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      void playTracks(recentItems, idx, true);
                    }
                  }}
                  onContextMenu={(e) => openContextMenu(e, item)}
                >
                  <div className="media-card-art">
                    {cover ? (
                      <img src={cover} alt={item.title} decoding="async" loading="lazy" />
                    ) : item.kind === 'video' ? (
                      <Film size={30} style={{ color: 'var(--text-secondary)' }} />
                    ) : (
                      <Music size={30} style={{ color: 'var(--text-secondary)' }} />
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
  );
};
