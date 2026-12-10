import React, { useState } from 'react';
import { UploadCloud, X } from 'lucide-react';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { CompactOverlayView } from './components/CompactOverlayView';
import { ContextMenu } from './components/ContextMenu';
import { MiniPipOverlay } from './components/MiniPipOverlay';
import { QueueDrawer } from './components/QueueDrawer';
import { Sidebar } from './components/Sidebar';
import { TitleBar } from './components/TitleBar';
import { TransportBar } from './components/TransportBar';
import { PlayerProvider, usePlayer } from './state/PlayerContext';
import { FoldersView } from './views/FoldersView';
import { HomeView } from './views/HomeView';
import { MusicView } from './views/MusicView';
import { NowPlayingView } from './views/NowPlayingView';
import { PlaylistsView } from './views/PlaylistsView';
import { RecentView } from './views/RecentView';
import { SearchView } from './views/SearchView';
import { SettingsView } from './views/SettingsView';
import { VideoView } from './views/VideoView';

const AppContent: React.FC = () => {
  const {
    activeView,
    currentTrack,
    compactMode,
    playbackError,
    clearPlaybackError,
    handleDroppedFiles,
  } = usePlayer();

  const [isDragging, setIsDragging] = useState(false);
  const [videoIdleHidden, setVideoIdleHidden] = useState(false);

  if (compactMode) {
    return (
      <>
        <AmbientBackdrop />
        <CompactOverlayView />
      </>
    );
  }

  const isVideoImmersive = activeView === 'now-playing' && currentTrack?.kind === 'video';

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const onDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget === e.target) {
      setIsDragging(false);
    }
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleDroppedFiles(e.dataTransfer.files);
    }
  };

  const renderView = () => {
    switch (activeView) {
      case 'home':
        return <HomeView />;
      case 'recent':
        return <RecentView />;
      case 'search':
        return <SearchView />;
      case 'music':
        return <MusicView />;
      case 'videos':
        return <VideoView />;
      case 'folders':
        return <FoldersView />;
      case 'playlists':
        return <PlaylistsView />;
      case 'now-playing':
        return <NowPlayingView onVideoActivityChange={setVideoIdleHidden} />;
      case 'settings':
        return <SettingsView />;
    }
  };

  return (
    <div
      className={`app-shell${isVideoImmersive ? ' is-video-immersive' : ''}`}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <AmbientBackdrop dimmed={isVideoImmersive} />

      <TitleBar overlay={isVideoImmersive} autoHidden={isVideoImmersive && videoIdleHidden} />

      <div className="workspace-row">
        {!isVideoImmersive && <Sidebar />}

        <main className={`main-stage${isVideoImmersive ? ' is-immersive' : ''}`}>
          <div key={activeView} className="view-transition-host">
            {renderView()}
          </div>
          <MiniPipOverlay />
          <QueueDrawer />
        </main>
      </div>

      <TransportBar overlay={isVideoImmersive} autoHidden={isVideoImmersive && videoIdleHidden} />
      <ContextMenu />

      {playbackError && (
        <div
          className="glass-shell"
          style={{
            position: 'fixed',
            top: 56,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 60,
            padding: '10px 16px',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            borderColor: 'rgba(255, 92, 108, 0.55)',
          }}
        >
          <span style={{ fontSize: 13 }}>{playbackError}</span>
          <button className="icon-btn" style={{ width: 24, height: 24 }} onClick={clearPlaybackError}>
            <X size={14} />
          </button>
        </div>
      )}

      {isDragging && (
        <div className="drop-overlay">
          <UploadCloud size={44} style={{ color: 'var(--accent)' }} />
          <div style={{ fontSize: 18, fontWeight: 600 }}>松开即可播放或关联文件</div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            支持音频 / 视频直接播放，或拖入 .lrc 歌词 / .srt 字幕自动绑定
          </div>
        </div>
      )}
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <PlayerProvider>
      <AppContent />
    </PlayerProvider>
  );
};

export default App;
