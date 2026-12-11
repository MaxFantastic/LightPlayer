import React from 'react';
import {
  ArrowLeft,
  Home,
  Menu,
  Minimize2,
  Minus,
  Moon,
  Palette,
  PictureInPicture2,
  Search,
  Square,
  Sun,
  X,
} from 'lucide-react';
import { usePlayer } from '../state/PlayerContext';

interface TitleBarProps {
  overlay?: boolean;
  autoHidden?: boolean;
}

export const TitleBar: React.FC<TitleBarProps> = ({ overlay, autoHidden }) => {
  const {
    resolvedTheme,
    activeView,
    navigate,
    canGoBack,
    goBack,
    searchQuery,
    setSearchQuery,
    settings,
    updateSettings,
    isMaximized,
    isFullscreen,
    toggleCompactMode,
    scanProgress,
  } = usePlayer();

  const toggleThemeQuick = () => {
    const next = resolvedTheme === 'light' ? 'dark' : 'light';
    void updateSettings({ theme: next });
  };

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    if (val.trim()) {
      if (activeView !== 'search') navigate('search');
    } else if (activeView === 'search') {
      if (canGoBack) goBack();
      else navigate('home');
    }
  };

  return (
    <header
      className={`titlebar${overlay ? ' is-overlay' : ''}${autoHidden ? ' is-auto-hidden' : ''}`}
    >
      <div className="titlebar-left">
        {!overlay && (
          <button
            className="icon-btn"
            title={settings.sidebarCollapsed ? '展开导航栏' : '收起导航栏'}
            aria-label={settings.sidebarCollapsed ? '展开导航栏' : '收起导航栏'}
            onClick={() => void updateSettings({ sidebarCollapsed: !settings.sidebarCollapsed })}
          >
            <Menu size={17} />
          </button>
        )}

        <button
          className={`titlebar-home-btn${activeView === 'home' ? ' is-active' : ''}`}
          title="主页"
          aria-label="主页"
          onClick={() => navigate('home')}
        >
          <Home size={15} />
          <span>主页</span>
        </button>

        {canGoBack && (
          <button className="icon-btn" title="返回上一页" aria-label="返回上一页" onClick={goBack}>
            <ArrowLeft size={16} />
          </button>
        )}

        {scanProgress.scanning && (
          <span className="glass-badge" style={{ fontSize: 11.5 }}>
            正在扫描 {scanProgress.processed}/{scanProgress.total || '...'}
          </span>
        )}
      </div>

      {!overlay && (
        <div className="titlebar-center">
          <div className="top-search-box">
            <Search size={14} className="search-icon" />
            <input
              id="lp-global-search"
              className="glass-input top-search-input"
              placeholder="搜索歌曲、视频、文件夹 (Ctrl+F)"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
            />
            {searchQuery && (
              <button
                className="top-search-clear"
                title="清空搜索"
                aria-label="清空搜索"
                onClick={() => {
                  setSearchQuery('');
                  if (activeView === 'search') {
                    if (canGoBack) goBack();
                    else navigate('home');
                  }
                }}
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>
      )}

      <div className="titlebar-right">
        {!overlay && (
          <button
            className={`icon-btn${activeView === 'settings' ? ' is-active' : ''}`}
            title="主题背景与超级调色盘"
            aria-label="主题背景与超级调色盘"
            onClick={() => navigate('settings')}
          >
            <Palette size={16} />
          </button>
        )}

        <button
          className="icon-btn"
          title="置顶迷你小窗 (Compact Overlay)"
          aria-label="置顶迷你小窗 (Compact Overlay)"
          onClick={() => void toggleCompactMode()}
        >
          <PictureInPicture2 size={16} />
        </button>

        {settings.backgroundMode !== 'custom-palette' && (
          <button
            className="icon-btn"
            title={resolvedTheme === 'light' ? '切换到深色模式' : '切换到浅色模式'}
            aria-label={resolvedTheme === 'light' ? '切换到深色模式' : '切换到浅色模式'}
            onClick={toggleThemeQuick}
          >
            {resolvedTheme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
          </button>
        )}

        <button
          className="win-ctrl-btn"
          title="最小化"
          aria-label="最小化"
          onClick={() => void window.lightPlayer.windowControl({ type: 'minimize' })}
        >
          <Minus size={15} />
        </button>

        <button
          className="win-ctrl-btn"
          title={isMaximized || isFullscreen ? '还原窗口' : '最大化'}
          aria-label={isMaximized || isFullscreen ? '还原窗口' : '最大化'}
          onClick={() => void window.lightPlayer.windowControl({ type: 'maximizeToggle' })}
        >
          {isMaximized || isFullscreen ? <Minimize2 size={14} /> : <Square size={13} />}
        </button>

        <button
          className="win-ctrl-btn is-close"
          title="关闭"
          aria-label="关闭"
          onClick={() => void window.lightPlayer.windowControl({ type: 'close' })}
        >
          <X size={15} />
        </button>
      </div>
    </header>
  );
};
