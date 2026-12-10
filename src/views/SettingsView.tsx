import React from 'react';
import { FolderPlus, RefreshCw, Trash2 } from 'lucide-react';
import { usePlayer } from '../state/PlayerContext';
import { GlassMode, ThemeMode } from '../types';
import { formatBytes } from '../utils/format';

export const SettingsView: React.FC = () => {
  const {
    settings,
    updateSettings,
    roots,
    addLibraryFolder,
    removeLibraryRoot,
    rescanLibrary,
    scanProgress,
    cacheStats,
    clearCache,
  } = usePlayer();

  return (
    <div className="view-scroll">
      <div className="page-header">
        <div>
          <h1 className="page-title">设置</h1>
          <p className="page-subtitle">个性化外观、Liquid Glass 材质强度与本地媒体目录管理</p>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 820 }}>
        {/* Appearance */}
        <section className="glass-card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ fontSize: 15, fontWeight: 600 }}>外观与 Liquid Glass 材质</div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 500 }}>主题模式</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>深色模式更能凸显液态玻璃与动态氛围光晕</div>
            </div>
            <div className="segmented-control">
              {(['dark', 'light', 'system'] as ThemeMode[]).map((t) => (
                <button
                  key={t}
                  className={`segment-btn${settings.theme === t ? ' is-active' : ''}`}
                  onClick={() => void updateSettings({ theme: t })}
                >
                  {t === 'dark' ? '深色' : t === 'light' ? '浅色' : '跟随系统'}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 500 }}>玻璃渲染模式</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>如果设备核显感到卡顿，可切换到轻量玻璃模式</div>
            </div>
            <div className="segmented-control">
              {(['liquid', 'lite'] as GlassMode[]).map((g) => (
                <button
                  key={g}
                  className={`segment-btn${settings.glassMode === g ? ' is-active' : ''}`}
                  onClick={() => void updateSettings({ glassMode: g })}
                >
                  {g === 'liquid' ? '标准 Liquid Glass' : '轻量省性能'}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 500 }}>底栏单行实时歌词</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>在浏览列表页时于底部控台显示当前演唱歌词</div>
            </div>
            <div className="segmented-control">
              <button
                className={`segment-btn${settings.showMiniLyricsInBar ? ' is-active' : ''}`}
                onClick={() => void updateSettings({ showMiniLyricsInBar: true })}
              >
                开启
              </button>
              <button
                className={`segment-btn${!settings.showMiniLyricsInBar ? ' is-active' : ''}`}
                onClick={() => void updateSettings({ showMiniLyricsInBar: false })}
              >
                关闭
              </button>
            </div>
          </div>
        </section>

        {/* Library Folders */}
        <section className="glass-card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 600 }}>本地媒体文件夹</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>自动增量扫描以下目录的音视频与同目录歌词</div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="glass-button" onClick={() => void rescanLibrary()} disabled={scanProgress.scanning}>
                <RefreshCw size={14} />
                <span>全部重扫</span>
              </button>
              <button className="glass-button glass-button-primary" onClick={() => void addLibraryFolder()}>
                <FolderPlus size={14} />
                <span>添加目录</span>
              </button>
            </div>
          </div>

          {roots.length === 0 ? (
            <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '8px 0' }}>
              尚未添加任何目录
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {roots.map((r) => (
                <div
                  key={r.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 12px',
                    borderRadius: 12,
                    background: 'var(--glass-surface)',
                    border: '1px solid var(--glass-border-side)',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 600 }}>{r.label}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', wordBreak: 'break-all' }}>{r.path}</div>
                  </div>
                  <button
                    className="icon-btn"
                    title="移除此目录"
                    onClick={() => void removeLibraryRoot(r.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Cache & Shortcuts & Roadmap */}
        <section className="glass-card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 600 }}>封面与本地缓存</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                当前已缓存 {cacheStats?.coverCount ?? 0} 张去重封面（{formatBytes(cacheStats?.totalBytes ?? 0)}）
              </div>
            </div>
            <button className="glass-button" onClick={() => void clearCache()}>
              <Trash2 size={14} />
              <span>清理封面缓存</span>
            </button>
          </div>
        </section>

        <section className="glass-card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 15, fontWeight: 600 }}>常用快捷键 & 关于</div>
          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.75 }}>
            <div><code>Space</code> 播放/暂停 · <code>← / →</code> 快退/快进 5 秒 · <code>↑ / ↓</code> 音量调节 · <code>M</code> 静音</div>
            <div><code>F</code> 视频全屏 · <code>L</code> 切换歌词显示 · <code>Ctrl+F</code> 搜索 · <code>Esc</code> 退出全屏/队列</div>
            <div style={{ marginTop: 6, color: 'var(--text-muted)' }}>
              LightPlayer V1.0-alpha · Groove Spatial Layout × Liquid Glass UI · 为二期 libmpv 重度视频引擎预留 IPlaybackEngine 扩展接口
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
