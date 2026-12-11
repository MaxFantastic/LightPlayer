import React from 'react';
import { ArrowDown, ArrowUp, Film, Music, Trash2, X } from 'lucide-react';
import { usePlayer } from '../state/PlayerContext';
import { buildCoverUrl, formatDuration } from '../utils/format';

export const QueueDrawer: React.FC = () => {
  const {
    isQueueOpen,
    setIsQueueOpen,
    queue,
    currentIndex,
    playTracks,
    moveQueueItem,
    removeFromQueue,
    clearQueue,
  } = usePlayer();

  if (!isQueueOpen) return null;

  return (
    <aside className="queue-drawer glass-shell">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 600 }}>播放队列</div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            共 {queue.length} 个项目
          </div>
        </div>

        <div style={{ display: 'flex', gap: 4 }}>
          {queue.length > 0 && (
            <button className="icon-btn" title="清空队列" aria-label="清空队列" onClick={clearQueue}>
              <Trash2 size={15} />
            </button>
          )}
          <button className="icon-btn" title="关闭" aria-label="关闭" onClick={() => setIsQueueOpen(false)}>
            <X size={16} />
          </button>
        </div>
      </div>

      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
        {queue.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 13, padding: '24px 8px', textAlign: 'center' }}>
            当前队列为空
          </div>
        ) : (
          queue.map((item, idx) => {
            const active = idx === currentIndex;
            const cover = buildCoverUrl(item.coverHash);
            return (
              <div
                key={`${item.id}-${idx}`}
                className="glass-card queue-item"
                role="button"
                tabIndex={0}
                style={{
                  padding: '8px 10px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  cursor: 'pointer',
                  background: active ? 'var(--accent-soft)' : 'transparent',
                  borderColor: active ? 'rgba(var(--accent-rgb), 0.45)' : 'transparent',
                }}
                onClick={() => void playTracks(queue, idx, false)}
                onKeyDown={(e) => {
                  if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    void playTracks(queue, idx, false);
                  }
                }}
              >
                <div className="track-thumb" style={{ width: 34, height: 34, flexShrink: 0 }}>
                  {cover ? (
                    <img src={cover} alt="" />
                  ) : item.kind === 'video' ? (
                    <Film size={15} />
                  ) : (
                    <Music size={15} />
                  )}
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="track-title" style={{ fontSize: 13 }}>
                    {item.title}
                  </div>
                  <div className="track-sub" style={{ fontSize: 11.5 }}>
                    {item.kind === 'video' ? '视频' : item.artist} · {formatDuration(item.durationSec)}
                  </div>
                </div>

                <div
                  style={{ display: 'flex', alignItems: 'center', gap: 2 }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    className="icon-btn"
                    style={{ width: 26, height: 26 }}
                    title="上移"
                    aria-label="上移"
                    onClick={() => moveQueueItem(idx, idx - 1)}
                  >
                    <ArrowUp size={13} />
                  </button>
                  <button
                    className="icon-btn"
                    style={{ width: 26, height: 26 }}
                    title="下移"
                    aria-label="下移"
                    onClick={() => moveQueueItem(idx, idx + 1)}
                  >
                    <ArrowDown size={13} />
                  </button>
                  <button
                    className="icon-btn"
                    style={{ width: 26, height: 26 }}
                    title="移除"
                    aria-label="移除"
                    onClick={() => removeFromQueue(idx)}
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
