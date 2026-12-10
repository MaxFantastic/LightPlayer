import React from 'react';
import {
  ArrowLeft,
  Menu,
  Minimize2,
  Minus,
  Moon,
  PictureInPicture2,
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
    canGoBack,
    goBack,
    settings,
    updateSettings,
    isMaximized,
    isFullscreen,
    toggleCompactMode,
    scanProgress,
  } = usePlayer();

  const toggleThemeQuick = () => {
    const next = settings.theme === 'light' ? 'dark' : 'light';
    void updateSettings({ theme: next });
  };

  return (
    <header
      className={`titlebar${overlay ? ' is-overlay' : ''}${autoHidden ? ' is-auto-hidden' : ''}`}
    >
      <div className="titlebar-left">
        <button
          className="icon-btn"
          title={settings.sidebarCollapsed ? '展开导航栏' : '收起导航栏'}
          onClick={() => void updateSettings({ sidebarCollapsed: !settings.sidebarCollapsed })}
        >
          <Menu size={17} />
        </button>

        {canGoBack && (
          <button className="icon-btn" title="返回上一页" onClick={goBack}>
            <ArrowLeft size={16} />
          </button>
        )}

        <div className="brand-mark">
          <span className="brand-dot" />
          <span>LightPlayer</span>
        </div>

        {scanProgress.scanning && (
          <span className="glass-badge" style={{ fontSize: 11.5 }}>
            正在扫描 {scanProgress.processed}/{scanProgress.total || '...'}
          </span>
        )}
      </div>

      <div className="titlebar-right">
        <button
          className="icon-btn"
          title="置顶迷你小窗 (Compact Overlay)"
          onClick={() => void toggleCompactMode()}
        >
          <PictureInPicture2 size={16} />
        </button>

        <button
          className="icon-btn"
          title={settings.theme === 'light' ? '切换到深色模式' : '切换到浅色模式'}
          onClick={toggleThemeQuick}
        >
          {settings.theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
        </button>

        <button
          className="win-ctrl-btn"
          title="最小化"
          onClick={() => void window.lightPlayer.windowControl({ type: 'minimize' })}
        >
          <Minus size={15} />
        </button>

        <button
          className="win-ctrl-btn"
          title={isMaximized || isFullscreen ? '还原窗口' : '最大化'}
          onClick={() => void window.lightPlayer.windowControl({ type: 'maximizeToggle' })}
        >
          {isMaximized || isFullscreen ? <Minimize2 size={14} /> : <Square size={13} />}
        </button>

        <button
          className="win-ctrl-btn is-close"
          title="关闭"
          onClick={() => void window.lightPlayer.windowControl({ type: 'close' })}
        >
          <X size={15} />
        </button>
      </div>
    </header>
  );
};
