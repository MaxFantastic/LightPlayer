import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronRight,
  Folder,
  FolderOpen,
  FolderPlus,
  Layers,
  ListPlus,
  Pin,
  Play,
  RefreshCw,
} from 'lucide-react';
import { TrackListRow } from '../components/TrackListRow';
import { usePlayer } from '../state/PlayerContext';
import { FolderEntriesResult } from '../types';

type KindFilter = 'all' | 'audio' | 'video';
type SortKey = 'name' | 'mtime' | 'duration' | 'size';

export const FoldersView: React.FC = () => {
  const {
    roots,
    activeFolderPath,
    setActiveFolderPath,
    searchQuery,
    playTracks,
    enqueueTracks,
    addLibraryFolder,
    togglePinRoot,
    rescanLibrary,
    scanProgress,
  } = usePlayer();

  const [flatten, setFlatten] = useState(false);
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [entries, setEntries] = useState<FolderEntriesResult | null>(null);
  const [loading, setLoading] = useState(false);

  const currentDir = activeFolderPath ?? roots[0]?.path ?? null;

  useEffect(() => {
    if (!currentDir) {
      setEntries(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void window.lightPlayer.listFolderEntries(currentDir, flatten).then((res) => {
      if (!cancelled) {
        setEntries(res);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [currentDir, flatten, scanProgress.scanning]);

  const filteredAndSortedItems = useMemo(() => {
    const raw = entries?.items ?? [];
    const q = searchQuery.trim().toLowerCase();
    const filtered = raw.filter((item) => {
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.fileName.toLowerCase().includes(q) ||
        item.artist.toLowerCase().includes(q)
      );
    });

    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'name':
          cmp = a.fileName.localeCompare(b.fileName, 'zh-CN');
          break;
        case 'mtime':
          cmp = a.mtimeMs - b.mtimeMs;
          break;
        case 'duration':
          cmp = a.durationSec - b.durationSec;
          break;
        case 'size':
          cmp = a.size - b.size;
          break;
      }
      return sortAsc ? cmp : -cmp;
    });
    return sorted;
  }, [entries?.items, kindFilter, searchQuery, sortAsc, sortKey]);

  const matchedRoot = useMemo(() => {
    if (!currentDir) return null;
    const norm = currentDir.toLowerCase();
    return roots.find((r) => norm.startsWith(r.path.toLowerCase())) ?? null;
  }, [currentDir, roots]);

  return (
    <div className="view-scroll">
      <div className="page-header">
        <div>
          <h1 className="page-title">文件夹</h1>
          <p className="page-subtitle">
            保留真实磁盘目录层级，无需整理 ID3 标签也能按目录秒找秒播
          </p>
        </div>

        <div className="header-actions">
          <button
            className="glass-button"
            onClick={() => void rescanLibrary()}
            disabled={scanProgress.scanning}
          >
            <RefreshCw size={15} />
            <span>{scanProgress.scanning ? '扫描中...' : '重新扫描'}</span>
          </button>
          <button className="glass-button glass-button-primary" onClick={() => void addLibraryFolder()}>
            <FolderPlus size={15} />
            <span>添加目录</span>
          </button>
        </div>
      </div>

      {/* Root Selector Segmented Tabs */}
      {roots.length > 0 && (
        <div className="tabs-row">
          <div className="segmented-control" style={{ flexWrap: 'wrap' }}>
            {roots.map((root) => {
              const isActiveRoot =
                currentDir?.toLowerCase().startsWith(root.path.toLowerCase()) ?? false;
              return (
                <div key={root.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
                  <button
                    className={`segment-btn${isActiveRoot ? ' is-active' : ''}`}
                    onClick={() => setActiveFolderPath(root.path)}
                  >
                    {root.label}
                  </button>
                  <button
                    className={`icon-btn${root.pinned ? ' is-active' : ''}`}
                    style={{ width: 26, height: 26 }}
                    title={root.pinned ? '取消置顶目录' : '置顶到常用目录'}
                    onClick={() => void togglePinRoot(root.id)}
                  >
                    <Pin size={12} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!currentDir ? (
        <div className="glass-card" style={{ padding: 36, textAlign: 'center' }}>
          <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>还没有添加任何本地文件夹</div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16 }}>
            把你常放音乐或视频的文件夹加入这里，就可以像资源管理器一样逛目录连播了。
          </div>
          <button className="glass-button glass-button-primary" onClick={() => void addLibraryFolder()}>
            <FolderPlus size={15} />
            <span>选择本地文件夹</span>
          </button>
        </div>
      ) : (
        <>
          {/* Folder Breadcrumbs + Quick Actions Toolbar */}
          <div className="glass-card folder-toolbar">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div className="breadcrumbs">
                {(entries?.breadcrumbs ?? []).map((crumb, idx) => {
                  const isLast = idx === (entries?.breadcrumbs.length ?? 0) - 1;
                  return (
                    <React.Fragment key={crumb.path}>
                      {idx > 0 && <ChevronRight size={14} style={{ color: 'var(--text-muted)' }} />}
                      <button
                        className={`crumb-btn${isLast ? ' is-current' : ''}`}
                        onClick={() => setActiveFolderPath(crumb.path)}
                      >
                        {crumb.label}
                      </button>
                    </React.Fragment>
                  );
                })}
              </div>

              <div className="header-actions">
                <button
                  className="glass-button glass-button-primary"
                  disabled={filteredAndSortedItems.length === 0}
                  onClick={() => void playTracks(filteredAndSortedItems, 0, true)}
                >
                  <Play size={14} fill="currentColor" />
                  <span>播放此目录 ({filteredAndSortedItems.length})</span>
                </button>

                <button
                  className="glass-button"
                  disabled={filteredAndSortedItems.length === 0}
                  onClick={() => enqueueTracks(filteredAndSortedItems)}
                >
                  <ListPlus size={14} />
                  <span>加入队列</span>
                </button>

                <button
                  className="glass-button"
                  onClick={() => void window.lightPlayer.revealInExplorer(currentDir)}
                >
                  <FolderOpen size={14} />
                  <span>资源管理器</span>
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div className="segmented-control">
                  {(['all', 'audio', 'video'] as KindFilter[]).map((k) => (
                    <button
                      key={k}
                      className={`segment-btn${kindFilter === k ? ' is-active' : ''}`}
                      onClick={() => setKindFilter(k)}
                    >
                      {k === 'all' ? '全部' : k === 'audio' ? '仅音乐' : '仅视频'}
                    </button>
                  ))}
                </div>

                <button
                  className={`glass-button${flatten ? ' glass-button-primary' : ''}`}
                  style={{ height: 34, fontSize: 12.5 }}
                  onClick={() => setFlatten((f) => !f)}
                >
                  <Layers size={13} />
                  <span>包含子文件夹</span>
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--text-secondary)' }}>
                <span>排序:</span>
                <div className="segmented-control">
                  {(['name', 'mtime', 'duration', 'size'] as SortKey[]).map((key) => (
                    <button
                      key={key}
                      className={`segment-btn${sortKey === key ? ' is-active' : ''}`}
                      onClick={() => {
                        if (sortKey === key) setSortAsc((a) => !a);
                        else {
                          setSortKey(key);
                          setSortAsc(true);
                        }
                      }}
                    >
                      {key === 'name' ? '名称' : key === 'mtime' ? '修改时间' : key === 'duration' ? '时长' : '大小'}
                      {sortKey === key ? (sortAsc ? ' ↑' : ' ↓') : ''}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Subfolders Grid */}
          {!flatten && (entries?.folders.length ?? 0) > 0 && (
            <div className="folder-chips-row">
              {entries!.folders.map((folder) => (
                <div
                  key={folder.path}
                  className="glass-card glass-card-interactive folder-card"
                  onClick={() => setActiveFolderPath(folder.path)}
                >
                  <Folder size={20} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 190 }}>
                      {folder.name}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {folder.itemCount > 0 ? `${folder.itemCount} 个媒体项` : '打开目录'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Track List inside Folder */}
          {loading ? (
            <div style={{ padding: 24, color: 'var(--text-secondary)', fontSize: 13 }}>正在读取目录...</div>
          ) : filteredAndSortedItems.length === 0 ? (
            <div style={{ padding: 28, color: 'var(--text-muted)', fontSize: 13 }}>
              当前视图下没有匹配的音频或视频文件
              {matchedRoot ? '' : ''}
            </div>
          ) : (
            <div className="track-list">
              {filteredAndSortedItems.map((item, idx) => (
                <TrackListRow
                  key={item.id}
                  item={item}
                  index={idx}
                  onPlay={() => void playTracks(filteredAndSortedItems, idx, true)}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
