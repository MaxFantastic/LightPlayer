import React from 'react';
import {
  Clock,
  Disc3,
  Film,
  Folder,
  FolderOpen,
  FolderPlus,
  ListMusic,
  Music,
  Pin,
  Search,
  Settings,
} from 'lucide-react';
import { usePlayer } from '../state/PlayerContext';
import { NavView } from '../types';

export const Sidebar: React.FC = () => {
  const {
    activeView,
    navigate,
    settings,
    searchQuery,
    setSearchQuery,
    roots,
    setActiveFolderPath,
    openLocalFiles,
    addLibraryFolder,
  } = usePlayer();

  const collapsed = settings.sidebarCollapsed;
  const pinnedRoots = roots.filter((r) => r.pinned);

  const navItems: { id: NavView; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: '最近播放', icon: <Clock size={18} /> },
    { id: 'music', label: '音乐', icon: <Music size={18} /> },
    { id: 'videos', label: '视频', icon: <Film size={18} /> },
    { id: 'folders', label: '文件夹', icon: <Folder size={18} /> },
    { id: 'playlists', label: '播放列表', icon: <ListMusic size={18} /> },
    { id: 'now-playing', label: '正在播放', icon: <Disc3 size={18} /> },
  ];

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    if (val.trim() && activeView !== 'music' && activeView !== 'videos' && activeView !== 'folders') {
      navigate('music');
    }
  };

  return (
    <aside className={`sidebar glass-shell${collapsed ? ' is-collapsed' : ''}`}>
      {!collapsed && (
        <div className="search-box">
          <Search size={15} className="search-icon" />
          <input
            id="lp-global-search"
            className="glass-input"
            placeholder="搜索歌曲、视频、文件夹 (Ctrl+F)"
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
          />
        </div>
      )}

      <div className="sidebar-scroll">
        <nav className="nav-section" aria-label="主导航">
          {navItems.map((item) => (
            <button
              key={item.id}
              className={`nav-item${activeView === item.id ? ' is-active' : ''}`}
              title={item.label}
              onClick={() => navigate(item.id)}
            >
              {item.icon}
              {!collapsed && <span>{item.label}</span>}
            </button>
          ))}
        </nav>

        {!collapsed && pinnedRoots.length > 0 && (
          <div className="nav-section">
            <div className="nav-section-label">常用目录</div>
            {pinnedRoots.map((root) => (
              <button
                key={root.id}
                className="nav-item"
                title={root.path}
                onClick={() => {
                  setActiveFolderPath(root.path);
                  navigate('folders');
                }}
              >
                <Pin size={15} style={{ color: 'var(--accent)' }} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{root.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="sidebar-footer">
        <button className="nav-item" title="打开本地文件" onClick={() => void openLocalFiles()}>
          <FolderOpen size={17} />
          {!collapsed && <span>打开文件</span>}
        </button>

        <button className="nav-item" title="添加媒体目录" onClick={() => void addLibraryFolder()}>
          <FolderPlus size={17} />
          {!collapsed && <span>添加目录</span>}
        </button>

        <button
          className={`nav-item${activeView === 'settings' ? ' is-active' : ''}`}
          title="设置"
          onClick={() => navigate('settings')}
        >
          <Settings size={17} />
          {!collapsed && <span>设置</span>}
        </button>
      </div>
    </aside>
  );
};
